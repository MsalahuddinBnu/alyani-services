BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE public.users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone VARCHAR UNIQUE,
    email VARCHAR UNIQUE,
    full_name VARCHAR NOT NULL,
    role VARCHAR NOT NULL CHECK (role IN ('customer', 'provider', 'admin')),
    preferred_lang VARCHAR NOT NULL DEFAULT 'ur',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.provider_profiles (
    user_id UUID PRIMARY KEY REFERENCES public.users (id),
    cnic_number VARCHAR UNIQUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    current_location GEOGRAPHY(Point, 4326),
    rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 5.00
        CHECK (rating_avg >= 0 AND rating_avg <= 5),
    total_jobs INT NOT NULL DEFAULT 0 CHECK (total_jobs >= 0),
    wallet_balance_pkr NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    credit_limit_pkr NUMERIC(10, 2) NOT NULL DEFAULT 1000.00,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.service_categories (
    id SERIAL PRIMARY KEY,
    slug VARCHAR NOT NULL UNIQUE,
    name_en VARCHAR NOT NULL,
    name_ur VARCHAR NOT NULL,
    pricing_mode VARCHAR NOT NULL CHECK (pricing_mode IN ('fixed_visit', 'bidding')),
    base_visit_fee_pkr NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
    commission_rate_pct NUMERIC(5, 2) NOT NULL DEFAULT 15.00
        CHECK (commission_rate_pct >= 0 AND commission_rate_pct <= 100),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE public.provider_services (
    provider_id UUID NOT NULL REFERENCES public.provider_profiles (user_id),
    category_id INT NOT NULL REFERENCES public.service_categories (id),
    PRIMARY KEY (provider_id, category_id)
);

CREATE TABLE public.bookings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    customer_id UUID NOT NULL REFERENCES public.users (id),
    provider_id UUID REFERENCES public.provider_profiles (user_id),
    category_id INT NOT NULL REFERENCES public.service_categories (id),
    pricing_mode VARCHAR NOT NULL CHECK (pricing_mode IN ('fixed_visit', 'bidding')),
    status VARCHAR NOT NULL CHECK (status IN (
        'searching', 'bidding', 'accepted', 'arrived',
        'in_progress', 'completed', 'cancelled', 'disputed'
    )),
    pickup_location GEOGRAPHY(Point, 4326),
    address_text TEXT,
    description TEXT,
    agreed_price_pkr NUMERIC(10, 2),
    platform_commission_pkr NUMERIC(10, 2),
    payment_method VARCHAR NOT NULL DEFAULT 'cash',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE public.booking_bids (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL REFERENCES public.bookings (id),
    provider_id UUID NOT NULL REFERENCES public.provider_profiles (user_id),
    offered_price_pkr NUMERIC(10, 2) NOT NULL,
    eta_minutes INT NOT NULL,
    note TEXT,
    status VARCHAR NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (offered_price_pkr >= 0),
    CHECK (eta_minutes > 0)
);

CREATE TABLE public.messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    booking_id UUID NOT NULL REFERENCES public.bookings (id),
    sender_id UUID NOT NULL REFERENCES public.users (id),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_ledger (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id UUID NOT NULL REFERENCES public.provider_profiles (user_id),
    booking_id UUID REFERENCES public.bookings (id),
    entry_type VARCHAR NOT NULL CHECK (entry_type IN (
        'commission_due', 'topup_settlement', 'bonus', 'adjustment'
    )),
    amount_pkr NUMERIC(10, 2) NOT NULL,
    payment_reference VARCHAR,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.kyc_and_disputes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.users (id),
    booking_id UUID REFERENCES public.bookings (id),
    record_type VARCHAR NOT NULL CHECK (record_type IN ('kyc_doc', 'dispute')),
    doc_or_issue_type VARCHAR NOT NULL,
    storage_path TEXT,
    status VARCHAR NOT NULL DEFAULT 'pending',
    admin_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX provider_profiles_current_location_gist
    ON public.provider_profiles USING GIST (current_location);
CREATE INDEX provider_services_category_id_idx
    ON public.provider_services (category_id);
CREATE INDEX bookings_customer_id_idx ON public.bookings (customer_id);
CREATE INDEX bookings_provider_id_idx ON public.bookings (provider_id);
CREATE INDEX bookings_category_id_idx ON public.bookings (category_id);
CREATE INDEX bookings_status_created_at_idx ON public.bookings (status, created_at DESC);
CREATE INDEX booking_bids_booking_id_idx ON public.booking_bids (booking_id);
CREATE INDEX booking_bids_provider_id_idx ON public.booking_bids (provider_id);
CREATE INDEX messages_booking_id_created_at_idx
    ON public.messages (booking_id, created_at);
CREATE INDEX wallet_ledger_provider_id_created_at_idx
    ON public.wallet_ledger (provider_id, created_at DESC);
CREATE INDEX wallet_ledger_booking_id_idx ON public.wallet_ledger (booking_id);
CREATE INDEX kyc_and_disputes_user_id_idx ON public.kyc_and_disputes (user_id);
CREATE INDEX kyc_and_disputes_booking_id_idx ON public.kyc_and_disputes (booking_id);

COMMIT;
