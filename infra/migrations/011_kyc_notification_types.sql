BEGIN;

ALTER TABLE public.notifications
    DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_type_check
    CHECK (type IN (
        'NEW_REQUEST',
        'BOOKING_ACCEPTED',
        'COUNTER_OFFER',
        'NEW_MESSAGE',
        'KYC_APPROVED',
        'KYC_REJECTED'
    ));

COMMIT;
