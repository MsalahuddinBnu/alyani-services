"use client";

import { useEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";

function getApiUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");
  return "https://alyani-backend.vercel.app/api";
}

function getDeviceLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location is unavailable in this browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () =>
        reject(
          new Error(
            "Could not get your location. Allow location access, use HTTPS, and try again.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  });
}

const ACTIVE_STATUSES = new Set([
  "searching",
  "bidding",
  "accepted",
  "arrived",
  "in_progress",
]);

type Role = "customer" | "provider";
type Language = "en" | "ur";
type Tab = "home" | "new" | "active" | "profile" | "dashboard" | "jobs";

type Category = {
  id: number;
  slug: string;
  name_en: string;
  name_ur: string;
  pricing_mode: "fixed_visit" | "bidding";
  base_visit_fee_pkr: number;
  is_active: boolean;
};

type Booking = {
  id: string;
  customer_id: string;
  provider_id: string | null;
  category_id: number;
  category_name: string;
  pricing_mode: "fixed_visit" | "bidding";
  status: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  provider_lat: number | null;
  provider_lng: number | null;
  address_text: string;
  description: string;
  offered_price_pkr: number;
  agreed_price_pkr: number | null;
  quoted_price_pkr: number | null;
  work_notes: string | null;
  quote_approved: boolean;
  created_at: string;
  customer_name: string;
  customer_phone: string | null;
  provider_name: string | null;
  provider_phone: string | null;
  provider_is_verified: boolean | null;
};

type AvailableJob = {
  id: string;
  category_name: string;
  pricing_mode: "fixed_visit" | "bidding";
  status: string;
  address_text: string;
  description: string;
  offered_price_pkr: number;
  lat: number | null;
  lng: number | null;
  distance_km: number | null;
};

type LocationStatus = "idle" | "requesting" | "granted" | "blocked";

const PAKISTAN_CITIES = [
  "Lahore",
  "Karachi",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
];

type ProviderStatus = {
  is_online: boolean;
  is_verified: boolean;
  is_locked: boolean;
  onboarding_complete: boolean;
  city: string | null;
  current_location: { lat: number; lng: number } | null;
  category_ids: number[];
};

type Wallet = {
  wallet_balance_pkr: number;
  picked_customers_count: number;
  commission_block_limit_pkr: number | null;
  commission_block_limit_picked_count: number | null;
  is_locked: boolean;
  is_online: boolean;
  ledger: { id: string; entry_type: string; amount_pkr: number }[];
};

type KycStatus = {
  is_verified: boolean;
  records: {
    id: string;
    cnic_number: string;
    status: string;
    created_at: string;
  }[];
};

type Message = {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

type AppNotification = {
  id: string;
  title_en: string;
  title_ur: string;
  body_en: string;
  body_ur: string;
  is_read: boolean;
  created_at: string;
};

type NearbyProvider = { user_id: string };
type User = {
  id: string;
  phone: string | null;
  email: string | null;
  full_name: string;
  role: Role;
};
type AuthResponse = {
  access_token: string;
  user: User;
  provider_onboarding_complete: boolean;
};
type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const text = {
  en: {
    customer: "Customer",
    partner: "Provider (Karigar)",
    continueWithGoogle: "Continue with Google",
    quickLogin: "Quick Dev Login",
    home: "Home",
    book: "Book service",
    active: "My bookings",
    profile: "Profile",
    partnerHome: "Provider",
    jobs: "Available jobs",
    welcome: "Trusted home services in Pakistan",
    selectService: "Choose a service",
    bookNow: "Book this service",
    address: "Service address",
    details: "Describe the job",
    materialQuantity: "Material & quantity",
    deliveryDetails: "Delivery details",
    expectedBudget: "Expected budget (PKR)",
    biddingHint: "Enter the materials, delivery requirements, and expected budget. Providers will send their offers.",
    fixedVisitHint: "The fixed visit fee covers inspection. Your service provider sets the final work quote for your approval.",
    notifications: "Notifications",
    markRead: "Mark as read",
    dismiss: "Dismiss",
    noNotifications: "No notifications yet.",
    notificationError: "Could not load notifications.",
    submit: "Send booking request",
    online: "Online",
    offline: "Offline",
    goOnline: "Go online",
    goOffline: "Go offline",
    wallet: "Commission wallet",
    kyc: "CNIC verification",
    noBookings: "No active bookings yet.",
    chat: "Booking chat",
    message: "Write a message",
    send: "Send",
    refresh: "Refresh",
    logout: "Sign out",
    install: "Install app",
    enableLocation: "Enable Location",
    locationPrompt:
      "Location is blocked or unavailable. Matching open jobs by city so nothing stays hidden.",
    cityFallbackLabel: "City fallback",
    incomingRequests: "Incoming customer requests",
    acceptAndOpenMap: "Accept & Open Map",
    acceptedBadge: "Accepted",
    liveMapLink: "Open Live Map",
    directCall: "Call Provider",
  },
  ur: {
    customer: "گاہک",
    partner: "پرووائیڈر (کاریگر)",
    continueWithGoogle: "گوگل کے ساتھ جاری رکھیں",
    quickLogin: "فوری ڈیو لاگ اِن",
    home: "ہوم",
    book: "سروس بک کریں",
    active: "میری بکنگز",
    profile: "پروفائل",
    partnerHome: "پرووائیڈر",
    jobs: "دستیاب کام",
    welcome: "پاکستان میں قابلِ اعتماد ہوم سروسز",
    selectService: "سروس منتخب کریں",
    bookNow: "یہ سروس بک کریں",
    address: "سروس کا پتہ",
    details: "کام کی تفصیل",
    materialQuantity: "سامان اور مقدار",
    deliveryDetails: "ترسیل کی تفصیلات",
    expectedBudget: "متوقع بجٹ (PKR)",
    biddingHint: "سامان، ترسیل کی ضرورت اور متوقع بجٹ درج کریں۔ پرووائیڈرز اپنی قیمتیں بھیجیں گے۔",
    fixedVisitHint: "مقررہ وزٹ فیس معائنے کے لیے ہے۔ پرووائیڈر کام کی حتمی قیمت منظوری کے لیے بھیجے گا۔",
    notifications: "اطلاعات",
    markRead: "پڑھی ہوئی نشان زد کریں",
    dismiss: "بند کریں",
    noNotifications: "ابھی کوئی اطلاع نہیں۔",
    notificationError: "اطلاعات لوڈ نہیں ہو سکیں۔",
    submit: "بکنگ کی درخواست بھیجیں",
    online: "آن لائن",
    offline: "آف لائن",
    goOnline: "آن لائن ہوں",
    goOffline: "آف لائن ہوں",
    wallet: "کمیشن والیٹ",
    kyc: "شناختی کارڈ کی تصدیق",
    noBookings: "ابھی کوئی فعال بکنگ نہیں۔",
    chat: "بکنگ چیٹ",
    message: "پیغام لکھیں",
    send: "بھیجیں",
    refresh: "تازہ کریں",
    logout: "لاگ آؤٹ",
    install: "ایپ انسٹال کریں",
    enableLocation: "لوکیشن فعال کریں",
    locationPrompt:
      "جی پی ایس لوکیشن بند یا دستیاب نہیں ہے۔ شہر کے مطابق دستیاب کام دکھائے جا رہے ہیں۔",
    cityFallbackLabel: "متبادل شہر",
    incomingRequests: "گاہک کی نئی درخواستیں",
    acceptAndOpenMap: "قبول کریں اور نقشہ کھولیں",
    acceptedBadge: "قبول شدہ",
    liveMapLink: "لائیو نقشہ کھولیں",
    directCall: "پرووائیڈر کو کال کریں",
  },
} satisfies Record<Language, Record<string, string>>;

async function apiRequest<T>(
  path: string,
  token?: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${getApiUrl()}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const body = payload as { message?: string | string[] } | null;
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : body?.message;
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return payload as T;
}

function formatPkr(amount: number) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function safePhone(phone: string | null | undefined) {
  return phone?.replace(/[^\d]/g, "") ?? "";
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

function isActive(booking: Booking) {
  return ACTIVE_STATUSES.has(booking.status);
}

function categoryName(category: Category, language: Language) {
  return language === "ur" ? category.name_ur : category.name_en;
}

async function requestNotificationPermission() {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    window.Notification.permission !== "default"
  ) {
    return;
  }
  try {
    await window.Notification.requestPermission();
  } catch (requestError) {
    console.error("Could not request notification permission.", requestError);
  }
}

function Icon({ name }: { name: string }) {
  const icons: Record<string, string> = {
    home: "⌂",
    book: "+",
    active: "▣",
    profile: "◉",
    jobs: "▤",
    dashboard: "◈",
  };
  return <span aria-hidden="true" className="text-lg leading-none">{icons[name] ?? "•"}</span>;
}

function MobileNotificationCenter({
  language,
  token,
  text,
}: {
  language: Language;
  token: string;
  text: Record<string, string>;
}) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [banner, setBanner] = useState<AppNotification | null>(null);
  const [error, setError] = useState("");
  const seenIds = useRef(new Set<string>());
  const hasLoaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let running = false;
    const poll = async () => {
      if (running) return;
      running = true;
      try {
        const next = await apiRequest<AppNotification[]>("/notifications", token);
        if (cancelled) return;
        const fresh = hasLoaded.current
          ? next.filter(
              (notification) =>
                !notification.is_read && !seenIds.current.has(notification.id),
            )
          : [];
        next.forEach((notification) => seenIds.current.add(notification.id));
        hasLoaded.current = true;
        setNotifications(next);
        setError("");

        if (fresh.length > 0) {
          setBanner(fresh[0] ?? null);
          if (
            "Notification" in window &&
            window.Notification.permission === "granted" &&
            "serviceWorker" in navigator
          ) {
            try {
              const registration = await navigator.serviceWorker.ready;
              for (const notification of fresh) {
                await registration.showNotification(
                  language === "ur"
                    ? notification.title_ur
                    : notification.title_en,
                  {
                    body:
                      language === "ur"
                        ? notification.body_ur
                        : notification.body_en,
                    icon: "/icon-192.png",
                    tag: notification.id,
                  },
                );
              }
            } catch (notificationError) {
              if (!cancelled) {
                setError(
                  notificationError instanceof Error
                    ? notificationError.message
                    : "Could not show a system notification.",
                );
              }
            }
          }
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : text.notificationError,
          );
        }
      } finally {
        running = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [language, text.notificationError, token]);

  async function markAsRead(notificationId: string) {
    try {
      await apiRequest(
        `/notifications/${notificationId}/read`,
        token,
        { method: "PATCH" },
      );
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === notificationId
            ? { ...notification, is_read: true }
            : notification,
        ),
      );
      setBanner((current) =>
        current?.id === notificationId ? null : current,
      );
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : text.notificationError,
      );
    }
  }

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read,
  ).length;

  return (
    <>
      <div className="relative">
        <button
          aria-expanded={isOpen}
          aria-label={`${text.notifications}: ${unreadCount}`}
          className="relative grid h-10 w-10 place-items-center rounded-full border border-white/10 text-lg text-slate-200 hover:border-[#00F5D4]/40 hover:text-[#00F5D4]"
          onClick={() => {
            void requestNotificationPermission();
            setIsOpen((current) => !current);
          }}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
          >
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
            <path d="M10 21h4" />
          </svg>
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-5 text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
        {isOpen && (
          <section className="absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#0A1424] shadow-2xl">
            <h2 className="border-b border-white/[0.08] px-4 py-3 text-sm font-semibold">
              {text.notifications}
            </h2>
            {error && (
              <p className="px-4 py-3 text-xs text-rose-200" role="alert">
                {error}
              </p>
            )}
            {notifications.length === 0 ? (
              <p className="px-4 py-5 text-sm text-slate-400">
                {text.noNotifications}
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-white/[0.07] overflow-y-auto">
                {notifications.map((notification) => (
                  <li className="px-4 py-3" key={notification.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">
                          {language === "ur"
                            ? notification.title_ur
                            : notification.title_en}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-slate-400">
                          {language === "ur"
                            ? notification.body_ur
                            : notification.body_en}
                        </p>
                      </div>
                      {!notification.is_read && (
                        <button
                          className="shrink-0 text-[11px] font-semibold text-[#00F5D4]"
                          onClick={() => void markAsRead(notification.id)}
                          type="button"
                        >
                          {text.markRead}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      {banner && (
        <div
          className="fixed inset-x-4 top-[4.5rem] z-[60] mx-auto max-w-lg rounded-2xl border border-[#00F5D4]/30 bg-[#0A1424] p-4 shadow-xl"
          role="status"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">
                {language === "ur" ? banner.title_ur : banner.title_en}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-300">
                {language === "ur" ? banner.body_ur : banner.body_en}
              </p>
            </div>
            <button
              aria-label={text.dismiss}
              className="text-xs text-[#00F5D4]"
              onClick={() => setBanner(null)}
              type="button"
            >
              {text.dismiss}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function Home() {
  const [language, setLanguage] = useState<Language>("en");
  const [role, setRole] = useState<Role>("customer");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [devAuthBypassAvailable, setDevAuthBypassAvailable] = useState(false);
  const [providerOnboardingRequired, setProviderOnboardingRequired] =
    useState(false);
  const [onboardingFullName, setOnboardingFullName] = useState("");
  const [onboardingPhone, setOnboardingPhone] = useState("");
  const [onboardingCity, setOnboardingCity] = useState("");
  const [onboardingCategoryId, setOnboardingCategoryId] = useState("");
  const [onboardingCnicNumber, setOnboardingCnicNumber] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [categories, setCategories] = useState<Category[]>([]);
  const [nearbyCounts, setNearbyCounts] = useState<Record<number, number>>({});
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [availableJobs, setAvailableJobs] = useState<AvailableJob[]>([]);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [kycStatus, setKycStatus] = useState<KycStatus | null>(null);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [offeredPrice, setOfferedPrice] = useState("500");
  const [quotePrice, setQuotePrice] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [deviceLocation, setDeviceLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle");
  const [fallbackCity, setFallbackCity] = useState("Lahore");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const t = text[language];
  const homeCategories = categories;
  const bookableCategories = categories;
  const defaultOnboardingCategory = categories[0];
  const selectedOnboardingCategoryId =
    onboardingCategoryId ||
    (defaultOnboardingCategory ? String(defaultOnboardingCategory.id) : "");
  const selectedBookingCategory =
    bookableCategories.find(
      (category) => String(category.id) === selectedCategoryId,
    ) ?? bookableCategories[0];
  const isBiddingBooking =
    selectedBookingCategory?.pricing_mode === "bidding";
  const activeBooking =
    bookings.find((booking) => booking.id === selectedBookingId) ??
    bookings.find(isActive);

  useEffect(() => {
    let cancelled = false;
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js")
        .catch((registrationError: unknown) =>
          console.error("PWA service worker registration failed.", registrationError),
        );
    }
    const installListener = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", installListener);
    void apiRequest<Category[]>("/categories")
      .then((result) => {
        if (!cancelled) setCategories(result);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load service categories.",
          );
        }
      });
    void apiRequest<{ dev_auth_bypass: boolean }>("/auth/options")
      .then((options) => {
        if (!cancelled) setDevAuthBypassAvailable(options.dev_auth_bypass);
      })
      .catch((optionsError: unknown) => {
        console.error("Could not load authentication options.", optionsError);
      });
    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", installListener);
    };
  }, []);

  async function requestLocation(options?: { syncProvider?: boolean }) {
    setLocationStatus("requesting");
    try {
      const coords = await getDeviceLocation();
      setDeviceLocation(coords);
      setLocationStatus("granted");
      if (
        options?.syncProvider &&
        token &&
        role === "provider" &&
        providerStatus?.is_online
      ) {
        try {
          const updated = await apiRequest<ProviderStatus>(
            "/providers/status",
            token,
            {
              method: "PATCH",
              body: JSON.stringify({
                lat: coords.lat,
                lng: coords.lng,
                city: fallbackCity,
              }),
            },
          );
          setProviderStatus((current) =>
            current ? { ...current, ...updated } : updated,
          );
          void loadAvailableJobs();
        } catch (syncError) {
          console.error("Could not sync provider GPS location.", syncError);
        }
      }
      return coords;
    } catch {
      setLocationStatus("blocked");
      return null;
    }
  }

  useEffect(() => {
    if (!token || !user || (user.role === "provider" && providerOnboardingRequired)) {
      return;
    }
    void requestLocation({ syncProvider: user.role === "provider" });
    // Trigger automatic geolocation whenever dashboard opens for customer or provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.id, user?.role, providerOnboardingRequired]);

  useEffect(() => {
    if (
      role !== "customer" ||
      !token ||
      !categories.some(
        (category) =>
          category.is_active && category.pricing_mode === "fixed_visit",
      )
    ) {
      return;
    }
    if (!deviceLocation && locationStatus !== "blocked") {
      return;
    }
    let cancelled = false;
    const services = categories.filter(
      (category) =>
        category.is_active && category.pricing_mode === "fixed_visit",
    );
    const loadCounts = async () => {
      try {
        const locationQuery = deviceLocation
          ? `lat=${deviceLocation.lat}&lng=${deviceLocation.lng}&radius_km=10`
          : `city=${encodeURIComponent(fallbackCity)}`;
        const results = await Promise.all(
          services.map(async (category) => {
            const providers = await apiRequest<NearbyProvider[]>(
              `/providers/nearby?${locationQuery}&category_id=${category.id}`,
            );
            return [category.id, providers.length] as const;
          }),
        );
        if (!cancelled) setNearbyCounts(Object.fromEntries(results));
      } catch (requestError) {
        if (!cancelled) {
          console.error("Could not load nearby provider counts.", requestError);
        }
      }
    };
    void loadCounts();
    return () => {
      cancelled = true;
    };
  }, [role, token, categories, deviceLocation, locationStatus, fallbackCity]);

  useEffect(() => {
    if (
      !token ||
      !user ||
      (user.role === "provider" && providerOnboardingRequired)
    ) {
      return;
    }
    let cancelled = false;
    const loadAccount = async () => {
      await Promise.resolve();
      if (cancelled) return;
      try {
        if (user.role === "provider") {
          const [mine, walletResult, kycResult, statusResult] =
            await Promise.all([
              apiRequest<Booking[]>("/bookings/mine", token),
              apiRequest<Wallet>("/wallet/me", token),
              apiRequest<KycStatus>("/kyc/status", token),
              apiRequest<ProviderStatus>("/providers/me", token),
            ]);
          if (cancelled) return;
          setBookings(mine);
          setWallet(walletResult);
          setKycStatus(kycResult);
          setProviderStatus(statusResult);
          setSelectedCategoryIds(statusResult.category_ids);
          if (statusResult.city) {
            setFallbackCity(statusResult.city);
          }
          if (statusResult.is_online) {
            try {
              const jobs = await apiRequest<AvailableJob[]>(
                "/bookings/available",
                token,
              );
              if (!cancelled) setAvailableJobs(jobs);
            } catch (jobsError) {
              console.error("Could not load available jobs.", jobsError);
            }
          }
        } else {
          const mine = await apiRequest<Booking[]>("/bookings/mine", token);
          if (cancelled) return;
          setBookings(mine);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load your account.",
          );
        }
      }
    };
    void loadAccount();
    return () => {
      cancelled = true;
    };
  }, [token, user, providerOnboardingRequired]);

  useEffect(() => {
    if (
      !token ||
      !user ||
      (user.role === "provider" && providerOnboardingRequired)
    ) {
      return;
    }
    let cancelled = false;
    const refreshLiveData = async () => {
      try {
        const nextBookings = await apiRequest<Booking[]>("/bookings/mine", token);
        if (cancelled) return;
        setBookings(nextBookings);
        if (user.role === "provider") {
          const [nextWallet, nextStatus] = await Promise.all([
            apiRequest<Wallet>("/wallet/me", token),
            apiRequest<ProviderStatus>("/providers/me", token),
          ]);
          if (cancelled) return;
          setWallet(nextWallet);
          setProviderStatus(nextStatus);
          if (nextStatus.is_online) {
            const nextJobs = await apiRequest<AvailableJob[]>(
              "/bookings/available",
              token,
            );
            if (!cancelled) setAvailableJobs(nextJobs);
          } else {
            setAvailableJobs([]);
          }
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not refresh live booking data.",
          );
        }
      }
    };
    const timer = window.setInterval(() => void refreshLiveData(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token, user, providerOnboardingRequired]);

  const activeBookingId = activeBooking?.id;
  useEffect(() => {
    if (!token || !activeBookingId) return;
    let cancelled = false;
    const loadMessages = async () => {
      try {
        const result = await apiRequest<Message[]>(
          `/bookings/${activeBookingId}/messages`,
          token,
        );
        if (!cancelled) setMessages(result);
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load booking messages.",
          );
        }
      }
    };
    void loadMessages();
    const timer = window.setInterval(() => void loadMessages(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token, activeBookingId]);

  function acceptAuth(response: AuthResponse) {
    setToken(response.access_token);
    setUser(response.user);
    setRole(response.user.role);
    const onboardingRequired =
      response.user.role === "provider" &&
      !response.provider_onboarding_complete;
    setProviderOnboardingRequired(onboardingRequired);
    setOnboardingFullName(response.user.full_name);
    setTab(response.user.role === "provider" ? "dashboard" : "home");
    setNotice(
      onboardingRequired
        ? "Complete your provider profile to submit it for review."
        : `Welcome, ${response.user.full_name}.`,
    );
  }

  async function signInWithGoogle(idToken: string) {
    await requestNotificationPermission();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await apiRequest<AuthResponse>(
        "/auth/google",
        undefined,
        {
          method: "POST",
          body: JSON.stringify({
            id_token: idToken,
            role,
          }),
        },
      );
      acceptAuth(response);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Google sign-in failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function devLogin() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await apiRequest<AuthResponse>("/auth/dev-login", undefined, {
        method: "POST",
        body: JSON.stringify({ role }),
      });
      acceptAuth(response);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Development sign-in failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function completeProviderOnboarding(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!token || !user || user.role !== "provider") return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiRequest("/providers/onboarding", token, {
        method: "POST",
        body: JSON.stringify({
          full_name: onboardingFullName.trim(),
          phone: onboardingPhone.trim(),
          category_id: Number(onboardingCategoryId),
          city: onboardingCity.trim(),
          cnic_number: onboardingCnicNumber.trim(),
        }),
      });
      setUser({
        ...user,
        full_name: onboardingFullName.trim(),
        phone: onboardingPhone.trim(),
      });
      setProviderOnboardingRequired(false);
      setKycStatus(await apiRequest<KycStatus>("/kyc/status", token));
      setTab("dashboard");
      setNotice("Application submitted. Your account is pending admin approval.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not submit your provider application.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setToken(null);
    setUser(null);
    setProviderOnboardingRequired(false);
    setBookings([]);
    setMessages([]);
    setNotice("");
  }

  async function refreshBookings() {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<Booking[]>("/bookings/mine", token);
      setBookings(result);
      setNotice(t.refresh);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Refresh failed.");
    } finally {
      setBusy(false);
    }
  }

  async function loadAvailableJobs() {
    if (!token) return;
    setLoadingJobs(true);
    setError("");
    try {
      setAvailableJobs(
        await apiRequest<AvailableJob[]>("/bookings/available", token),
      );
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not load jobs. Complete verification and go online first.",
      );
    } finally {
      setLoadingJobs(false);
    }
  }

  async function createBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const categoryId = Number(selectedCategoryId || selectedBookingCategory?.id);
    if (!bookableCategories.some((category) => category.id === categoryId)) {
      setError("Choose an active service category.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const location = deviceLocation ?? (await requestLocation());
      const booking = await apiRequest<{ id: string }>(
        "/bookings",
        token,
        {
          method: "POST",
          body: JSON.stringify({
            category_id: categoryId,
            ...(location ? { lat: location.lat, lng: location.lng } : {}),
            city: fallbackCity,
            address_text: address.trim(),
            description: description.trim(),
            offered_price_pkr: Number(offeredPrice),
          }),
        },
      );
      setSelectedBookingId(booking.id);
      setTab("active");
      setDescription("");
      setNotice(
        location
          ? "Booking request sent."
          : `Booking request sent using ${fallbackCity} city matching.`,
      );
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not create booking.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateProviderStatus(isOnline: boolean) {
    if (!token) return;
    if (isOnline && selectedCategoryIds.length === 0) {
      setError("Select at least one service before going online.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const location = isOnline ? await requestLocation() : null;
      const result = await apiRequest<ProviderStatus>(
        "/providers/status",
        token,
        {
          method: "PATCH",
          body: JSON.stringify({
            is_online: isOnline,
            ...(location ? { lat: location.lat, lng: location.lng } : {}),
            city: fallbackCity,
            category_ids: selectedCategoryIds,
          }),
        },
      );
      setProviderStatus((current) =>
        current ? { ...current, ...result } : result,
      );
      if (isOnline) {
        setNotice(
          location
            ? "You are online for nearby bookings."
            : `You are online with ${fallbackCity} city fallback.`,
        );
        void loadAvailableJobs();
      } else {
        setAvailableJobs([]);
        setNotice("You are offline.");
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not update status.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function acceptVisit(booking: AvailableJob) {
    if (!token) return;
    const mapWindow = window.open("about:blank", "_blank");
    if (mapWindow) mapWindow.opener = null;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${booking.id}/accept`, token, { method: "POST" });
    } catch (requestError) {
      if (mapWindow && !mapWindow.closed) mapWindow.close();
      setError(requestError instanceof Error ? requestError.message : "Could not accept visit.");
      setBusy(false);
      return;
    }

    if (mapWindow) {
      const mapUrl =
        booking.lat !== null && booking.lng !== null
          ? `https://www.google.com/maps/dir/?api=1&destination=${booking.lat},${booking.lng}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(booking.address_text)}`;
      mapWindow.location.replace(mapUrl);
    }
    setSelectedBookingId(booking.id);
    setTab("active");
    setNotice("Visit accepted. Navigate to the customer and submit your quote after inspection.");
    try {
      const [nextBookings, nextWallet, nextStatus] = await Promise.all([
        apiRequest<Booking[]>("/bookings/mine", token),
        apiRequest<Wallet>("/wallet/me", token),
        apiRequest<ProviderStatus>("/providers/me", token),
      ]);
      setBookings(nextBookings);
      setWallet(nextWallet);
      setProviderStatus(nextStatus);
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? `Visit accepted, but refresh failed: ${refreshError.message}`
          : "Visit accepted, but booking details could not be refreshed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitQuote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !activeBooking) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${activeBooking.id}/quote`, token, {
        method: "POST",
        body: JSON.stringify({
          quoted_price_pkr: Number(quotePrice),
          work_notes: quoteNotes.trim(),
        }),
      });
      setNotice("Your quote was sent to the customer.");
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send quote.");
    } finally {
      setBusy(false);
    }
  }

  async function updateBookingStatus(status: "arrived" | "in_progress" | "completed") {
    if (!token || !activeBooking) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${activeBooking.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
      setNotice(`Booking marked ${statusLabel(status)}.`);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not update booking.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function approveQuote() {
    if (!token || !activeBooking) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(
        `/bookings/${activeBooking.id}/quote/approve`,
        token,
        { method: "PATCH" },
      );
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
      setNotice("Provider quote approved.");
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Could not approve quote.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !activeBooking || !messageDraft.trim()) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${activeBooking.id}/messages`, token, {
        method: "POST",
        body: JSON.stringify({ content: messageDraft.trim() }),
      });
      setMessageDraft("");
      setMessages(
        await apiRequest<Message[]>(
          `/bookings/${activeBooking.id}/messages`,
          token,
        ),
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send message.");
    } finally {
      setBusy(false);
    }
  }

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  function navigate(nextTab: Tab) {
    setTab(nextTab);
    if (nextTab === "jobs") void loadAvailableJobs();
  }

  function navigateBack() {
    navigate(role === "customer" ? "home" : "dashboard");
  }

  const navItems: { id: Tab; label: string; icon: string }[] =
    role === "customer"
      ? [
          { id: "home", label: t.home, icon: "home" },
          { id: "new", label: t.book, icon: "book" },
          { id: "active", label: t.active, icon: "active" },
          { id: "profile", label: t.profile, icon: "profile" },
        ]
      : [
          { id: "dashboard", label: t.partnerHome, icon: "dashboard" },
          { id: "jobs", label: t.jobs, icon: "jobs" },
          { id: "active", label: t.active, icon: "active" },
          { id: "profile", label: t.profile, icon: "profile" },
        ];

  if (!token || !user) {
    return (
      <main
        className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-10"
        dir={language === "ur" ? "rtl" : "ltr"}
      >
        <div className="pointer-events-none absolute -left-32 top-[-8rem] h-72 w-72 rounded-full bg-[#00F5D4]/10 blur-[100px]" />
        <section className="relative z-10 w-full max-w-md rounded-[2rem] border border-white/10 bg-[#0A1424]/95 p-6 shadow-2xl shadow-black/30 sm:p-8">
          <div className="mb-7 flex items-center justify-between">
            <Brand />
            <LanguageToggle language={language} onChange={setLanguage} />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#00F5D4]">
            PAKISTAN
          </p>
          <h1 className="mt-2 text-2xl font-bold">{t.welcome}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Book a trusted service or join as a service provider.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-[#060D1A] p-1">
            {(["customer", "provider"] as const).map((nextRole) => (
              <button
                aria-pressed={role === nextRole}
                className={`relative z-10 cursor-pointer touch-manipulation pointer-events-auto rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                  role === nextRole
                    ? "bg-[#00F5D4] text-[#04101C]"
                    : "text-slate-400 hover:text-white"
                }`}
                key={nextRole}
                onClick={() => {
                  setRole((currentRole) =>
                    currentRole === nextRole ? currentRole : nextRole,
                  );
                }}
                type="button"
              >
                {nextRole === "customer" ? t.customer : t.partner}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-4">
            <p className="text-center text-sm font-semibold text-slate-300">
              {t.continueWithGoogle}
            </p>
            {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
              <div className={busy ? "pointer-events-none opacity-50" : ""}>
                <GoogleLogin
                  onError={() => setError("Google sign-in was cancelled or failed.")}
                  onSuccess={(credentialResponse) => {
                    if (!credentialResponse.credential) {
                      setError("Google did not return a sign-in credential.");
                      return;
                    }
                    void signInWithGoogle(credentialResponse.credential);
                  }}
                  text="continue_with"
                />
              </div>
            ) : (
              <Notice kind="warning">
                Google sign-in is not configured. Set
                NEXT_PUBLIC_GOOGLE_CLIENT_ID.
              </Notice>
            )}
            {devAuthBypassAvailable && (
              <button
                className="w-full rounded-xl border border-[#00F5D4]/25 bg-[#00F5D4]/[0.06] px-4 py-3 text-sm font-semibold text-[#00F5D4] hover:bg-[#00F5D4]/[0.12] disabled:opacity-50"
                disabled={busy}
                onClick={() => void devLogin()}
                type="button"
              >
                {t.quickLogin}
              </button>
            )}
            {error && <Notice kind="error">{error}</Notice>}
            {notice && <Notice kind="success">{notice}</Notice>}
          </div>
        </section>
      </main>
    );
  }

  if (providerOnboardingRequired && user.role === "provider") {
    return (
      <main
        className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-10"
        dir={language === "ur" ? "rtl" : "ltr"}
      >
        <section className="relative z-10 w-full max-w-lg rounded-[2rem] border border-white/10 bg-[#0A1424]/95 p-6 shadow-2xl shadow-black/30 sm:p-8">
          <div className="mb-7 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                aria-label="Back to role selection"
                className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-300"
                onClick={() => void signOut()}
                type="button"
              >
                ← Back
              </button>
              <Brand />
            </div>
            <LanguageToggle language={language} onChange={setLanguage} />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#00F5D4]">
            Provider application
          </p>
          <h1 className="mt-2 text-2xl font-bold">Complete your onboarding</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Submit your profile and CNIC number. Your provider account stays
            pending until an administrator reviews it.
          </p>
          <form
            className="mt-6 space-y-4"
            onSubmit={completeProviderOnboarding}
          >
            <Field label="Full name">
              <input
                autoComplete="name"
                className={inputClass}
                maxLength={120}
                minLength={2}
                onChange={(event) => setOnboardingFullName(event.target.value)}
                required
                value={onboardingFullName}
              />
            </Field>
            <Field label="Phone number">
              <input
                autoComplete="tel"
                className={inputClass}
                onChange={(event) => setOnboardingPhone(event.target.value)}
                placeholder="+923001234567"
                required
                value={onboardingPhone}
              />
            </Field>
            <Field label="Service category">
              <select
                className={inputClass}
                onChange={(event) => setOnboardingCategoryId(event.target.value)}
                required
                value={selectedOnboardingCategoryId}
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {categoryName(category, language)}
                    {!category.is_active ? " · Not currently active" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="City">
              <input
                autoComplete="address-level2"
                className={inputClass}
                maxLength={100}
                minLength={2}
                onChange={(event) => setOnboardingCity(event.target.value)}
                required
                value={onboardingCity}
              />
            </Field>
            <Field label="13-digit CNIC number">
              <input
                autoComplete="off"
                className={inputClass}
                inputMode="numeric"
                maxLength={13}
                minLength={13}
                onChange={(event) =>
                  setOnboardingCnicNumber(
                    event.target.value.replace(/\D/g, "").slice(0, 13),
                  )
                }
                pattern="\d{13}"
                placeholder="3520212345671"
                required
                value={onboardingCnicNumber}
              />
            </Field>
            <PrimaryButton
              disabled={
                busy ||
                categories.length === 0 ||
                onboardingCnicNumber.length !== 13
              }
              type="submit"
            >
              {busy ? "Submitting..." : "Submit for admin approval"}
            </PrimaryButton>
          </form>
          {error && <Notice kind="error">{error}</Notice>}
          <button
            className="mt-4 w-full rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-slate-300"
            onClick={() => void signOut()}
            type="button"
          >
            {t.logout}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main
      className="min-h-screen bg-[#060D1A] pb-[calc(6rem+env(safe-area-inset-bottom))] text-slate-100"
      dir={language === "ur" ? "rtl" : "ltr"}
    >
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#060D1A]/95 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <div className="flex items-center gap-2">
            {tab !== (role === "customer" ? "home" : "dashboard") && (
              <button
                aria-label="Back to home"
                className="rounded-lg border border-white/10 px-3 py-2 text-sm font-semibold text-slate-300"
                onClick={navigateBack}
                type="button"
              >
                ← Back
              </button>
            )}
            <Brand compact />
          </div>
          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                className="rounded-full border border-[#00F5D4]/25 px-3 py-2 text-xs font-semibold text-[#00F5D4]"
                onClick={() => void installApp()}
                type="button"
              >
                {t.install}
              </button>
            )}
            <MobileNotificationCenter
              language={language}
              text={t}
              token={token}
            />
            <LanguageToggle language={language} onChange={setLanguage} />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-lg px-4 pb-8 pt-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">
              {role === "customer" ? t.customer : t.partner}
            </p>
            <h1 className="mt-1 text-lg font-bold">{user.full_name}</h1>
          </div>
          <span className="rounded-full border border-[#00F5D4]/20 bg-[#00F5D4]/[0.07] px-3 py-1 text-xs text-[#00F5D4]">
            Pakistan
          </span>
        </div>

        {error && <Notice kind="error">{error}</Notice>}
        {notice && <Notice kind="success">{notice}</Notice>}

        {locationStatus === "blocked" && (
          <div className="mb-4 rounded-2xl border border-amber-300/25 bg-amber-300/[0.07] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-amber-100">
                  {t.locationPrompt}
                </p>
                <p className="text-xs text-amber-200/80">
                  {language === "en"
                    ? text.ur.locationPrompt
                    : text.en.locationPrompt}
                </p>
              </div>
              <button
                className="shrink-0 rounded-xl bg-[#00F5D4] px-4 py-2.5 text-xs font-bold text-[#04101C]"
                onClick={() =>
                  void requestLocation({ syncProvider: role === "provider" })
                }
                type="button"
              >
                {t.enableLocation}
              </button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-amber-300/15 pt-3">
              <span className="text-xs font-semibold text-amber-100/90">
                {t.cityFallbackLabel}:
              </span>
              <select
                className="rounded-lg border border-amber-300/25 bg-[#060D1A] px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
                onChange={(event) => {
                  const nextCity = event.target.value;
                  setFallbackCity(nextCity);
                  if (role === "provider" && token && providerStatus?.is_online) {
                    void apiRequest<ProviderStatus>("/providers/status", token, {
                      method: "PATCH",
                      body: JSON.stringify({ city: nextCity }),
                    }).then(() => void loadAvailableJobs());
                  }
                }}
                value={fallbackCity}
              >
                {PAKISTAN_CITIES.map((cityName) => (
                  <option key={cityName} value={cityName}>
                    {cityName}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {role === "customer" && tab === "home" && (
          <section className="space-y-5">
            <div className="overflow-hidden rounded-[1.7rem] border border-[#00F5D4]/15 bg-gradient-to-br from-[#0C2A34] via-[#0A1928] to-[#0A1424] p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#00F5D4]">
                PAKISTAN
              </p>
              <h2 className="mt-3 max-w-xs text-2xl font-bold leading-tight">
                {t.welcome}
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Verified local professionals, fair prices, easy booking.
              </p>
              <button
                className="mt-5 rounded-xl bg-[#00F5D4] px-4 py-3 text-sm font-bold text-[#04101C]"
                onClick={() => navigate("new")}
                type="button"
              >
                {t.book}
              </button>
            </div>
            <div>
              <div className="mb-3 flex items-end justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                    Service catalog
                  </p>
                  <h2 className="mt-1 text-lg font-bold">{t.selectService}</h2>
                </div>
                <span className="text-xs text-slate-500">
                  {categories.length} services
                </span>
              </div>
              <div className="space-y-3">
                {homeCategories.map((category) => (
                  <article
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#0A1424] p-4"
                    key={category.id}
                  >
                    <div className="min-w-0">
                      <h3 className="font-semibold">{categoryName(category, language)}</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {!category.is_active
                          ? "Not currently active"
                          : category.pricing_mode === "fixed_visit"
                            ? `${formatPkr(category.base_visit_fee_pkr)} fixed visit fee`
                            : "Provider bids on your request"}
                      </p>
                      {category.is_active &&
                        category.pricing_mode === "fixed_visit" && (
                          <p className="mt-2 text-xs text-[#00F5D4]">
                            {nearbyCounts[category.id] ?? 0} verified providers nearby
                          </p>
                        )}
                    </div>
                    <button
                      className="shrink-0 rounded-xl border border-[#00F5D4]/25 px-3 py-2 text-xs font-bold text-[#00F5D4] disabled:cursor-not-allowed disabled:opacity-40"
                      disabled={!category.is_active}
                      onClick={() => {
                        setSelectedCategoryId(String(category.id));
                        setOfferedPrice("500");
                        navigate("new");
                      }}
                      type="button"
                    >
                      {t.bookNow}
                    </button>
                  </article>
                ))}
                {homeCategories.length === 0 && (
                  <p className="rounded-2xl border border-white/10 p-4 text-sm text-slate-400">
                    Service categories are loading or unavailable.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {role === "customer" && tab === "new" && (
          <section className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-5">
            <SectionHeading eyebrow="New request" title={t.book} />
            <form className="mt-5 space-y-4" onSubmit={createBooking}>
              <Field label={t.selectService}>
                <select
                  className={inputClass}
                  onChange={(event) => {
                    const categoryId = event.target.value;
                    const category = categories.find(
                      (item) => String(item.id) === categoryId,
                    );
                    setSelectedCategoryId(categoryId);
                    setOfferedPrice(
                      category?.pricing_mode === "bidding" ? "" : "500",
                    );
                  }}
                  required
                  value={
                    selectedCategoryId ||
                    String(bookableCategories[0]?.id ?? "")
                  }
                >
                  {bookableCategories.length === 0 && (
                    <option value="" disabled>
                      No active services
                    </option>
                  )}
                  {categories.map((category) => (
                    <option
                      disabled={!category.is_active}
                      key={category.id}
                      value={category.id}
                    >
                      {categoryName(category, language)} ·{" "}
                      {category.pricing_mode === "fixed_visit"
                        ? formatPkr(category.base_visit_fee_pkr)
                        : language === "ur"
                          ? "بولی کی بنیاد پر"
                          : "Bidding"}
                      {!category.is_active ? " · Not currently active" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={isBiddingBooking ? t.deliveryDetails : t.address}>
                <input
                  className={inputClass}
                  onChange={(event) => setAddress(event.target.value)}
                  required
                  placeholder={
                    language === "ur"
                      ? "گھر / گلی، علاقہ، شہر"
                      : "House / Street, Area, City"
                  }
                  value={address}
                />
              </Field>
              <Field label={isBiddingBooking ? t.materialQuantity : t.details}>
                <textarea
                  className={`${inputClass} min-h-28 resize-y`}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={
                    isBiddingBooking
                      ? language === "ur"
                        ? "مثلاً 1,000 اینٹیں، سیمنٹ کی 50 بوریاں"
                        : "e.g. 1,000 bricks, 50 cement bags"
                      : language === "ur"
                        ? "پرووائیڈر کو بتائیں کہ کیا کام درکار ہے..."
                        : "Tell the provider what needs to be done..."
                  }
                  required
                  value={description}
                />
              </Field>
              <Field label={isBiddingBooking ? t.expectedBudget : "Initial offer (PKR)"}>
                <input
                  className={inputClass}
                  min="0"
                  onChange={(event) => setOfferedPrice(event.target.value)}
                  required
                  step="1"
                  type="number"
                  value={offeredPrice}
                />
              </Field>
              <p className="text-xs leading-5 text-slate-500">
                {isBiddingBooking ? t.biddingHint : t.fixedVisitHint}
                {!isBiddingBooking &&
                  " Enter 0 if you need a quote after the provider inspects the job."}
              </p>
              <PrimaryButton disabled={busy || categories.length === 0} type="submit">
                {busy ? "Sending..." : t.submit}
              </PrimaryButton>
            </form>
          </section>
        )}

        {role === "customer" && tab === "active" && (
          <ActiveBookingView
            activeBooking={activeBooking}
            bookings={bookings}
            busy={busy}
            language={language}
            messages={messages}
            messageDraft={messageDraft}
            onApproveQuote={approveQuote}
            onChoose={(id) => setSelectedBookingId(id)}
            onDraftChange={setMessageDraft}
            onRefresh={refreshBookings}
            onSendMessage={sendMessage}
            role="customer"
            t={t}
            userId={user.id}
          />
        )}

        {role === "provider" && tab === "dashboard" && (
          <section className="space-y-4">
            {providerStatus?.is_locked && (
              <div className="rounded-2xl border border-rose-400/30 bg-rose-400/10 p-4">
                <p className="font-bold text-rose-200">Account Locked</p>
                <p className="mt-1 text-sm text-rose-200/75">
                  Settle outstanding commission or contact support before going online.
                </p>
              </div>
            )}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <SectionHeading eyebrow="Provider dashboard" title="Availability" />
                  <p className="mt-2 text-sm text-slate-400">
                    Your device location is used while you are online.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    providerStatus?.is_online
                      ? "bg-[#00F5D4]/10 text-[#00F5D4]"
                      : "bg-white/[0.06] text-slate-400"
                  }`}
                >
                  {providerStatus?.is_online ? t.online : t.offline}
                </span>
              </div>
              <div className="mt-5">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Your services
                </p>
                <div className="space-y-2">
                  {homeCategories.map((category) => (
                    <label
                      className="flex items-center gap-3 rounded-xl border border-white/[0.07] px-3 py-3 text-sm"
                      key={category.id}
                    >
                      <input
                        checked={selectedCategoryIds.includes(category.id)}
                        className="h-4 w-4 accent-[#00F5D4]"
                        onChange={(event) =>
                          setSelectedCategoryIds((current) =>
                            event.target.checked
                              ? [...current, category.id]
                              : current.filter((id) => id !== category.id),
                          )
                        }
                        type="checkbox"
                      />
                      <span>{categoryName(category, language)}</span>
                      <span className="ms-auto text-xs text-slate-500">
                        {!category.is_active
                          ? "Not currently active"
                          : category.pricing_mode === "fixed_visit"
                            ? `${formatPkr(category.base_visit_fee_pkr)} visit`
                            : "Bidding"}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <button
                className="mt-4 w-full rounded-xl bg-[#00F5D4] px-4 py-3 text-sm font-bold text-[#04101C] disabled:opacity-50"
                disabled={
                  busy ||
                  providerStatus?.is_locked ||
                  !providerStatus?.is_verified
                }
                onClick={() =>
                  void updateProviderStatus(!providerStatus?.is_online)
                }
                type="button"
              >
                {providerStatus?.is_online ? t.goOffline : t.goOnline}
              </button>
              {providerStatus && !providerStatus.is_verified && (
                <p className="mt-3 text-xs text-amber-200">
                  KYC approval is required before accepting jobs.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <SectionHeading
                    eyebrow={t.jobs}
                    title={t.incomingRequests}
                  />
                  <span className="rounded-full bg-[#00F5D4] px-2.5 py-0.5 text-xs font-extrabold text-[#04101C]">
                    {availableJobs.length}
                  </span>
                </div>
                <button
                  className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300"
                  disabled={loadingJobs || !providerStatus?.is_online}
                  onClick={() => void loadAvailableJobs()}
                  type="button"
                >
                  {loadingJobs ? "..." : t.refresh}
                </button>
              </div>
              {!providerStatus?.is_online ? (
                <p className="mt-3 text-xs text-slate-400">
                  Go online above to receive incoming customer requests in your area or city ({fallbackCity}).
                </p>
              ) : availableJobs.length === 0 ? (
                <p className="mt-3 text-sm text-slate-400">
                  No open customer requests right now. Matching jobs in {fallbackCity} or within 10 km will appear here automatically.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {availableJobs.map((job) => (
                    <ProviderJobCard
                      busy={busy}
                      fallbackCity={fallbackCity}
                      isVerified={Boolean(providerStatus?.is_verified)}
                      job={job}
                      key={job.id}
                      language={language}
                      onAccept={() => void acceptVisit(job)}
                      t={t}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-5">
              <SectionHeading eyebrow={t.wallet} title="Commission balance" />
              <div className="mt-4 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Owed commission</p>
                  <p className="mt-1 text-2xl font-bold text-[#00F5D4]">
                    {formatPkr(wallet?.wallet_balance_pkr ?? 0)}
                  </p>
                </div>
                <p className="text-right text-xs text-slate-400">
                  PKR block limit
                  <span className="mt-1 block font-semibold text-slate-200">
                    {wallet?.commission_block_limit_pkr === null ||
                    wallet?.commission_block_limit_pkr === undefined
                      ? "Disabled"
                      : formatPkr(wallet.commission_block_limit_pkr)}
                  </span>
                </p>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                Picked customers: {wallet?.picked_customers_count ?? 0}
                {wallet?.commission_block_limit_picked_count
                  ? ` / ${wallet.commission_block_limit_picked_count}`
                  : " · no count limit"}
              </p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#00F5D4]"
                  style={{
                    width: `${
                      wallet?.commission_block_limit_pkr
                        ? Math.min(
                            100,
                            ((wallet.wallet_balance_pkr ?? 0) /
                              wallet.commission_block_limit_pkr) *
                              100,
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              {(wallet?.is_locked || providerStatus?.is_locked) && (
                <p className="mt-3 text-sm font-semibold text-rose-200">
                  Account suspended · Admin must record full payment and unblock you.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-5">
              <SectionHeading eyebrow={t.kyc} title="Provider verification" />
              <p className="mt-2 text-sm text-slate-400">
                Verification status:{" "}
                <span
                  className={
                    kycStatus?.is_verified ? "text-[#00F5D4]" : "text-amber-200"
                  }
                >
                  {kycStatus?.is_verified
                    ? "Approved"
                    : kycStatus?.records[0]?.status === "pending"
                      ? "Pending admin approval"
                      : kycStatus?.records[0]?.status === "rejected"
                        ? "KYC rejected"
                        : "Not submitted"}
                </span>
              </p>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Provider applications stay offline until an admin approves the
                submitted CNIC number.
              </p>
            </div>
          </section>
        )}

        {role === "provider" && tab === "jobs" && (
          <section className="space-y-4">
            <div className="flex items-end justify-between">
              <SectionHeading eyebrow="Nearby jobs" title={t.jobs} />
              <button
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300"
                disabled={loadingJobs}
                onClick={() => void loadAvailableJobs()}
                type="button"
              >
                {loadingJobs ? "..." : t.refresh}
              </button>
            </div>
            {!providerStatus?.is_online && (
              <Notice kind="warning">Go online from your dashboard to see matching jobs.</Notice>
            )}
            {availableJobs.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-7 text-center">
                <p className="font-semibold">No matching open jobs</p>
                <p className="mt-2 text-sm text-slate-500">
                  New jobs within 10 km or in {fallbackCity} will appear here.
                </p>
              </div>
            ) : (
              availableJobs.map((job) => (
                <ProviderJobCard
                  busy={busy}
                  fallbackCity={fallbackCity}
                  isVerified={Boolean(providerStatus?.is_verified)}
                  job={job}
                  key={job.id}
                  language={language}
                  onAccept={() => void acceptVisit(job)}
                  t={t}
                />
              ))
            )}
          </section>
        )}

        {role === "provider" && tab === "active" && (
          <ActiveBookingView
            activeBooking={activeBooking}
            bookings={bookings}
            busy={busy}
            language={language}
            messages={messages}
            messageDraft={messageDraft}
            onChoose={(id) => setSelectedBookingId(id)}
            onDraftChange={setMessageDraft}
            onRefresh={refreshBookings}
            onSendMessage={sendMessage}
            onSubmitQuote={submitQuote}
            onQuoteNotesChange={setQuoteNotes}
            onQuotePriceChange={setQuotePrice}
            onUpdateStatus={updateBookingStatus}
            quoteNotes={quoteNotes}
            quotePrice={quotePrice}
            role="provider"
            t={t}
            userId={user.id}
          />
        )}

        {tab === "profile" && (
          <section className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-5">
            <SectionHeading eyebrow="Account" title={user.full_name} />
            <p className="mt-2 text-sm text-slate-400">
              {user.phone ?? user.email}
            </p>
            <p className="mt-1 text-xs capitalize text-slate-500">
              {user.role === "provider" ? t.partner : t.customer}
            </p>
            <div className="mt-5">
              <Field label="Language / زبان">
                <LanguageToggle language={language} onChange={setLanguage} />
              </Field>
            </div>
            <button
              className="mt-6 w-full rounded-xl border border-rose-300/20 px-4 py-3 text-sm font-semibold text-rose-200"
              onClick={() => void signOut()}
              type="button"
            >
              {t.logout}
            </button>
          </section>
        )}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.08] bg-[#081321]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-2 backdrop-blur-xl">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {navItems.map((item) => (
            <button
              aria-current={tab === item.id ? "page" : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold transition ${
                tab === item.id ? "text-[#00F5D4]" : "text-slate-500"
              }`}
              key={item.id}
              onClick={() => navigate(item.id)}
              type="button"
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon name={item.icon} />
                {role === "provider" &&
                  item.id === "jobs" &&
                  availableJobs.length > 0 && (
                    <span className="absolute -right-4 -top-1.5 min-w-[1.15rem] rounded-full bg-[#00F5D4] px-1 py-0.5 text-center text-[10px] font-extrabold leading-none text-[#04101C]">
                      {availableJobs.length}
                    </span>
                  )}
              </span>
              {item.label}
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}

function ActiveBookingView({
  activeBooking,
  bookings,
  busy,
  language,
  messages,
  messageDraft,
  onApproveQuote,
  onChoose,
  onDraftChange,
  onRefresh,
  onSendMessage,
  onSubmitQuote,
  onQuoteNotesChange,
  onQuotePriceChange,
  onUpdateStatus,
  quoteNotes,
  quotePrice,
  role,
  t,
  userId,
}: {
  activeBooking?: Booking;
  bookings: Booking[];
  busy: boolean;
  language: Language;
  messages: Message[];
  messageDraft: string;
  onApproveQuote?: () => void;
  onChoose: (id: string) => void;
  onDraftChange: (value: string) => void;
  onRefresh: () => void;
  onSendMessage: (event: React.FormEvent<HTMLFormElement>) => void;
  onSubmitQuote?: (event: React.FormEvent<HTMLFormElement>) => void;
  onQuoteNotesChange?: (value: string) => void;
  onQuotePriceChange?: (value: string) => void;
  onUpdateStatus?: (status: "arrived" | "in_progress" | "completed") => void;
  quoteNotes?: string;
  quotePrice?: string;
  role: Role;
  t: Record<string, string>;
  userId: string;
}) {
  const candidates = bookings.filter(isActive);
  const otherCandidates = candidates.filter(
    (booking) => booking.id !== activeBooking?.id,
  );
  const phone = activeBooking?.provider_phone;
  const waPhone = phone ? safePhone(phone) : "";

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between">
        <SectionHeading eyebrow="Booking status" title={t.active} />
        <button
          className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300"
          disabled={busy}
          onClick={onRefresh}
          type="button"
        >
          {t.refresh}
        </button>
      </div>
      {!activeBooking ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-8 text-center">
          <p className="font-semibold">{t.noBookings}</p>
          {role === "customer" && (
            <p className="mt-2 text-sm text-slate-500">
              Choose a service from Home to get started.
            </p>
          )}
        </div>
      ) : (
        <>
          <article className="rounded-2xl border border-[#00F5D4]/15 bg-[#0A1424] p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">{activeBooking.category_name}</p>
                <h2 className="mt-1 text-lg font-bold">{activeBooking.address_text}</h2>
              </div>
              <span className="rounded-full bg-[#00F5D4]/15 px-3 py-1 text-xs font-bold capitalize text-[#00F5D4]">
                {activeBooking.status === "accepted"
                  ? t.acceptedBadge
                  : statusLabel(activeBooking.status)}
              </span>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">
              {activeBooking.description}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#060D1A]/75 p-3 text-sm">
              <div>
                <p className="text-xs text-slate-500">
                  {activeBooking.pricing_mode === "bidding"
                    ? language === "ur"
                      ? "متوقع بجٹ"
                      : "Expected budget"
                    : language === "ur"
                      ? "وزٹ فیس"
                      : "Visit fee"}
                </p>
                <p className="mt-1 font-semibold">
                  {formatPkr(activeBooking.offered_price_pkr)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Final quote</p>
                <p className="mt-1 font-semibold text-[#00F5D4]">
                  {activeBooking.quoted_price_pkr === null
                    ? "Not quoted"
                    : formatPkr(activeBooking.quoted_price_pkr)}
                </p>
              </div>
            </div>
          </article>

          {role === "provider" &&
            typeof activeBooking.pickup_lat === "number" &&
            typeof activeBooking.pickup_lng === "number" && (
              <a
                className="block rounded-xl bg-[#00F5D4] px-4 py-3 text-center text-sm font-bold text-[#04101C]"
                href={`https://www.google.com/maps/dir/?api=1&destination=${activeBooking.pickup_lat},${activeBooking.pickup_lng}`}
                rel="noreferrer"
                target="_blank"
              >
                Navigate to Customer (Google Maps)
              </a>
            )}
          {role === "customer" &&
            ["accepted", "arrived", "in_progress"].includes(activeBooking.status) &&
            typeof activeBooking.provider_lat === "number" &&
            typeof activeBooking.provider_lng === "number" && (
              <a
                className="block rounded-xl border border-[#00F5D4]/35 bg-[#00F5D4]/[0.08] px-4 py-3 text-center text-sm font-bold text-[#00F5D4]"
                href={`https://www.google.com/maps/search/?api=1&query=${activeBooking.provider_lat},${activeBooking.provider_lng}`}
                rel="noreferrer"
                target="_blank"
              >
                {t.liveMapLink}
              </a>
            )}

          {role === "customer" && activeBooking.provider_id && (
            <article className="rounded-2xl border border-[#00F5D4]/25 bg-[#0A1424] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs text-slate-500">Your provider</p>
                    <span className="rounded-full bg-[#00F5D4]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#00F5D4]">
                      {activeBooking.status === "accepted"
                        ? t.acceptedBadge
                        : statusLabel(activeBooking.status)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-white">
                    {activeBooking.provider_name || "Alyani Provider"}
                  </h3>
                  {phone && (
                    <p className="mt-1 text-sm font-semibold text-[#00F5D4]" dir="ltr">
                      {phone}
                    </p>
                  )}
                  <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-[#00F5D4]/20 bg-[#00F5D4]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#00F5D4]">
                    {activeBooking.provider_is_verified
                      ? "CNIC Verified"
                      : "Verification pending"}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {phone && (
                    <a
                      className="rounded-lg bg-[#00F5D4] px-3.5 py-2.5 text-center text-xs font-bold text-[#04101C]"
                      href={`tel:${phone}`}
                    >
                      {t.directCall}
                    </a>
                  )}
                  {waPhone && (
                    <a
                      className="rounded-lg border border-[#00F5D4]/25 px-3.5 py-2 text-center text-xs font-semibold text-[#00F5D4]"
                      href={`https://wa.me/${waPhone}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </article>
          )}

          {role === "customer" &&
            activeBooking.quoted_price_pkr !== null &&
            !activeBooking.quote_approved && (
              <div className="rounded-2xl border border-amber-200/20 bg-amber-200/[0.06] p-4">
                <p className="text-sm font-semibold text-amber-100">
                  Provider quote: {formatPkr(activeBooking.quoted_price_pkr)}
                </p>
                {activeBooking.work_notes && (
                  <p className="mt-2 text-sm text-slate-300">
                    {activeBooking.work_notes}
                  </p>
                )}
                <button
                  className="mt-4 w-full rounded-xl bg-[#00F5D4] px-4 py-3 text-sm font-bold text-[#04101C] disabled:opacity-50"
                  disabled={busy}
                  onClick={onApproveQuote}
                  type="button"
                >
                  Approve provider quote
                </button>
              </div>
            )}

          {role === "provider" &&
            ["accepted", "arrived"].includes(activeBooking.status) && (
            <form
              className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0A1424] p-4"
              onSubmit={onSubmitQuote}
            >
              <h3 className="font-semibold">Your service quote</h3>
              <Field label="Your price (PKR)">
                <input
                  className={inputClass}
                  min="1"
                  onChange={(event) => onQuotePriceChange?.(event.target.value)}
                  required
                  step="1"
                  type="number"
                  value={quotePrice ?? ""}
                />
              </Field>
              <Field label="Work notes">
                <textarea
                  className={`${inputClass} min-h-20`}
                  onChange={(event) => onQuoteNotesChange?.(event.target.value)}
                  value={quoteNotes ?? ""}
                />
              </Field>
              <PrimaryButton disabled={busy} type="submit">
                Send quote
              </PrimaryButton>
            </form>
          )}

          {role === "provider" && activeBooking.status === "accepted" && (
            <ActionButton
              disabled={busy}
              onClick={() => onUpdateStatus?.("arrived")}
            >
              Mark arrived
            </ActionButton>
          )}
          {role === "provider" &&
            activeBooking.status === "arrived" &&
            (activeBooking.pricing_mode !== "fixed_visit" ||
              activeBooking.quote_approved) && (
              <ActionButton
                disabled={busy}
                onClick={() => onUpdateStatus?.("in_progress")}
              >
                Start work
              </ActionButton>
            )}
          {role === "provider" &&
            activeBooking.status === "arrived" &&
            activeBooking.pricing_mode === "fixed_visit" &&
            !activeBooking.quote_approved && (
              <Notice kind="warning">
                Wait for the customer to approve your quote before starting work.
              </Notice>
            )}
          {role === "provider" && activeBooking.status === "in_progress" && (
            <ActionButton
              disabled={busy}
              onClick={() => onUpdateStatus?.("completed")}
            >
              Mark completed
            </ActionButton>
          )}

          <article className="rounded-2xl border border-white/[0.08] bg-[#0A1424] p-4">
            <h3 className="font-semibold">{t.chat}</h3>
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl bg-[#060D1A] p-3">
              {messages.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Messages with your booking provider appear here.
                </p>
              ) : (
                messages.map((message) => (
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                      message.sender_id === userId
                        ? "ms-auto bg-[#00F5D4]/10 text-[#dcfffa]"
                        : "bg-white/[0.06] text-slate-200"
                    }`}
                    key={message.id}
                  >
                    <p>{message.content}</p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {new Date(message.created_at).toLocaleTimeString(
                        language === "ur" ? "ur-PK" : "en-PK",
                        { hour: "2-digit", minute: "2-digit" },
                      )}
                    </p>
                  </div>
                ))
              )}
            </div>
            <form className="mt-3 flex gap-2" onSubmit={onSendMessage}>
              <input
                className={`${inputClass} min-w-0`}
                onChange={(event) => onDraftChange(event.target.value)}
                placeholder={t.message}
                value={messageDraft}
              />
              <button
                className="rounded-xl bg-[#00F5D4] px-4 text-sm font-bold text-[#04101C] disabled:opacity-50"
                disabled={busy || !messageDraft.trim()}
                type="submit"
              >
                {t.send}
              </button>
            </form>
          </article>
        </>
      )}

      {otherCandidates.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Other active bookings
          </h3>
          {otherCandidates.map((booking) => (
            <button
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#0A1424] p-3 text-left"
              key={booking.id}
              onClick={() => onChoose(booking.id)}
              type="button"
            >
              <span>
                <span className="block text-sm font-semibold">
                  {booking.category_name}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {booking.address_text}
                </span>
              </span>
              <span className="text-xs capitalize text-[#00F5D4]">
                {statusLabel(booking.status)}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

const inputClass =
  "min-h-11 w-full rounded-xl border border-white/10 bg-[#060D1A] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-[#00F5D4]/50 focus:ring-2 focus:ring-[#00F5D4]/10";

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl border border-[#00F5D4]/25 bg-[#00F5D4]/10 font-black text-[#00F5D4]">
        A
      </span>
      <span className={compact ? "text-xs font-bold tracking-[0.12em]" : "text-sm font-bold tracking-[0.16em]"}>
        ALYANI <span className="text-[#00F5D4]">SERVICES</span>
      </span>
    </div>
  );
}

function LanguageToggle({
  language,
  onChange,
}: {
  language: Language;
  onChange: React.Dispatch<React.SetStateAction<Language>>;
}) {
  return (
    <button
      aria-label="Toggle English and Urdu"
      aria-pressed={language === "ur"}
      className="relative z-10 cursor-pointer touch-manipulation pointer-events-auto rounded-full border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300"
      onClick={() => onChange((current) => (current === "en" ? "ur" : "en"))}
      type="button"
    >
      {language === "en" ? "اردو" : "English"}
    </button>
  );
}

function Field({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-xs font-semibold text-slate-400">
        {label}
      </span>
      {children}
    </label>
  );
}

function SectionHeading({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#00F5D4]">
        {eyebrow}
      </p>
      <h2 className="mt-1 text-lg font-bold">{title}</h2>
    </div>
  );
}

function PrimaryButton({
  children,
  disabled,
  onClick,
  type = "button",
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      className="w-full rounded-xl bg-[#00F5D4] px-4 py-3 text-sm font-bold text-[#04101C] transition hover:bg-[#54ffe7] disabled:cursor-not-allowed disabled:opacity-50"
      disabled={disabled}
      onClick={onClick}
      type={type}
    >
      {children}
    </button>
  );
}

function ActionButton({
  children,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="w-full rounded-xl border border-[#00F5D4]/25 bg-[#00F5D4]/[0.06] px-4 py-3 text-sm font-bold text-[#00F5D4] disabled:opacity-50"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function ProviderJobCard({
  busy,
  fallbackCity,
  isVerified,
  job,
  language,
  onAccept,
  t,
}: {
  busy: boolean;
  fallbackCity: string;
  isVerified: boolean;
  job: AvailableJob;
  language: Language;
  onAccept: () => void;
  t: Record<string, string>;
}) {
  const mapPreviewUrl =
    job.lat !== null && job.lng !== null
      ? `https://www.google.com/maps/search/?api=1&query=${job.lat},${job.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.address_text)}`;

  return (
    <article className="rounded-2xl border border-[#00F5D4]/20 bg-[#060D1A]/75 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-white">{job.category_name}</h3>
          <p className="mt-1 text-xs text-slate-400">{job.address_text}</p>
        </div>
        <span className="rounded-full bg-[#00F5D4]/15 px-2.5 py-1 text-xs font-bold text-[#00F5D4]">
          {formatPkr(job.offered_price_pkr)}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <span className="font-semibold text-[#00F5D4]">
          {job.distance_km !== null
            ? `${job.distance_km.toFixed(1)} km away`
            : `City match: ${fallbackCity}`}
        </span>
        <a
          className="text-slate-400 underline underline-offset-4 hover:text-white"
          href={mapPreviewUrl}
          rel="noreferrer"
          target="_blank"
        >
          Preview map
        </a>
      </div>
      <p className="mt-3 text-sm leading-5 text-slate-300">{job.description}</p>
      {job.pricing_mode === "fixed_visit" ? (
        <button
          className="mt-4 w-full rounded-xl bg-[#00F5D4] px-4 py-3 text-sm font-bold text-[#04101C] disabled:opacity-50"
          disabled={busy || !isVerified}
          onClick={onAccept}
          type="button"
        >
          {t.acceptAndOpenMap}
        </button>
      ) : (
        <p className="mt-4 rounded-lg border border-amber-200/15 bg-amber-200/[0.05] p-3 text-xs text-amber-100">
          Bidding jobs are not enabled in this mobile pilot flow.
        </p>
      )}
    </article>
  );
}

function Notice({
  children,
  kind,
}: {
  children: React.ReactNode;
  kind: "error" | "success" | "warning";
}) {
  const styles = {
    error: "border-rose-400/20 bg-rose-400/[0.08] text-rose-200",
    success: "border-[#00F5D4]/20 bg-[#00F5D4]/[0.06] text-[#b3fff5]",
    warning: "border-amber-200/20 bg-amber-200/[0.06] text-amber-100",
  };
  return (
    <p
      className={`mb-4 rounded-xl border px-3 py-3 text-sm leading-5 ${styles[kind]}`}
      role={kind === "error" ? "alert" : "status"}
    >
      {children}
    </p>
  );
}
