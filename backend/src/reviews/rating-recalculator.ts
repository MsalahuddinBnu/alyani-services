import type { PoolClient, QueryResultRow } from 'pg';

export interface RatingDistribution {
  '1': number;
  '2': number;
  '3': number;
  '4': number;
  '5': number;
}

export interface ProviderRatingAggregate {
  average_rating: number;
  total_reviews: number;
  rating_distribution: RatingDistribution;
}

interface AggregateRow extends QueryResultRow {
  total_reviews: number;
  average_rating: string | number;
  star_1: number;
  star_2: number;
  star_3: number;
  star_4: number;
  star_5: number;
}

export function normalizeRatingDistribution(
  raw: unknown,
): RatingDistribution {
  const source =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    '1': Number(source['1'] ?? 0) || 0,
    '2': Number(source['2'] ?? 0) || 0,
    '3': Number(source['3'] ?? 0) || 0,
    '4': Number(source['4'] ?? 0) || 0,
    '5': Number(source['5'] ?? 0) || 0,
  };
}

export function maskCustomerDisplayName(fullName: string | null | undefined): string {
  const cleaned = (fullName ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Verified Customer';
  const parts = cleaned.split(' ');
  if (parts.length === 1) {
    const first = parts[0]!;
    return first.length > 2 ? `${first.slice(0, 2)}***` : first;
  }
  const last = parts[parts.length - 1] ?? '';
  return `${parts[0]} ${last.charAt(0).toUpperCase()}.`;
}

export function sanitizeReviewText(
  text: string | null | undefined,
): string | null {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  return trimmed
    .replace(
      /(?:\+?92|0092|0)[\s.-]*3\d{2}[\s.-]*\d{3}[\s.-]*\d{4}/g,
      '[Private contact removed]',
    )
    .replace(
      /(?:\+?92|0092|0)[\s.-]*\d{2,3}[\s.-]*\d{3,4}[\s.-]*\d{3,4}/g,
      '[Private contact removed]',
    );
}

export async function recalculateProviderRating(
  client: PoolClient,
  providerId: string,
): Promise<ProviderRatingAggregate> {
  const aggResult = await client.query<AggregateRow>(
    `SELECT
       COUNT(*)::int AS total_reviews,
       COALESCE(ROUND(AVG(rating)::numeric, 2), 0.00) AS average_rating,
       COUNT(*) FILTER (WHERE rating = 1)::int AS star_1,
       COUNT(*) FILTER (WHERE rating = 2)::int AS star_2,
       COUNT(*) FILTER (WHERE rating = 3)::int AS star_3,
       COUNT(*) FILTER (WHERE rating = 4)::int AS star_4,
       COUNT(*) FILTER (WHERE rating = 5)::int AS star_5
     FROM public.provider_reviews
     WHERE provider_id = $1::uuid
       AND deleted_at IS NULL
       AND moderation_status <> 'hidden'`,
    [providerId],
  );

  const row = aggResult.rows[0];
  const totalReviews = Number(row?.total_reviews ?? 0);
  const averageRating =
    totalReviews === 0 ? 0 : Number(row?.average_rating ?? 0);
  const distribution: RatingDistribution = {
    '1': Number(row?.star_1 ?? 0),
    '2': Number(row?.star_2 ?? 0),
    '3': Number(row?.star_3 ?? 0),
    '4': Number(row?.star_4 ?? 0),
    '5': Number(row?.star_5 ?? 0),
  };

  await client.query(
    `UPDATE public.provider_profiles
     SET average_rating = $2::numeric,
         rating_avg = $2::numeric,
         total_reviews = $3::int,
         rating_distribution = $4::jsonb,
         updated_at = NOW()
     WHERE user_id = $1::uuid`,
    [providerId, averageRating.toFixed(2), totalReviews, JSON.stringify(distribution)],
  );

  return {
    average_rating: averageRating,
    total_reviews: totalReviews,
    rating_distribution: distribution,
  };
}
