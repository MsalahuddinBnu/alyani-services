BEGIN;

INSERT INTO public.service_categories (
    slug,
    name_en,
    name_ur,
    pricing_mode,
    base_visit_fee_pkr,
    commission_rate_pct,
    is_active
)
VALUES
    ('hostels-accommodation', 'Hostels & Accommodation', 'ہاسٹل اور رہائش', 'fixed_visit', 500.00, 15.00, TRUE),
    ('restaurants-food', 'Restaurants & Food', 'ریستوران اور کھانا', 'fixed_visit', 500.00, 15.00, TRUE),
    ('healthcare-diagnostics', 'Healthcare & Diagnostics', 'صحت اور تشخیصی خدمات', 'fixed_visit', 500.00, 15.00, TRUE),
    ('real-estate-property', 'Real Estate & Property', 'رئیل اسٹیٹ اور پراپرٹی', 'fixed_visit', 500.00, 15.00, TRUE),
    ('car-rental-movers', 'Car Rental & Movers', 'کار کرایہ اور سامان کی منتقلی', 'fixed_visit', 500.00, 15.00, TRUE),
    ('home-tutors-quran', 'Home Tutors & Quran', 'ہوم ٹیوٹرز اور قرآن', 'fixed_visit', 500.00, 15.00, TRUE)
ON CONFLICT (slug) DO UPDATE SET
    is_active = TRUE;

UPDATE public.service_categories
SET is_active = TRUE
WHERE slug IN (
    'electrician',
    'plumber',
    'ac-technician',
    'rides-delivery',
    'events-weddings',
    'appliance-repair',
    'carpenter',
    'painter',
    'deep-cleaning',
    'pest-control',
    'bulk-material-delivery',
    'hostels-accommodation',
    'restaurants-food',
    'healthcare-diagnostics',
    'real-estate-property',
    'car-rental-movers',
    'home-tutors-quran'
);

COMMIT;
