BEGIN;

-- 1. Verified customer reviews tied 1-to-1 with completed bookings
CREATE TABLE IF NOT EXISTS public.provider_reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL UNIQUE REFERENCES public.bookings (id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
    provider_id UUID NOT NULL REFERENCES public.provider_profiles (user_id) ON DELETE CASCADE,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    review_text TEXT NULL,
    is_verified BOOLEAN NOT NULL DEFAULT TRUE,
    moderation_status VARCHAR NOT NULL DEFAULT 'active'
        CHECK (moderation_status IN ('active', 'hidden', 'reported')),
    moderation_reason TEXT NULL,
    moderated_by UUID NULL REFERENCES public.users (id) ON DELETE SET NULL,
    moderated_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ NULL,
    CHECK (customer_id <> provider_id)
);

CREATE INDEX IF NOT EXISTS provider_reviews_provider_active_idx
    ON public.provider_reviews (provider_id, created_at DESC, rating DESC)
    WHERE deleted_at IS NULL AND moderation_status <> 'hidden';

CREATE INDEX IF NOT EXISTS provider_reviews_customer_idx
    ON public.provider_reviews (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS provider_reviews_moderation_idx
    ON public.provider_reviews (moderation_status, created_at DESC)
    WHERE deleted_at IS NULL;

-- 2. Admin moderation audit log (never silently alters a customer star score)
CREATE TABLE IF NOT EXISTS public.provider_review_moderation_audit (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    review_id UUID NOT NULL REFERENCES public.provider_reviews (id) ON DELETE CASCADE,
    admin_user_id UUID REFERENCES public.users (id) ON DELETE SET NULL,
    previous_status VARCHAR NOT NULL,
    new_status VARCHAR NOT NULL,
    reason TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS provider_review_moderation_audit_review_idx
    ON public.provider_review_moderation_audit (review_id, created_at DESC);

-- 3. Provider rating aggregate summary columns without fabricating fake 5.0 ratings
ALTER TABLE public.provider_profiles
    ADD COLUMN IF NOT EXISTS average_rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS total_reviews INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rating_distribution JSONB NOT NULL DEFAULT '{"1":0,"2":0,"3":0,"4":0,"5":0}'::jsonb;

ALTER TABLE public.provider_profiles
    ALTER COLUMN rating_avg SET DEFAULT 0.00;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'provider_profiles_average_rating_check'
          AND conrelid = 'public.provider_profiles'::regclass
    ) THEN
        ALTER TABLE public.provider_profiles
            ADD CONSTRAINT provider_profiles_average_rating_check
            CHECK (average_rating >= 0 AND average_rating <= 5);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'provider_profiles_total_reviews_check'
          AND conrelid = 'public.provider_profiles'::regclass
    ) THEN
        ALTER TABLE public.provider_profiles
            ADD CONSTRAINT provider_profiles_total_reviews_check
            CHECK (total_reviews >= 0);
    END IF;
END;
$$;

-- Synchronize aggregates from any existing reviews (0 reviews => 0.00, never fake 5.0)
UPDATE public.provider_profiles AS pp
SET average_rating = COALESCE(agg.avg_rating, 0.00),
    rating_avg = COALESCE(agg.avg_rating, 0.00),
    total_reviews = COALESCE(agg.review_count, 0),
    rating_distribution = COALESCE(
        agg.dist,
        '{"1":0,"2":0,"3":0,"4":0,"5":0}'::jsonb
    )
FROM (
    SELECT
        p.user_id,
        COALESCE(ROUND(AVG(r.rating)::numeric, 2), 0.00) AS avg_rating,
        COUNT(r.id)::int AS review_count,
        jsonb_build_object(
            '1', COUNT(*) FILTER (WHERE r.rating = 1)::int,
            '2', COUNT(*) FILTER (WHERE r.rating = 2)::int,
            '3', COUNT(*) FILTER (WHERE r.rating = 3)::int,
            '4', COUNT(*) FILTER (WHERE r.rating = 4)::int,
            '5', COUNT(*) FILTER (WHERE r.rating = 5)::int
        ) AS dist
    FROM public.provider_profiles AS p
    LEFT JOIN public.provider_reviews AS r
      ON r.provider_id = p.user_id
     AND r.deleted_at IS NULL
     AND r.moderation_status <> 'hidden'
    GROUP BY p.user_id
) AS agg
WHERE pp.user_id = agg.user_id;

-- 4. Support 60-minute unclaimed job expiry and retry broadcast cleanly
ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE public.bookings
SET expires_at = COALESCE(broadcasted_at, created_at) + INTERVAL '60 minutes'
WHERE expires_at IS NULL
  AND status IN ('searching', 'bidding');

ALTER TABLE public.bookings
    ALTER COLUMN expires_at SET DEFAULT (NOW() + INTERVAL '60 minutes');

DO $$
DECLARE
    con_rec RECORD;
BEGIN
    FOR con_rec IN
        SELECT c.conname
        FROM pg_constraint AS c
        WHERE c.conrelid = 'public.bookings'::regclass
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) LIKE '%status%'
    LOOP
        EXECUTE format(
            'ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS %I',
            con_rec.conname
        );
    END LOOP;

    ALTER TABLE public.bookings
        ADD CONSTRAINT bookings_status_check
        CHECK (status IN (
            'searching', 'bidding', 'accepted', 'arrived',
            'in_progress', 'completed', 'cancelled', 'disputed', 'expired'
        ));
END;
$$;

CREATE INDEX IF NOT EXISTS bookings_open_expiry_idx
    ON public.bookings (status, expires_at DESC, created_at DESC)
    WHERE status IN ('searching', 'bidding') AND provider_id IS NULL;

-- 5. Indexes supporting dual notification expiry (24h unseen, 30m seen)
CREATE INDEX IF NOT EXISTS notifications_unseen_expiry_idx
    ON public.notifications (user_id, created_at)
    WHERE read_at IS NULL AND is_read = FALSE;

CREATE INDEX IF NOT EXISTS notifications_seen_expiry_idx
    ON public.notifications (user_id, read_at)
    WHERE read_at IS NOT NULL;

COMMIT;

-- Rollback instructions (manual):
-- DROP INDEX IF EXISTS public.notifications_seen_expiry_idx;
-- DROP INDEX IF EXISTS public.notifications_unseen_expiry_idx;
-- DROP INDEX IF EXISTS public.bookings_open_expiry_idx;
-- DROP TABLE IF EXISTS public.provider_review_moderation_audit;
-- DROP TABLE IF EXISTS public.provider_reviews;
-- ALTER TABLE public.provider_profiles
--     DROP CONSTRAINT IF EXISTS provider_profiles_total_reviews_check,
--     DROP CONSTRAINT IF EXISTS provider_profiles_average_rating_check,
--     DROP COLUMN IF EXISTS rating_distribution,
--     DROP COLUMN IF EXISTS total_reviews,
--     DROP COLUMN IF EXISTS average_rating;
