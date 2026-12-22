BEGIN;

-- 1. Extend public.users for optional Email + Password authentication
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS password_hash TEXT,
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS email_verification_token_hash TEXT,
    ADD COLUMN IF NOT EXISTS email_verification_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS password_reset_token_hash TEXT,
    ADD COLUMN IF NOT EXISTS password_reset_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS users_password_reset_token_hash_idx
    ON public.users (password_reset_token_hash)
    WHERE password_reset_token_hash IS NOT NULL;

-- 2. Persistent refresh-token sessions with server-side revocation
CREATE TABLE IF NOT EXISTS public.auth_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS auth_sessions_user_active_idx
    ON public.auth_sessions (user_id, expires_at DESC)
    WHERE revoked_at IS NULL;

-- 3. Web Push VAPID subscriptions
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx
    ON public.push_subscriptions (user_id);

-- 4. Idempotent notification deduplication and booking linking
ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS event_key VARCHAR,
    ADD COLUMN IF NOT EXISTS booking_id UUID REFERENCES public.bookings(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_event_key_uidx
    ON public.notifications (user_id, event_key)
    WHERE event_key IS NOT NULL;

COMMIT;

-- Rollback instructions (manual):
-- DROP INDEX IF EXISTS public.notifications_user_event_key_uidx;
-- ALTER TABLE public.notifications DROP COLUMN IF EXISTS booking_id, DROP COLUMN IF EXISTS event_key;
-- DROP TABLE IF EXISTS public.push_subscriptions;
-- DROP TABLE IF EXISTS public.auth_sessions;
-- DROP INDEX IF EXISTS public.users_password_reset_token_hash_idx;
-- ALTER TABLE public.users
--     DROP COLUMN IF EXISTS password_reset_expires_at,
--     DROP COLUMN IF EXISTS password_reset_token_hash,
--     DROP COLUMN IF EXISTS email_verification_expires_at,
--     DROP COLUMN IF EXISTS email_verification_token_hash,
--     DROP COLUMN IF EXISTS email_verified,
--     DROP COLUMN IF EXISTS password_hash;
