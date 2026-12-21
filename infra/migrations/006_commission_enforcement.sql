BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_commission_settings (
    id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    commission_block_limit_pkr NUMERIC(10, 2) DEFAULT 1000.00,
    commission_block_limit_picked_count INT,
    flat_lead_fee_pkr NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        commission_block_limit_pkr IS NULL
        OR commission_block_limit_pkr > 0
    ),
    CHECK (
        commission_block_limit_picked_count IS NULL
        OR commission_block_limit_picked_count > 0
    ),
    CHECK (flat_lead_fee_pkr >= 0)
);

INSERT INTO public.platform_commission_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.provider_profiles
    ADD COLUMN IF NOT EXISTS picked_customers_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS commission_block_limit_pkr NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS commission_block_limit_picked_count INT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'provider_picked_customers_count_nonnegative_check'
          AND conrelid = 'public.provider_profiles'::regclass
    ) THEN
        ALTER TABLE public.provider_profiles
            ADD CONSTRAINT provider_picked_customers_count_nonnegative_check
            CHECK (picked_customers_count >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'provider_commission_block_limit_pkr_positive_check'
          AND conrelid = 'public.provider_profiles'::regclass
    ) THEN
        ALTER TABLE public.provider_profiles
            ADD CONSTRAINT provider_commission_block_limit_pkr_positive_check
            CHECK (
                commission_block_limit_pkr IS NULL
                OR commission_block_limit_pkr > 0
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'provider_commission_block_limit_count_positive_check'
          AND conrelid = 'public.provider_profiles'::regclass
    ) THEN
        ALTER TABLE public.provider_profiles
            ADD CONSTRAINT provider_commission_block_limit_count_positive_check
            CHECK (
                commission_block_limit_picked_count IS NULL
                OR commission_block_limit_picked_count > 0
            );
    END IF;
END;
$$;

UPDATE public.provider_profiles
SET commission_block_limit_pkr = NULLIF(credit_limit_pkr, 1000.00)
WHERE commission_block_limit_pkr IS NULL;

UPDATE public.provider_profiles AS profile
SET is_locked = TRUE,
    is_online = FALSE,
    updated_at = NOW()
FROM public.platform_commission_settings AS settings
WHERE settings.id = 1
  AND (
      (
          COALESCE(
              profile.commission_block_limit_pkr,
              settings.commission_block_limit_pkr
          ) IS NOT NULL
          AND profile.wallet_balance_pkr >= COALESCE(
              profile.commission_block_limit_pkr,
              settings.commission_block_limit_pkr
          )
      )
      OR (
          COALESCE(
              profile.commission_block_limit_picked_count,
              settings.commission_block_limit_picked_count
          ) IS NOT NULL
          AND profile.picked_customers_count >= COALESCE(
              profile.commission_block_limit_picked_count,
              settings.commission_block_limit_picked_count
          )
      )
  );

COMMIT;
