"use client";

type IconTone = "teal" | "sky" | "purple";

const CATEGORY_TONES: Record<string, IconTone> = {
  electrician: "teal",
  plumber: "sky",
  "ac-technician": "sky",
  "rides-delivery": "teal",
  "events-weddings": "purple",
  "appliance-repair": "teal",
  carpenter: "purple",
  painter: "sky",
  "deep-cleaning": "teal",
  "pest-control": "purple",
  "bulk-material-delivery": "sky",
  "hostels-accommodation": "purple",
  "restaurants-food": "teal",
  "healthcare-diagnostics": "sky",
  "real-estate-property": "purple",
  "car-rental-movers": "sky",
  "home-tutors-quran": "purple",
};

const TONE_CLASSES: Record<IconTone, string> = {
  teal: "border-[#6366F1]/30 bg-[#4F46E5]/[0.14] text-[#818CF8] shadow-inner shadow-[#4F46E5]/15 group-hover:border-[#818CF8]/60 group-hover:bg-[#4F46E5]/[0.22]",
  sky: "border-[#3B82F6]/30 bg-[#3B82F6]/[0.13] text-[#93C5FD] shadow-inner shadow-[#3B82F6]/15 group-hover:border-[#60A5FA]/60 group-hover:bg-[#3B82F6]/[0.22]",
  purple:
    "border-[#7C3AED]/30 bg-[#7C3AED]/[0.14] text-[#C4B5FD] shadow-inner shadow-[#7C3AED]/15 group-hover:border-[#A78BFA]/60 group-hover:bg-[#7C3AED]/[0.22]",
};

function resolveCategoryTone(slug: string): IconTone {
  const normalized = slug.trim().toLowerCase();
  return CATEGORY_TONES[normalized] ?? "teal";
}

export function CategoryIconBadge({
  slug,
  size = "md",
}: {
  slug: string;
  size?: "sm" | "md";
}) {
  const tone = resolveCategoryTone(slug);
  const boxClass = size === "sm" ? "h-10 w-10 rounded-xl" : "h-11 w-11 rounded-2xl";
  return (
    <span
      className={`grid shrink-0 place-items-center border transition-colors ${boxClass} ${TONE_CLASSES[tone]}`}
    >
      <CategorySvgIcon slug={slug} />
    </span>
  );
}

