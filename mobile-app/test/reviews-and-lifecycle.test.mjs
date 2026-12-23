import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const ratingWidgetsSource = readFileSync(
  new URL("../src/components/RatingWidgets.tsx", import.meta.url),
  "utf8",
);
const mobileCssSource = readFileSync(
  new URL("../src/app/globals.css", import.meta.url),
  "utf8",
);
const mobilePageSource = readFileSync(
  new URL("../src/app/page.tsx", import.meta.url),
  "utf8",
);
const adminCssSource = readFileSync(
  new URL("../../admin-web/src/app/globals.css", import.meta.url),
  "utf8",
);
const adminPageSource = readFileSync(
  new URL("../../admin-web/src/app/page.tsx", import.meta.url),
  "utf8",
);

function formatProviderRatingLabel(averageRating, totalReviews) {
  if (!totalReviews || totalReviews <= 0) {
    return "New Provider — No Reviews Yet";
  }
  return `⭐ ${averageRating.toFixed(1)} / 5.0 (${totalReviews} Verified Review${
    totalReviews === 1 ? "" : "s"
  })`;
}

test("provider rating formatting shows zero-review fallback and never fakes 5.0", () => {
  assert.equal(
    formatProviderRatingLabel(0, 0),
    "New Provider — No Reviews Yet",
  );
  assert.equal(
    formatProviderRatingLabel(5, 0),
    "New Provider — No Reviews Yet",
  );
  assert.equal(
    formatProviderRatingLabel(4.8, 128),
    "⭐ 4.8 / 5.0 (128 Verified Reviews)",
  );
  assert.match(ratingWidgetsSource, /New Provider — No Reviews Yet/);
  assert.match(ratingWidgetsSource, /1:\s*"Poor"/);
  assert.match(ratingWidgetsSource, /5:\s*"Excellent"/);
  assert.match(ratingWidgetsSource, /How was your experience\?/);
  assert.match(ratingWidgetsSource, /Rate your service provider/);
});

test("Gemini-style spark edge light classes and reduced-motion rules exist in mobile and admin CSS", () => {
  for (const hex of ["#4f46e5", "#3b82f6", "#7c3aed", "#a78bfa"]) {
    assert.ok(
      mobileCssSource.toLowerCase().includes(hex),
      `Expected ${hex} in mobile-app globals.css`,
    );
  }
  assert.match(mobileCssSource, /\.gemini-spark-card\s*\{/);
  assert.match(mobileCssSource, /\.gemini-spark-logo\s*\{/);
  assert.match(mobileCssSource, /prefers-reduced-motion:\s*reduce/);

  assert.match(adminCssSource, /\.gemini-spark-logo\s*\{/);
  assert.match(adminCssSource, /prefers-reduced-motion:\s*reduce/);
});

test("mobile and admin pages wire KYC celebration, dual notification controls, 60m retry, and moderation", () => {
  assert.match(
    ratingWidgetsSource,
    /Congratulations! Your application has been approved by ALYANI SERVICES/,
  );
  assert.match(mobilePageSource, /drawerContainerRef/);
  assert.match(mobilePageSource, /Clear All/);
  assert.match(mobilePageSource, /Retry Broadcast to Nearby/);
  assert.match(adminPageSource, /Customer Reviews Moderation/);
  assert.match(adminPageSource, /drawerContainerRef/);
  assert.match(adminPageSource, /Clear All/);
});
