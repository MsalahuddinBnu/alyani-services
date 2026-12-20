BEGIN;

ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS offered_price_pkr NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS quoted_price_pkr NUMERIC(10, 2),
    ADD COLUMN IF NOT EXISTS work_notes TEXT,
    ADD COLUMN IF NOT EXISTS quote_approved BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.kyc_and_disputes
    ADD COLUMN IF NOT EXISTS cnic_number VARCHAR;

ALTER TABLE public.wallet_ledger
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_offered_price_nonnegative_check'
          AND conrelid = 'public.bookings'::regclass
    ) THEN
        ALTER TABLE public.bookings
            ADD CONSTRAINT bookings_offered_price_nonnegative_check
            CHECK (offered_price_pkr IS NULL OR offered_price_pkr >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'bookings_quoted_price_nonnegative_check'
          AND conrelid = 'public.bookings'::regclass
    ) THEN
        ALTER TABLE public.bookings
            ADD CONSTRAINT bookings_quoted_price_nonnegative_check
            CHECK (quoted_price_pkr IS NULL OR quoted_price_pkr >= 0);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'wallet_ledger_payment_method_check'
          AND conrelid = 'public.wallet_ledger'::regclass
    ) THEN
        ALTER TABLE public.wallet_ledger
            ADD CONSTRAINT wallet_ledger_payment_method_check
            CHECK (payment_method IS NULL OR payment_method IN ('jazzcash', 'easypaisa'));
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_one_commission_per_booking_uidx
    ON public.wallet_ledger (booking_id)
    WHERE entry_type = 'commission_due' AND booking_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_settlement_reference_uidx
    ON public.wallet_ledger (provider_id, payment_method, payment_reference)
    WHERE entry_type = 'topup_settlement' AND payment_reference IS NOT NULL;

COMMIT;
