"use client";

import { useEffect, useState } from "react";

export type RatingDistribution = {
  "1": number;
  "2": number;
  "3": number;
  "4": number;
  "5": number;
};

export type PublicReviewItem = {
  id: string;
  booking_id: string;
  category_name: string;
  customer_label: string;
  rating: number;
  review_text: string | null;
  is_verified: boolean;
  moderation_status: "active" | "hidden" | "reported";
  created_at: string;
  updated_at: string;
};

export type ProviderReviewsSummary = {
  provider_id: string;
  full_name: string;
  city: string | null;
  is_verified: boolean;
  average_rating: number;
  total_reviews: number;
  rating_distribution: RatingDistribution;
  reviews: PublicReviewItem[];
  pagination: {
    page: number;
    limit: number;
    total_items: number;
    total_pages: number;
  };
};

export type BookingReviewRecord = {
  id: string;
  booking_id: string;
  rating: number;
  review_text: string | null;
  moderation_status?: string;
  created_at?: string | null;
  updated_at?: string | null;
};

export const STAR_RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Below Average",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

export function formatProviderRatingLabel(
  averageRating: number,
  totalReviews: number,
): string {
  if (!totalReviews || totalReviews <= 0) {
    return "New Provider — No Reviews Yet";
  }
  return `⭐ ${averageRating.toFixed(1)} / 5.0 (${totalReviews} Verified Review${
    totalReviews === 1 ? "" : "s"
  })`;
}

