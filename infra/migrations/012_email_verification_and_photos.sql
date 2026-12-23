BEGIN;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS email_otp_hash TEXT,
    ADD COLUMN IF NOT EXISTS email_otp_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS email_otp_attempts SMALLINT NOT NULL DEFAULT 0;

ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS photo_urls TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE public.provider_profiles
    ADD COLUMN IF NOT EXISTS portfolio_photo_urls TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_photo_urls_max_three_check'
          AND conrelid = 'public.bookings'::regclass
    ) THEN
        ALTER TABLE public.bookings
            ADD CONSTRAINT bookings_photo_urls_max_three_check
            CHECK (cardinality(photo_urls) <= 3);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'provider_portfolio_photo_urls_max_three_check'
          AND conrelid = 'public.provider_profiles'::regclass
    ) THEN
        ALTER TABLE public.provider_profiles
            ADD CONSTRAINT provider_portfolio_photo_urls_max_three_check
            CHECK (cardinality(portfolio_photo_urls) <= 3);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'users_email_otp_attempts_check'
          AND conrelid = 'public.users'::regclass
    ) THEN
        ALTER TABLE public.users
            ADD CONSTRAINT users_email_otp_attempts_check
            CHECK (email_otp_attempts BETWEEN 0 AND 5);
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.admin_booking_deletion_audit (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL,
    admin_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    booking_snapshot JSONB NOT NULL,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_booking_deletion_audit_booking_idx
    ON public.admin_booking_deletion_audit (booking_id, deleted_at DESC);

COMMIT;
