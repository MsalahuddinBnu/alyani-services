import { CategoriesService } from './categories.service.js';

describe('CategoriesService', () => {
  it('returns every category row, including inactive categories', async () => {
    const rows = [
      {
        id: 1,
        slug: 'electrician',
        name_en: 'Electrician',
        name_ur: 'الیکٹریشن',
        pricing_mode: 'fixed_visit',
        base_visit_fee_pkr: '500.00',
        is_active: true,
      },
      {
        id: 2,
        slug: 'events-weddings',
        name_en: 'Events & Weddings',
        name_ur: 'تقریبات',
        pricing_mode: 'bidding',
        base_visit_fee_pkr: '500.00',
        is_active: false,
      },
    ];
    const database = {
      query: vi.fn().mockResolvedValue({ rows }),
    };
    const service = new CategoriesService(database as never);

    await expect(service.findAll()).resolves.toEqual([
      { ...rows[0], base_visit_fee_pkr: 500 },
      { ...rows[1], base_visit_fee_pkr: 500 },
    ]);
    expect(database.query).toHaveBeenCalledWith(
      expect.not.stringContaining('WHERE is_active'),
    );
  });
});
