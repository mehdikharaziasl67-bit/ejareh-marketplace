-- ============================================================================
--  «اجاره» — قرارداد دیتابیس موردنیاز اپلیکیشن موبایل (PostgreSQL 13+)
-- ============================================================================
--  این فایل، «لیست رسمی جداول و فیلدهایی» است که اپلیکیشن موبایل از طریق
--  API وب‌سایت می‌خواند/می‌نویسد. اپلیکیشن هرگز مستقیم به PostgreSQL وصل
--  نمی‌شود؛ فقط با API صحبت می‌کند (توضیح امنیتی در docs/db/CONTRACT_FA.md).
--
--  نحوه‌ی استفاده (فقط برای مقایسه یا ساخت دیتابیس تازه):
--     psql "$DATABASE_URL" -f docs/db/schema_app.sql
--
--  همه‌ی دستورها IF NOT EXISTS هستند، پس روی دیتابیس موجود خطا نمی‌دهند و
--  جداول/ستون‌های موجود را پاک نمی‌کنند.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- ۱) کاربران
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone              VARCHAR(15)  NOT NULL UNIQUE,          -- 09xxxxxxxxx
  full_name          VARCHAR(120),
  email              VARCHAR(160),
  city               VARCHAR(80),
  role               VARCHAR(20)  NOT NULL DEFAULT 'both',  -- renter | owner | both
  avatar_url         TEXT,
  sms_opt_in         BOOLEAN      NOT NULL DEFAULT TRUE,
  kyc_status         VARCHAR(20)  NOT NULL DEFAULT 'none',  -- none | pending | verified | rejected
  is_verified        BOOLEAN      NOT NULL DEFAULT FALSE,
  is_admin           BOOLEAN      NOT NULL DEFAULT FALSE,   -- فقط برای پنل وب
  is_blacklisted     BOOLEAN      NOT NULL DEFAULT FALSE,
  rating             NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count       INTEGER      NOT NULL DEFAULT 0,
  ad_credits         INTEGER      NOT NULL DEFAULT 0,
  completed_rentals  INTEGER      NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone);

-- ---------------------------------------------------------------------------
-- ۲) کد یک‌بارمصرف پیامک (OTP) + نشست‌های ورود
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS otp_codes (
  id          BIGSERIAL PRIMARY KEY,
  phone       VARCHAR(15) NOT NULL,
  code        VARCHAR(6)  NOT NULL,
  attempts    INTEGER     NOT NULL DEFAULT 0,
  consumed    BOOLEAN     NOT NULL DEFAULT FALSE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON otp_codes (phone, created_at DESC);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,          -- توکن خام هرگز ذخیره نشود
  user_agent  TEXT,
  revoked_at  TIMESTAMPTZ,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens (user_id);

-- ---------------------------------------------------------------------------
-- ۳) احراز هویت (KYC) — کد ملی + ۴ رقم آخر کارت بانکی
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kyc_submissions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  national_code      VARCHAR(10) NOT NULL,
  bank_card_last4    VARCHAR(4)  NOT NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | verified | rejected
  review_note        TEXT,
  reviewed_by        UUID REFERENCES users (id),
  reviewed_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kyc_user ON kyc_submissions (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- ۴) دسته‌بندی‌ها (اسلاگ‌ها در اپ هاردکد شده‌اند: tools, cameras, vehicles, ...)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  slug        VARCHAR(40) PRIMARY KEY,
  title       VARCHAR(80) NOT NULL,
  icon        VARCHAR(40),
  parent_slug VARCHAR(40) REFERENCES categories (slug),
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

