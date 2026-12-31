import express from 'express';
import compression from 'compression';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  CORS_ALLOWED_HEADERS,
  CORS_ALLOWED_METHODS,
  isCorsOriginAllowed,
} from './src/lib/cors.ts';
import { assertJwtSecretConfigured } from './src/lib/jwt.ts';
import {
  processPendingSmsQueue,
  sendPreExpiryRenewalReminders,
} from './src/db/promoAndSmsRepo.ts';
import {
  expireStaleListings,
  sendUnpaidPaymentReminders,
} from './src/db/trustAndRevenueRepo.ts';
import { purgeExpiredOtpCodes } from './src/db/repository.ts';
import { startRateLimitCleanup } from './src/server/rateLimit.ts';
import { registerAuthRoutes } from './src/server/routes/auth.ts';
import { registerPublicRoutes } from './src/server/routes/public.ts';
import { registerListingsRoutes } from './src/server/routes/listings.ts';
import { registerRequestsRoutes } from './src/server/routes/requests.ts';
import { registerBillingRoutes } from './src/server/routes/billing.ts';
import { registerAdminRoutes } from './src/server/routes/admin.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Safe client error messages ------------------------------------------
// Route handlers must never leak raw internal error text (PostgreSQL/driver
// messages, stack details, internal codes) to clients. Domain errors thrown
// by the repository layer with fully Persian/Arabic user-facing messages are
// safe to show; anything else is logged server-side and replaced with the
// generic Persian fallback message for that endpoint.
async function startServer() {
  // Fail fast in production without a stable JWT_SECRET (see src/lib/jwt.ts).
  assertJwtSecretConfigured();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  // Gzip JSON/HTML/text responses — marketplace payloads are sizable.
  app.use(compression());
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // Production-only browser hardening. HSTS is ignored over plain HTTP
    // and framing protection must not apply to local/preview dev hosts.
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    // CORS for the web app and native/hybrid mobile apps sharing this backend.
    // Credentialed cross-origin browser requests are allowed only from
    // allowlisted origins (CORS_ALLOWED_ORIGINS / APP_URL / same-origin).
    // Requests without an Origin header (native apps, curl, same-origin
    // navigation) do not need CORS headers and are unaffected.
    if (req.path.startsWith('/api/')) {
      res.setHeader('Vary', 'Origin');
      const origin = req.headers.origin;
      if (origin && isCorsOriginAllowed(origin, req.headers.host)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      res.setHeader('Access-Control-Allow-Methods', CORS_ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', CORS_ALLOWED_HEADERS);
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  // 5mb accommodates base64 photos: handover allows 6 photos x 460k chars
  // (~2.8MB) and listing creation up to 8 images x 450k (~3.6MB), plus JSON overhead.
  app.use(express.json({ limit: '5mb' }));

  // Rate limiters are DB-backed and shared across processes; each route
  // module creates its own instances (see src/server/rateLimit.ts).
  startRateLimitCleanup();

  registerPublicRoutes(app);
  registerAuthRoutes(app);
  registerListingsRoutes(app);
  registerRequestsRoutes(app);
  registerBillingRoutes(app);
  registerAdminRoutes(app);

  // Dev Vite middleware or Production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Ejareh server listening on http://0.0.0.0:${port}`);
  });

  // Automatically send pre-expiry reminders & expire stale listings on boot and every 6 hours
  const runExpirySweep = () => {
    sendPreExpiryRenewalReminders()
      .then((res) => {
        if (res.reminded > 0) console.log(`Sent ${res.reminded} pre-expiry renewal reminder(s).`);
      })
      .catch((err) => console.error('Renewal reminder sweep error:', err));
    expireStaleListings()
      .then((count) => {
        if (count > 0) console.log(`Expired ${count} stale listing(s).`);
      })
      .catch((err) => console.error('Expiry sweep error:', err));
    // Nudge owners whose listing/promotion orders are still unpaid
    sendUnpaidPaymentReminders()
      .then((res) => {
        if (res.reminded > 0) console.log(`Sent ${res.reminded} unpaid-payment reminder(s).`);
      })
      .catch((err) => console.error('Unpaid payment reminder sweep error:', err));
    purgeExpiredOtpCodes()
      .then((count) => {
        if (count > 0) console.log(`Purged ${count} expired OTP code(s).`);
      })
      .catch((err) => console.error('OTP purge sweep error:', err));
  };
  const initialExpiryTimer = setTimeout(runExpirySweep, 10_000);
  initialExpiryTimer.unref?.();
  const periodicExpiryTimer = setInterval(runExpirySweep, 6 * 60 * 60_000);
  periodicExpiryTimer.unref?.();

  // Retry queued SMS deliveries (crash/transient-failure recovery) every 5 minutes
  const runSmsQueueSweep = () => {
    processPendingSmsQueue()
      .then((res) => {
        if (res.processed > 0) console.log(`Processed ${res.processed} queued SMS (${res.sent} sent).`);
      })
      .catch((err) => console.error('SMS queue sweep error:', err));
  };
  const initialSmsTimer = setTimeout(runSmsQueueSweep, 15_000);
  initialSmsTimer.unref?.();
  const periodicSmsTimer = setInterval(runSmsQueueSweep, 5 * 60_000);
  periodicSmsTimer.unref?.();

  // Graceful shutdown for Docker / PaaS / systemd restarts
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);
    clearTimeout(initialExpiryTimer);
    clearInterval(periodicExpiryTimer);
    clearTimeout(initialSmsTimer);
    clearInterval(periodicSmsTimer);
    server.close(() => {
      process.exit(0);
    });
    server.closeAllConnections?.();
    setTimeout(() => process.exit(0), 2_000).unref?.();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
