BEGIN;

-- 1. Extend bookings with city, targeted/broadcast metadata, and structured dynamic form details
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS city VARCHAR,
    ADD COLUMN IF NOT EXISTS target_provider_id UUID REFERENCES public.provider_profiles (user_id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS delivery_mode VARCHAR NOT NULL DEFAULT 'broadcast',
    ADD COLUMN IF NOT EXISTS broadcasted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS booking_details JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_delivery_mode_check'
          AND conrelid = 'public.bookings'::regclass
    ) THEN
        ALTER TABLE public.bookings
            ADD CONSTRAINT bookings_delivery_mode_check
            CHECK (delivery_mode IN ('direct', 'broadcast'));
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS bookings_target_provider_idx
    ON public.bookings (target_provider_id)
    WHERE target_provider_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS bookings_city_lower_idx
    ON public.bookings (LOWER(TRIM(city)))
    WHERE city IS NOT NULL;

CREATE INDEX IF NOT EXISTS provider_profiles_city_lower_idx
    ON public.provider_profiles (LOWER(TRIM(city)))
    WHERE city IS NOT NULL;

-- 2. Idempotent direct-request and category-broadcast tracking table
CREATE TABLE IF NOT EXISTS public.booking_provider_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL REFERENCES public.bookings (id) ON DELETE CASCADE,
    provider_id UUID NOT NULL REFERENCES public.provider_profiles (user_id) ON DELETE CASCADE,
    request_type VARCHAR NOT NULL CHECK (request_type IN ('direct', 'broadcast')),
    status VARCHAR NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'closed', 'declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ,
    UNIQUE (booking_id, provider_id)
);

CREATE INDEX IF NOT EXISTS booking_provider_requests_provider_status_idx
    ON public.booking_provider_requests (provider_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS booking_provider_requests_booking_status_idx
    ON public.booking_provider_requests (booking_id, status);

COMMIT;

-- Rollback instructions (manual):
-- DROP TABLE IF EXISTS public.booking_provider_requests;
-- DROP INDEX IF EXISTS public.provider_profiles_city_lower_idx;
-- DROP INDEX IF EXISTS public.bookings_city_lower_idx;
-- DROP INDEX IF EXISTS public.bookings_target_provider_idx;
-- ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_delivery_mode_check;
-- ALTER TABLE public.bookings
--     DROP COLUMN IF EXISTS booking_details,
--     DROP COLUMN IF EXISTS broadcasted_at,
--     DROP COLUMN IF EXISTS delivery_mode,
--     DROP COLUMN IF EXISTS target_provider_id,
--     DROP COLUMN IF EXISTS city;
