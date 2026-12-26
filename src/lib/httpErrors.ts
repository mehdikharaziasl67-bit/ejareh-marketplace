// --- Safe client error messages ------------------------------------------
// Route handlers must never leak raw internal error text (PostgreSQL/driver
// messages, stack details, internal codes) to clients. Domain errors thrown
// by the repository layer with fully Persian/Arabic user-facing messages are
// safe to show; anything else is logged server-side and replaced with the
// generic Persian fallback message for that endpoint.
const SAFE_CLIENT_ERROR_PATTERN = /^[\u0600-\u06FF0-9\s\u200C«».,;:!?؟()\/\-—–·]+$/u;

export function getSafeClientErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message.length > 0 && message.length <= 300 && SAFE_CLIENT_ERROR_PATTERN.test(message)) {
      return message;
    }
  }
  console.error('[api] returning generic 500 to client; internal error:', error);
  return fallback;
}
