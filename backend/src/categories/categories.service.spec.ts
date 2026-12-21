import { CategoriesService } from './categories.service.js';

describe('CategoriesService', () => {
  it('returns all active categories without a fixed count limit', async () => {
    const rows = Array.from({ length: 17 }, (_value, index) => ({
      id: index + 1,
      slug: `category-${index + 1}`,
      name_en: `Category ${index + 1}`,
      name_ur: `زمرہ ${index + 1}`,
      pricing_mode: 'fixed_visit' as const,
      base_visit_fee_pkr: '500.00',
      is_active: true,
    }));
    const database = {
      query: vi.fn().mockResolvedValue({ rows }),
    };
    const service = new CategoriesService(database as never);

    await expect(service.findAll()).resolves.toHaveLength(17);
    expect(database.query.mock.calls[0]?.[0]).toContain(
      'WHERE is_active = TRUE',
    );
    expect(database.query.mock.calls[0]?.[0]).not.toMatch(/\bLIMIT\b/i);
  });
});
