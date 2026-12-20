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
    ('electrician', 'Electrician', 'الیکٹریشن', 'fixed_visit', 500.00, 15.00, TRUE),
    ('plumber', 'Plumber', 'پلمبر', 'fixed_visit', 500.00, 15.00, TRUE),
    ('ac-technician', 'AC Technician', 'اے سی ٹیکنیشن', 'fixed_visit', 500.00, 15.00, TRUE),
    ('rides-delivery', 'Rides & Delivery', 'رائیڈز اور ڈیلیوری', 'bidding', 500.00, 15.00, FALSE),
    ('events-weddings', 'Events & Weddings', 'تقریبات اور شادیاں', 'bidding', 500.00, 15.00, FALSE),
    ('appliance-repair', 'Appliance & UPS/Solar Repair', 'فریج، واشنگ مشین اور یو پی ایس/سولر ریپیئر', 'fixed_visit', 500.00, 15.00, TRUE),
    ('carpenter', 'Carpenter & Door Locks', 'کارپینٹر اور دروازوں کے لاکس', 'fixed_visit', 500.00, 15.00, TRUE),
    ('painter', 'Painter & Seepage Repair', 'پینٹر اور سیم/دیواروں کی مرمت', 'fixed_visit', 500.00, 15.00, TRUE),
    ('deep-cleaning', 'Home & Water Tank Cleaning', 'گھر، صوفہ اور واٹر ٹینک صفائی', 'fixed_visit', 500.00, 15.00, TRUE),
    ('pest-control', 'Pest & Termite Control', 'دیمک اور کیڑے مکوڑوں کا خاتمہ', 'fixed_visit', 500.00, 15.00, TRUE),
    ('bulk-material-delivery', 'Construction & Bulk Delivery (Bricks, Cement, Sand)', 'تعمیراتی سامان اور بلک ڈلیوری (اینٹیں، سیمنٹ، ریت، سریا)', 'bidding', 0.00, 3.00, TRUE)
ON CONFLICT (slug) DO UPDATE SET
    name_en = EXCLUDED.name_en,
    name_ur = EXCLUDED.name_ur,
    pricing_mode = EXCLUDED.pricing_mode,
    base_visit_fee_pkr = EXCLUDED.base_visit_fee_pkr,
    is_active = EXCLUDED.is_active;

COMMIT;
