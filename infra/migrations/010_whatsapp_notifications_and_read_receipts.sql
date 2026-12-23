BEGIN;

ALTER TABLE public.messages
    ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;

UPDATE public.messages
SET delivered_at = created_at
WHERE delivered_at IS NULL;

ALTER TABLE public.messages
    ALTER COLUMN delivered_at SET DEFAULT NOW();

CREATE INDEX IF NOT EXISTS messages_booking_unseen_idx
    ON public.messages (booking_id, sender_id)
    WHERE seen_at IS NULL;

CREATE INDEX IF NOT EXISTS messages_booking_undelivered_idx
    ON public.messages (booking_id, sender_id)
    WHERE delivered_at IS NULL;

ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS type VARCHAR NOT NULL DEFAULT 'NEW_REQUEST',
    ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS body TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS message_id UUID
        REFERENCES public.messages (id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

UPDATE public.notifications
SET title = COALESCE(NULLIF(title, ''), title_en),
    body = COALESCE(NULLIF(body, ''), body_en),
    read_at = CASE
        WHEN is_read THEN COALESCE(read_at, created_at)
        ELSE read_at
    END,
    type = CASE
        WHEN event_key LIKE 'chat-msg:%'
          OR LOWER(title_en) LIKE '%message%'
            THEN 'NEW_MESSAGE'
        WHEN event_key LIKE 'booking-accepted:%'
          OR event_key LIKE 'bid-accepted:%'
          OR LOWER(title_en) LIKE '%accepted%'
            THEN 'BOOKING_ACCEPTED'
        WHEN event_key LIKE 'new-bid:%'
          OR LOWER(title_en) LIKE '%offer%'
          OR LOWER(title_en) LIKE '%quote%'
            THEN 'COUNTER_OFFER'
        ELSE type
    END;

UPDATE public.notifications
SET is_read = TRUE
WHERE read_at IS NOT NULL AND is_read = FALSE;

ALTER TABLE public.notifications
    ALTER COLUMN title SET DEFAULT '',
    ALTER COLUMN body SET DEFAULT '',
    ALTER COLUMN title SET NOT NULL,
    ALTER COLUMN body SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'notifications_type_check'
          AND conrelid = 'public.notifications'::regclass
    ) THEN
        ALTER TABLE public.notifications
            ADD CONSTRAINT notifications_type_check
            CHECK (type IN (
                'NEW_REQUEST',
                'BOOKING_ACCEPTED',
                'COUNTER_OFFER',
                'NEW_MESSAGE'
            ));
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS notifications_user_unread_at_idx
    ON public.notifications (user_id, created_at DESC, id DESC)
    WHERE read_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_message_uidx
    ON public.notifications (user_id, message_id)
    WHERE message_id IS NOT NULL;

COMMIT;