-- ---------------------------------------------------------------------------
-- ۵) آگهی‌ها
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS listings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id              UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  category_slug         VARCHAR(40) NOT NULL REFERENCES categories (slug),
  title                 VARCHAR(160) NOT NULL,
  description           TEXT NOT NULL DEFAULT '',
  brand                 VARCHAR(80),
  model                 VARCHAR(80),
  condition             VARCHAR(60),
  specs                 JSONB NOT NULL DEFAULT '{}'::jsonb,   -- {"سنسور":"Full-Frame", ...}
  price_daily           INTEGER,
  price_weekly          INTEGER,
  price_monthly         INTEGER,
  price_yearly          INTEGER,
  deposit               INTEGER NOT NULL DEFAULT 0,
  discount_pct          SMALLINT NOT NULL DEFAULT 0,
  min_days              SMALLINT NOT NULL DEFAULT 1,
  max_days              SMALLINT NOT NULL DEFAULT 30,
  is_long_term          BOOLEAN NOT NULL DEFAULT FALSE,
  city                  VARCHAR(80) NOT NULL,
  province              VARCHAR(80),
  neighborhood          VARCHAR(80),
  lat                   DOUBLE PRECISION,
  lng                   DOUBLE PRECISION,
  pickup_available      BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_available    BOOLEAN NOT NULL DEFAULT FALSE,
  delivery_cost         INTEGER,
  cancellation_policy   TEXT,
  guarantee_type        TEXT,
  late_fee_multiplier   NUMERIC(4,2) NOT NULL DEFAULT 1.0,
  declared_value        INTEGER,
  required_documents    TEXT[] NOT NULL DEFAULT '{}',
  status                VARCHAR(20) NOT NULL DEFAULT 'pending_review',
                        -- pending_payment | pending_review | active | paused | rejected | expired
  is_pelle              BOOLEAN NOT NULL DEFAULT FALSE,   -- آگهی ویژه
  is_ladder             BOOLEAN NOT NULL DEFAULT FALSE,   -- نردبان/ارتقا
  is_urgent             BOOLEAN NOT NULL DEFAULT FALSE,
  views                 INTEGER NOT NULL DEFAULT 0,
  favorites_count       INTEGER NOT NULL DEFAULT 0,
  review_count          INTEGER NOT NULL DEFAULT 0,
  admin_note            TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listings_status_created ON listings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listings_owner         ON listings (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_listings_category      ON listings (category_slug, status);
CREATE INDEX IF NOT EXISTS idx_listings_city          ON listings (city);
CREATE INDEX IF NOT EXISTS idx_listings_price_daily   ON listings (price_daily);

-- تصاویر آگهی (اپ آرایه‌ی رشته‌ای «images» می‌گیرد)
CREATE TABLE IF NOT EXISTS listing_images (
  id         BIGSERIAL PRIMARY KEY,
  listing_id UUID NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_images_listing ON listing_images (listing_id, sort_order);

-- روزهای رزروشده/غیرقابل رزرو (اپ: unavailableDates)
CREATE TABLE IF NOT EXISTS listing_unavailable_dates (
  listing_id UUID NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  booked_on  DATE NOT NULL,
  PRIMARY KEY (listing_id, booked_on)
);

-- ---------------------------------------------------------------------------
-- ۶) علاقه‌مندی‌ها
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS favorites (
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, listing_id)
);