export function ProviderRatingSummaryPill({
  averageRating,
  totalReviews,
}: {
  averageRating: number;
  totalReviews: number;
}) {
  if (!totalReviews || totalReviews <= 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-[#A78BFA]/30 bg-[#7C3AED]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#C4B5FD]">
        New Provider — No Reviews Yet
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#6366F1]/35 bg-[#4F46E5]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#E0E7FF]">
      {formatProviderRatingLabel(averageRating, totalReviews)}
    </span>
  );
}

export function StarBreakdownChart({
  distribution,
  totalReviews,
}: {
  distribution: RatingDistribution;
  totalReviews: number;
}) {
  const stars = [5, 4, 3, 2, 1] as const;

  return (
    <div className="space-y-1.5">
      {stars.map((star) => {
        const key = String(star) as keyof RatingDistribution;
        const count = Number(distribution?.[key] ?? 0);
        const pct =
          totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
        return (
          <div className="flex items-center gap-2 text-xs" key={star}>
            <span className="w-8 shrink-0 font-semibold text-slate-300">
              {star} ★
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] via-[#3B82F6] to-[#A78BFA]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-12 shrink-0 text-right text-[11px] text-slate-400">
              {count} ({pct}%)
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function CustomerBookingReviewCard({
  bookingId,
  busy,
  existingReview,
  onDeleteReview,
  onSubmitReview,
  onUpdateReview,
}: {
  bookingId: string;
  busy: boolean;
  existingReview: BookingReviewRecord | null;
  onSubmitReview: (payload: {
    booking_id: string;
    rating: number;
    review_text?: string;
  }) => Promise<void>;
  onUpdateReview: (
    reviewId: string,
    payload: { rating?: number; review_text?: string },
  ) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(!existingReview);
  const [rating, setRating] = useState<number>(existingReview?.rating ?? 0);
  const [reviewText, setReviewText] = useState<string>(
    existingReview?.review_text ?? "",
  );

  useEffect(() => {
    setEditing(!existingReview);
    setRating(existingReview?.rating ?? 0);
    setReviewText(existingReview?.review_text ?? "");
  }, [bookingId, existingReview]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rating < 1 || rating > 5) return;
    if (existingReview) {
      await onUpdateReview(existingReview.id, {
        rating,
        review_text: reviewText.trim(),
      });
      setEditing(false);
    } else {
      await onSubmitReview({
        booking_id: bookingId,
        rating,
        ...(reviewText.trim() ? { review_text: reviewText.trim() } : {}),
      });
    }
  }

  if (existingReview && !editing) {
    return (
      <article className="rounded-2xl border border-[#6366F1]/30 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A78BFA]">
              Your Verified Review
            </p>
            <p className="mt-1 text-sm font-bold text-white">
              {"⭐".repeat(existingReview.rating)} ({existingReview.rating}/5 ·{" "}
              {STAR_RATING_LABELS[existingReview.rating] ?? "Rated"})
            </p>
          </div>
          <div className="flex gap-2">
            <button
              className="rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-[#818CF8]/50"
              disabled={busy}
              onClick={() => {
                setRating(existingReview.rating);
                setReviewText(existingReview.review_text ?? "");
                setEditing(true);
              }}
              type="button"
            >
              Edit
            </button>
            <button
              className="rounded-lg border border-rose-400/30 px-2.5 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 disabled:opacity-50"
              disabled={busy}
              onClick={() => void onDeleteReview(existingReview.id)}
              type="button"
            >
              Delete
            </button>
          </div>
        </div>
        {existingReview.review_text && (
          <p className="mt-2.5 text-sm leading-5 text-slate-300">
            {existingReview.review_text}
          </p>
        )}
      </article>
    );
  }

  return (
    <form
      className="gemini-spark-card rounded-2xl shadow-lg shadow-black/30"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <div className="rounded-[calc(1rem-1.5px)] bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A78BFA]">
          Rate your service provider
        </p>
        <h3 className="mt-1 text-base font-bold text-white">
          How was your experience?
        </h3>
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => {
            const selected = star <= rating;
            return (
              <button
                aria-label={`${star} star${star === 1 ? "" : "s"} (${STAR_RATING_LABELS[star]})`}
                aria-pressed={rating === star}
                className={`rounded-xl border px-1 py-2.5 text-center transition ${
                  selected
                    ? "border-[#818CF8] bg-[#4F46E5]/25 text-white shadow-inner shadow-[#6366F1]/25"
                    : "border-white/10 bg-[#060918] text-slate-400 hover:border-white/25"
                }`}
                key={star}
                onClick={() => setRating(star)}
                type="button"
              >
                <span className="block text-base leading-none">
                  {selected ? "⭐" : "☆"}
                </span>
                <span className="mt-1 block text-[9px] font-semibold">
                  {STAR_RATING_LABELS[star]}
                </span>
              </button>
            );
          })}
        </div>
        <textarea
          className="mt-3 min-h-20 w-full rounded-xl border border-white/10 bg-[#060918] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#818CF8]/60"
          maxLength={1500}
          onChange={(event) => setReviewText(event.target.value)}
          placeholder="Optional written review (phone numbers stay hidden)..."
          value={reviewText}
        />
        <div className="mt-3 flex gap-2">
          <button
            className="flex-1 rounded-xl bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#7C3AED] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-45"
            disabled={busy || rating < 1}
            type="submit"
          >
            {existingReview ? "Save Review" : "Submit Verified Review"}
          </button>
          {existingReview && (
            <button
              className="rounded-xl border border-white/15 px-3.5 py-2.5 text-xs font-semibold text-slate-300"
              onClick={() => setEditing(false)}
              type="button"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export function ProviderReviewsAnalyticsCard({
  onLoadSummary,
  onReportReview,
}: {
  onLoadSummary: (
    sort: "recent" | "highest" | "lowest",
    page: number,
  ) => Promise<ProviderReviewsSummary>;
  onReportReview: (reviewId: string, reason?: string) => Promise<void>;
}) {
  const [sort, setSort] = useState<"recent" | "highest" | "lowest">("recent");
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState<ProviderReviewsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reportingId, setReportingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const result = await onLoadSummary(sort, page);
        if (!cancelled) setSummary(result);
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load reviews analytics.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [onLoadSummary, sort, page]);

  async function handleReport(reviewId: string) {
    setReportingId(reviewId);
    try {
      await onReportReview(reviewId, "Flagged by provider for admin review");
      const refreshed = await onLoadSummary(sort, page);
      setSummary(refreshed);
    } finally {
      setReportingId(null);
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A78BFA]">
            Reputation
          </p>
          <h2 className="mt-1 text-lg font-bold text-white">
            Reviews &amp; Rating Analytics
          </h2>
        </div>
        {summary && (
          <ProviderRatingSummaryPill
            averageRating={summary.average_rating}
            totalReviews={summary.total_reviews}
          />
        )}
      </div>

      {error && (
        <p className="mt-3 text-xs text-rose-200" role="alert">
          {error}
        </p>
      )}

      {loading && !summary ? (
        <p className="mt-4 text-xs text-slate-400">Loading rating analytics...</p>
      ) : summary ? (
        <div className="mt-4 space-y-4">
          <StarBreakdownChart
            distribution={summary.rating_distribution}
            totalReviews={summary.total_reviews}
          />

          <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
            {(
              [
                { id: "recent", label: "Most Recent" },
                { id: "highest", label: "Highest Rated" },
                { id: "lowest", label: "Lowest Rated" },
              ] as const
            ).map((option) => (
              <button
                aria-pressed={sort === option.id}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  sort === option.id
                    ? "border-[#818CF8] bg-[#4F46E5]/25 text-white"
                    : "border-white/10 bg-[#060918] text-slate-400 hover:text-white"
                }`}
                key={option.id}
                onClick={() => {
                  setSort(option.id);
                  setPage(1);
                }}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>

          {summary.reviews.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-[#060918]/70 p-4 text-center text-xs text-slate-400">
              New Provider — No Reviews Yet. Complete jobs to earn verified customer feedback.
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.reviews.map((review) => (
                <article
                  className="rounded-xl border border-white/10 bg-[#060918]/85 p-3"
                  key={review.id}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-white">
                        {review.customer_label} ·{" "}
                        <span className="text-[#A78BFA]">{review.category_name}</span>
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-[#818CF8]">
                        {"⭐".repeat(review.rating)} ({review.rating}/5 ·{" "}
                        {STAR_RATING_LABELS[review.rating]})
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-500">
                      {new Date(review.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {review.review_text && (
                    <p className="mt-2 text-xs leading-5 text-slate-300">
                      {review.review_text}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-emerald-300/80">
                      ✓ Verified Booking
                    </span>
                    {review.moderation_status === "reported" ? (
                      <span className="text-[10px] font-semibold text-amber-300">
                        Reported to Admin
                      </span>
                    ) : (
                      <button
                        className="text-[10px] font-semibold text-slate-400 underline underline-offset-2 hover:text-amber-200 disabled:opacity-40"
                        disabled={reportingId === review.id}
                        onClick={() => void handleReport(review.id)}
                        type="button"
                      >
                        {reportingId === review.id ? "Reporting..." : "Flag for Moderation"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {summary.pagination.total_pages > 1 && (
                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    className="rounded-lg border border-white/10 px-3 py-1.5 text-slate-300 disabled:opacity-40"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    type="button"
                  >
                    Previous
                  </button>
                  <span className="text-slate-400">
                    Page {summary.pagination.page} of {summary.pagination.total_pages}
                  </span>
                  <button
                    className="rounded-lg border border-white/10 px-3 py-1.5 text-slate-300 disabled:opacity-40"
                    disabled={page >= summary.pagination.total_pages || loading}
                    onClick={() =>
                      setPage((p) => Math.min(summary.pagination.total_pages, p + 1))
                    }
                    type="button"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function KycCelebrationModal({
  language,
  onClose,
}: {
  language: "en" | "ur";
  onClose: () => void;
}) {
  return (
    <div
      aria-modal="true"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
    >
      <div className="gemini-spark-card gemini-spark-card--selected w-full max-w-md rounded-3xl shadow-2xl">
        <div className="rounded-[calc(1.5rem-1.5px)] bg-gradient-to-b from-[#0E142F] via-[#080C21] to-[#060918] p-6 text-center">
          <div className="gemini-spark-logo mx-auto h-16 w-16 rounded-2xl text-2xl font-black text-white">
            ✓
          </div>
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[#A78BFA]">
            ALYANI SERVICES · VERIFIED
          </p>
          <h2 className="mt-2 text-xl font-bold leading-snug text-white">
            Congratulations! Your application has been approved by ALYANI SERVICES
          </h2>
          {language === "ur" && (
            <p className="mt-2 text-sm text-[#C7D2FE]" dir="rtl">
              مبارک ہو! الیانـی سروسز نے آپ کی درخواست منظور کر لی ہے۔ اب آپ آن لائن ہو کر کام قبول کر سکتے ہیں۔
            </p>
          )}
          <p className="mt-2.5 text-sm leading-6 text-slate-300">
            Your CNIC and service skills are now verified. Go online from your dashboard to receive instant customer job requests near you.
          </p>
          <button
            className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#7C3AED] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#6366F1]/30 transition hover:brightness-110"
            onClick={onClose}
            type="button"
          >
            Awesome — Go to Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