export function CategorySvgIcon({ slug }: { slug: string }) {
  const s = slug.trim().toLowerCase();
  const shared = {
    className: "h-5 w-5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    viewBox: "0 0 24 24",
  };

  // 1. Electrician: Zap / Lightning
  if (s === "electrician" || s.includes("electr")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M13 2 3 14h8l-1 8 10-12h-8l1-8Z" />
      </svg>
    );
  }

  // 2. Plumber: Droplet
  if (s === "plumber" || s.includes("plumb")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        <path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />
      </svg>
    );
  }

  // 3. AC Technician: Snowflake
  if (s === "ac-technician" || s.includes("ac-")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M12 2v20M2 12h20" />
        <path d="m17 7-5 5-5-5M17 17l-5-5-5 5M7 7l5 5 5-5M20 9l-3 3 3 3M4 9l3 3-3 3" />
      </svg>
    );
  }

  // 4. Rides & Delivery: Delivery Bike
  if (s === "rides-delivery" || s.includes("rides")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <circle cx="5.5" cy="17.5" r="3" />
        <circle cx="18.5" cy="17.5" r="3" />
        <path d="M15 6h2l3 8.5M12 17.5H8.5l3-6h5l-2-4H10" />
      </svg>
    );
  }

  // 5. Events & Weddings: Party Popper
  if (s === "events-weddings" || s.includes("event")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M5.8 11.3 2 22l10.7-3.8" />
        <path d="M4 3h.01M22 8h.01M15 2h.01M22 20h.01" />
        <path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10" />
        <path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11-.11.7-.72 1.22-1.43 1.22H17" />
        <path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98-.7.11-1.22.72-1.22 1.43V7" />
        <path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z" />
      </svg>
    );
  }

  // 6. Appliance & UPS/Solar Repair: Battery Charging
  if (s === "appliance-repair" || s.includes("appliance")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M15 7h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-2" />
        <path d="M6 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1" />
        <path d="m11 7-3 5h4l-3 5" />
        <path d="M22 11v2" />
      </svg>
    );
  }

  // 7. Carpenter & Door Locks: Hammer
  if (s === "carpenter" || s.includes("carpent")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9" />
        <path d="m18 15 4-4" />
        <path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5" />
      </svg>
    );
  }

  // 8. Painter & Seepage Repair: Paint Roller
  if (s === "painter" || s.includes("paint")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <rect width="16" height="6" x="2" y="2" rx="2" />
        <path d="M10 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
        <rect width="4" height="6" x="8" y="16" rx="1" />
      </svg>
    );
  }

  // 9. Home & Water Tank Cleaning: Sparkles
  if (s === "deep-cleaning" || s.includes("clean")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
        <path d="M20 3v4M22 5h-4M4 17v2M5 18H3" />
      </svg>
    );
  }

  // 10. Pest & Termite Control: Bug
  if (s === "pest-control" || s.includes("pest")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="m8 2 1.88 1.88M14.12 3.88 16 2" />
        <path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1" />
        <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6" />
        <path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4" />
      </svg>
    );
  }

  // 11. Construction & Bulk Delivery: Truck
  if (s === "bulk-material-delivery" || s.includes("bulk")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <path d="M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </svg>
    );
  }

  // 12. Hostels & Accommodation: Hotel
  if (s === "hostels-accommodation" || s.includes("hostel")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M10 22v-6.57M12 11h.01M12 7h.01M14 15.43V22M15 16a5 5 0 0 0-6 0" />
        <path d="M16 11h.01M16 7h.01M8 11h.01M8 7h.01" />
        <rect x="4" y="2" width="16" height="20" rx="2" />
      </svg>
    );
  }

  // 13. Restaurants & Food: Chef Hat
  if (s === "restaurants-food" || s.includes("restaurant")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z" />
        <path d="M6 17h12" />
      </svg>
    );
  }

  // 14. Healthcare & Diagnostics: Heart Pulse
  if (s === "healthcare-diagnostics" || s.includes("health")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        <path d="M3.22 12H9.5l1.5-3 2 6 1.5-3h5.27" />
      </svg>
    );
  }

  // 15. Real Estate & Property: Building 2
  if (s === "real-estate-property" || s.includes("real-estate")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
        <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
        <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
        <path d="M10 6h4M10 10h4M10 14h4M10 18h4" />
      </svg>
    );
  }

  // 16. Car Rental & Movers: Car Front
  if (s === "car-rental-movers" || s.includes("car")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8" />
        <path d="M7 14h.01M17 14h.01" />
        <rect width="18" height="8" x="3" y="10" rx="2" />
        <path d="M5 18v2M19 18v2" />
      </svg>
    );
  }

  // 17. Home Tutors & Quran: Graduation Cap
  if (s === "home-tutors-quran" || s.includes("tutor")) {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
        <path d="M22 10v6" />
        <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
      </svg>
    );
  }

  // Fallback generic service wrench
  return (
    <svg aria-hidden="true" {...shared}>
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />
    </svg>
  );
}

export function NavIcon({ name }: { name: string }) {
  const shared = {
    className: "h-5 w-5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.85,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    viewBox: "0 0 24 24",
  };

  if (name === "home") {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
        <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      </svg>
    );
  }

  if (name === "book") {
    return (
      <svg aria-hidden="true" {...shared}>
        <circle cx="12" cy="12" r="10" />
        <path d="M8 12h8M12 8v8" />
      </svg>
    );
  }

  if (name === "active") {
    return (
      <svg aria-hidden="true" {...shared}>
        <path d="M8 2v4M16 2v4" />
        <rect width="18" height="18" x="3" y="4" rx="2" />
        <path d="M3 10h18" />
        <path d="m9 16 2 2 4-4" />
      </svg>
    );
  }

  if (name === "dashboard") {
    return (
      <svg aria-hidden="true" {...shared}>
        <rect width="7" height="9" x="3" y="3" rx="1" />
        <rect width="7" height="5" x="14" y="3" rx="1" />
        <rect width="7" height="9" x="14" y="12" rx="1" />
        <rect width="7" height="5" x="3" y="16" rx="1" />
      </svg>
    );
  }

  if (name === "jobs") {
    return (
      <svg aria-hidden="true" {...shared}>
        <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" {...shared}>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}