-- ---------------------------------------------------------------------------
-- ۷) نظرات آگهی
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS listing_reviews (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  author_id  UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  rating     NUMERIC(2,1) NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment    TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_listing_reviews_listing ON listing_reviews (listing_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- ۸) درخواست‌های اجاره
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rental_requests (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id      UUID NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
  renter_id       UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  owner_id        UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  start_date      DATE NOT NULL,
  end_date        DATE NOT NULL,
  total_price     INTEGER,
  deposit         INTEGER NOT NULL DEFAULT 0,
  late_fee_amount INTEGER,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending',
                  -- pending | approved | active | completed | cancelled | rejected
  renter_review_rating  NUMERIC(2,1),
  renter_review_comment TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_requests_renter ON rental_requests (renter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_owner  ON rental_requests (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_status ON rental_requests (status);

-- پروتکل تحویل و بازگشت (POST /api/requests/:id/handover و /return)
CREATE TABLE IF NOT EXISTS request_protocols (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id    UUID NOT NULL REFERENCES rental_requests (id) ON DELETE CASCADE,
  kind          VARCHAR(10) NOT NULL CHECK (kind IN ('handover', 'return')),
  checklist     JSONB NOT NULL DEFAULT '{}'::jsonb,   -- {"بدنه سالم": true, ...}
  condition     VARCHAR(40),
  notes         TEXT,
  photo_urls    TEXT[] NOT NULL DEFAULT '{}',
  contract_code VARCHAR(20),
  created_by    UUID REFERENCES users (id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_request_protocols_req ON request_protocols (request_id, kind);

-- درخواست تمدید اجاره (POST /api/requests/:id/extension)
CREATE TABLE IF NOT EXISTS request_extensions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id   UUID NOT NULL REFERENCES rental_requests (id) ON DELETE CASCADE,
  new_end_date DATE NOT NULL,
  reason       TEXT,
  status       VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- یادآوری‌ها (POST /api/requests/:id/reminder)
CREATE TABLE IF NOT EXISTS request_reminders (
  id         BIGSERIAL PRIMARY KEY,
  request_id UUID NOT NULL REFERENCES rental_requests (id) ON DELETE CASCADE,
  sent_by    UUID REFERENCES users (id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- ۹) گفتگو (چت)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS conversations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id      UUID REFERENCES listings (id) ON DELETE SET NULL,
  owner_id        UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  renter_id       UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  last_message_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (listing_id, owner_id, renter_id)
);
CREATE INDEX IF NOT EXISTS idx_conversations_owner  ON conversations (owner_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_renter ON conversations (renter_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  text            TEXT NOT NULL,
  read_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages (conversation_id, created_at);

-- ---------------------------------------------------------------------------
-- ۱۰) اعلان‌ها
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title      VARCHAR(160) NOT NULL,
  body       TEXT NOT NULL DEFAULT '',
  type       VARCHAR(30),        -- request | listing | payment | system
  read       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- ۱۱) صورتحساب، سفارش و پرداخت (کارت‌به‌کارت + درگاه)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  listing_id         UUID REFERENCES listings (id) ON DELETE SET NULL,
  order_type         VARCHAR(30) NOT NULL DEFAULT 'listing_fee',
                     -- listing_fee | pelle | ladder | urgent | renew | package_pro | package_agency
  amount             INTEGER NOT NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'pending_payment',
                     -- pending_payment | paid | rejected | waived
  coupon_code        VARCHAR(30),
  tracking_ref       VARCHAR(60),
  payer_card_last4   VARCHAR(4),
  payer_name         VARCHAR(120),
  receipt_image_url  TEXT,
  admin_note         TEXT,
  tracking_attempts  SMALLINT NOT NULL DEFAULT 0,
  paid_at            TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_user   ON orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

CREATE TABLE IF NOT EXISTS payments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     UUID NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  provider     VARCHAR(20) NOT NULL DEFAULT 'manual',  -- manual | zarinpal | zibal
  gateway_ref  VARCHAR(120),
  amount       INTEGER NOT NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'pending',
  raw_response JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments (order_id);

-- ---------------------------------------------------------------------------
-- ۱۲) کد تخفیف / پروموشن (GET /api/promos/active + POST /api/billing/validate-coupon)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS coupons (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        VARCHAR(30) NOT NULL UNIQUE,
  percent     SMALLINT,                 -- تخفیف درصدی
  amount      INTEGER,                  -- تخفیف مبلغی (ریال)
  order_type  VARCHAR(30),              -- NULL = همه‌ی سفارش‌ها
  min_amount  INTEGER NOT NULL DEFAULT 0,
  max_uses    INTEGER,
  used_count  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id         BIGSERIAL PRIMARY KEY,
  coupon_id  UUID NOT NULL REFERENCES coupons (id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  order_id   UUID REFERENCES orders (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- ۱۳) تنظیمات مالی/تعرفه‌ها (GET /api/monetization/settings) — تک‌ردیفی
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS monetization_settings (
  id                     SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  fees                   JSONB NOT NULL DEFAULT '{"default": 50000}'::jsonb, -- {"tools":40000,"default":60000}
  ladder_price           INTEGER NOT NULL DEFAULT 50000,
  pelle_price            INTEGER NOT NULL DEFAULT 40000,
  urgent_price           INTEGER NOT NULL DEFAULT 30000,
  renew_price            INTEGER NOT NULL DEFAULT 20000,
  package_pro_price      INTEGER NOT NULL DEFAULT 150000,
  package_agency_price   INTEGER NOT NULL DEFAULT 400000,
  validity_days          SMALLINT NOT NULL DEFAULT 30,
  auto_approve_verified  BOOLEAN NOT NULL DEFAULT FALSE,
  report_threshold       SMALLINT NOT NULL DEFAULT 5,
  banned_keywords        TEXT[] NOT NULL DEFAULT '{}',
  gateway_mode           VARCHAR(20) NOT NULL DEFAULT 'manual', -- manual | zarinpal | zibal
  card_number            VARCHAR(20),
  card_owner             VARCHAR(120),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO monetization_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- ۱۴) محتوای سایت / CMS (GET /api/cms)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS site_settings (
  key        VARCHAR(60) PRIMARY KEY,
  value      TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- کلیدهای موردانتظار اپ: siteName, supportPhone, supportEmail, commissionRenterPct

CREATE TABLE IF NOT EXISTS cms_rules (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      VARCHAR(160) NOT NULL,
  body       TEXT,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms_guides (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      VARCHAR(160) NOT NULL,
  summary    TEXT,
  body       TEXT,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- ۱۵) گزارش تخلف / ایمنی (POST /api/safety-reports)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS safety_reports (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  UUID REFERENCES listings (id) ON DELETE SET NULL,
  reporter_id UUID REFERENCES users (id) ON DELETE SET NULL,
  reason      VARCHAR(80) NOT NULL,
  note        TEXT,
  status      VARCHAR(20) NOT NULL DEFAULT 'open',  -- open | resolved | dismissed
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_safety_reports_listing ON safety_reports (listing_id, status);

-- ============================================================================
--  پایان قرارداد دیتابیس اپ
-- ============================================================================
