"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import { CategoryIconBadge, NavIcon } from "@/components/CategoryIcons";
import { CityPickerTrigger } from "@/components/CityPickerModal";
import {
  CustomerBookingReviewCard,
  KycCelebrationModal,
  ProviderRatingSummaryPill,
  ProviderReviewsAnalyticsCard,
  StarBreakdownChart,
  type BookingReviewRecord,
  type ProviderReviewsSummary,
  type RatingDistribution,
} from "@/components/RatingWidgets";
import { getCategoryFormKind } from "@/lib/pakistan-cities";
import { MAX_PHOTO_COUNT, resizePhotos } from "@/lib/photo-upload";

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
  target_provider_id?: string | null;
  delivery_mode?: string | null;
  city?: string | null;
  booking_details?: Record<string, string | number> | null;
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
  photo_urls?: string[];
  expires_at?: string | null;
  provider_average_rating?: number;
  provider_total_reviews?: number;
  my_review?: BookingReviewRecord | null;
  created_at: string;
  customer_name: string;
  customer_phone: string | null;
  provider_name: string | null;
  provider_phone: string | null;
  provider_is_verified: boolean | null;
};

type AvailableJob = {
  id: string;
  category_id?: number;
  category_slug?: string;
  category_name: string;
  pricing_mode: "fixed_visit" | "bidding";
  status: string;
  city?: string | null;
  delivery_mode?: string | null;
  is_direct_request?: boolean;
  booking_details?: Record<string, string | number> | null;
  address_text: string;
  description: string;
  offered_price_pkr: number;
  lat: number | null;
  lng: number | null;
  distance_km: number | null;
  photo_urls?: string[];
  created_at?: string;
};

type BookingBid = {
  id: string;
  booking_id: string;
  provider_id: string;
  provider_name: string;
  provider_is_verified: boolean;
  offered_price_pkr: number;
  eta_minutes: number;
  note: string | null;
  status: string;
  created_at: string;
};

type LocationStatus = "idle" | "requesting" | "granted" | "blocked";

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
  delivered_at: string | null;
  seen_at: string | null;
};

type NotificationType =
  | "NEW_REQUEST"
  | "BOOKING_ACCEPTED"
  | "COUNTER_OFFER"
  | "NEW_MESSAGE"
  | "KYC_APPROVED"
  | "KYC_REJECTED";

type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  message_id: string | null;
  booking_id: string | null;
  read_at: string | null;
  title_en: string;
  title_ur: string;
  body_en: string;
  body_ur: string;
  is_read: boolean;
  created_at: string;
};

type NearbyProvider = {
  user_id: string;
  full_name: string;
  is_verified: boolean;
  is_online: boolean;
  city: string | null;
  rating_avg: number;
  average_rating?: number;
  total_reviews?: number;
  rating_distribution?: RatingDistribution;
  total_jobs: number;
  completed_jobs_count: number;
  portfolio_photo_urls?: string[];
  distance_km: number | null;
};
type User = {
  id: string;
  phone: string | null;
  email: string | null;
  full_name: string;
  role: Role;
};
type AuthResponse = {
  access_token: string;
  refresh_token?: string;
  user: User;
  provider_onboarding_complete: boolean;
};
type AuthMode = "signin" | "signup" | "verify" | "forgot" | "reset";
type PushState =
  | "checking"
  | "enabled"
  | "default"
  | "denied"
  | "unsupported"
  | "unavailable";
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
    book: "Book",
    bookServiceHero: "Book a service",
    active: "Bookings",
    profile: "Profile",
    partnerHome: "Provider",
    jobs: "Available jobs",
    jobsNav: "Jobs",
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
    loadingNotifications: "Loading notifications...",
    offlineNotifications: "Offline — showing the last synced notifications.",
    unreadChats: "Unread chat messages",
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
    book: "بک کریں",
    bookServiceHero: "سروس بک کریں",
    active: "بکنگز",
    profile: "پروفائل",
    partnerHome: "پرووائیڈر",
    jobs: "دستیاب کام",
    jobsNav: "کام",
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
    loadingNotifications: "اطلاعات لوڈ ہو رہی ہیں...",
    offlineNotifications: "آف لائن — آخری محفوظ شدہ اطلاعات دکھائی جا رہی ہیں۔",
    unreadChats: "چیٹ کے بغیر پڑھے پیغامات",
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

const REFRESH_STORAGE_KEY = "alyani_refresh_token";
const SOUND_MUTE_KEY = "alyani_sound_muted";
const CITY_STORAGE_KEY = "alyani_selected_city";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function playNotificationChime() {
  if (typeof window === "undefined") return;
  try {
    if (window.localStorage.getItem(SOUND_MUTE_KEY) === "true") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174.66, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    window.setTimeout(() => void ctx.close().catch(() => undefined), 350);
  } catch {
    // Autoplay blocked or audio unavailable
  }
}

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

  let response: Response;
  try {
    response = await fetch(`${getApiUrl()}${path}`, {
      ...options,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new Error(
      "Cannot reach Alyani server. Please check your internet connection or try again in a moment.",
    );
  }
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

function syncAppBadge(unreadCount: number) {
  if (typeof navigator === "undefined") return;
  const badgeNavigator = navigator as Navigator & {
    setAppBadge?: (count?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    const result =
      unreadCount > 0
        ? badgeNavigator.setAppBadge?.(unreadCount)
        : badgeNavigator.clearAppBadge?.();
    void result?.catch(() => undefined);
  } catch {
    // The Badging API is optional and may be denied by the browser.
  }
}

async function markConversationSeen(token: string, bookingId: string) {
  const [receipt, result] = await Promise.all([
    apiRequest<{ updated: number; unread_count: number }>(
      `/bookings/${bookingId}/messages/seen`,
      token,
      { method: "POST" },
    ),
    apiRequest<{ unread_count: number }>(
      `/notifications/bookings/${bookingId}/read`,
      token,
      { method: "PATCH" },
    ),
  ]);
  window.dispatchEvent(
    new CustomEvent("alyani-notification-count", {
      detail: result.unread_count,
    }),
  );
  void navigator.serviceWorker?.ready
    .then((registration) =>
      registration.active?.postMessage({
        type: "notification:booking-read",
        booking_id: bookingId,
      }),
    )
    .catch((serviceWorkerError: unknown) =>
      console.error("Could not dismiss read booking notifications.", serviceWorkerError),
    );
    window.dispatchEvent(
      new CustomEvent("alyani-chat-count", {
        detail: receipt.unread_count,
      }),
    );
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

function cleanDescription(description: string) {
  const cleaned = description
    .replace(/\b(?:no\s+quantity|n\/a|none|nil|null)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
    .trim();
  return cleaned || "Service request";
}

function isActive(booking: Booking) {
  return ACTIVE_STATUSES.has(booking.status);
}

function categoryName(category: Category, language: Language) {
  return language === "ur" ? category.name_ur : category.name_en;
}

function isChatPanelVisible(bookingId: string) {
  if (typeof document === "undefined" || document.hidden) return false;
  const panel = Array.from(
    document.querySelectorAll<HTMLElement>("[data-chat-booking-id]"),
  ).find((element) => element.dataset.chatBookingId === bookingId);
  if (!panel) return false;
  const bounds = panel.getBoundingClientRect();
  return (
    bounds.width > 0 &&
    bounds.height > 0 &&
    bounds.top < window.innerHeight &&
    bounds.bottom > 0 &&
    bounds.left < window.innerWidth &&
    bounds.right > 0
  );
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

async function syncPushSubscription(token: string, publicKey: string) {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    throw new Error("Web Push is not supported in this browser.");
  }
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error("Browser returned an incomplete push subscription.");
  }
  await apiRequest("/notifications/push-subscribe", token, {
    method: "POST",
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    }),
  });
}

function MobileNotificationCenter({
  language,
  onKycApproved,
  onOpenNotification,
  token,
  text,
}: {
  language: Language;
  onKycApproved?: () => void;
  onOpenNotification: (notification: AppNotification) => Promise<void>;
  token: string;
  text: Record<string, string>;
}) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [banner, setBanner] = useState<AppNotification | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [muted, setMuted] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SOUND_MUTE_KEY) === "true";
  });
  const [error, setError] = useState("");
  const drawerContainerRef = useRef<HTMLDivElement | null>(null);
  const seenIds = useRef(new Set<string>());
  const hasLoaded = useRef(false);
  const processedClickId = useRef<string | null>(null);
  const unreadCountsRef = useRef({ notifications: 0, chats: 0 });
  const applyUnreadCounts = useCallback(
    (notificationCount: number, chatCount: number) => {
      unreadCountsRef.current = {
        notifications: notificationCount,
        chats: chatCount,
      };
      setUnreadCount(notificationCount);
      setUnreadChatCount(chatCount);
      syncAppBadge(notificationCount + chatCount);
    },
    [],
  );

  const markAsRead = useCallback(
    async (notificationId: string): Promise<boolean> => {
      try {
        const marked = await apiRequest<AppNotification>(
          `/notifications/${notificationId}/read`,
          token,
          { method: "PATCH" },
        );
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === notificationId
              ? {
                  ...notification,
                  is_read: true,
                  read_at: marked.read_at,
                }
              : notification,
          ),
        );
        setBanner((current) =>
          current?.id === notificationId ? null : current,
        );
        setError("");
        void navigator.serviceWorker?.ready
          .then((registration) =>
            registration.active?.postMessage({
              type: "notification:read",
              notification_id: notificationId,
            }),
          )
          .catch((serviceWorkerError: unknown) =>
            console.error(
              "Could not dismiss the read system notification.",
              serviceWorkerError,
            ),
          );
        try {
            const [notificationCount, chatCount] = await Promise.all([
              apiRequest<{ unread_count: number }>(
                "/notifications/unread-count",
                token,
              ),
              apiRequest<{ unread_count: number }>("/chat/unread-count", token),
            ]);
            applyUnreadCounts(
              notificationCount.unread_count,
              chatCount.unread_count,
            );
        } catch (countError) {
          setError(
            countError instanceof Error
              ? countError.message
              : text.notificationError,
          );
        }
        return true;
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : text.notificationError,
        );
        return false;
      }
    },
    [applyUnreadCounts, text.notificationError, token],
  );

  const openNotification = useCallback(
    async (notification: AppNotification) => {
      try {
        if (notification.booking_id) {
          await onOpenNotification(notification);
        }
        const readConfirmed = await markAsRead(notification.id);
        if (readConfirmed) setIsOpen(false);
      } catch (openError) {
        setError(
          openError instanceof Error
            ? openError.message
            : text.notificationError,
        );
      }
    },
    [markAsRead, onOpenNotification, text.notificationError],
  );

  useEffect(() => {
    let cancelled = false;
    let running = false;
    const poll = async () => {
      if (running || document.hidden) return;
      if (!navigator.onLine) {
        setLoading(false);
        return;
      }
      running = true;
      try {
        const [next, notificationCount, chatCount] = await Promise.all([
          apiRequest<AppNotification[]>("/notifications", token),
          apiRequest<{ unread_count: number }>(
            "/notifications/unread-count",
            token,
          ),
          apiRequest<{ unread_count: number }>("/chat/unread-count", token),
        ]);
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
        applyUnreadCounts(
          notificationCount.unread_count,
          chatCount.unread_count,
        );
        setError("");
        setLoading(false);

        const notificationId = new URLSearchParams(
          window.location.search,
        ).get("notification_id");
        if (
          notificationId &&
          processedClickId.current !== notificationId
        ) {
          const clickedNotification = next.find(
            (notification) => notification.id === notificationId,
          );
          if (clickedNotification) {
            processedClickId.current = notificationId;
            const url = new URL(window.location.href);
            url.searchParams.delete("notification_id");
            window.history.replaceState(
              {},
              "",
              `${url.pathname}${url.search}${url.hash}`,
            );
            await openNotification(clickedNotification);
          }
        }

        if (fresh.length > 0) {
          setBanner(fresh[0] ?? null);
          if (!muted) playNotificationChime();
          if (fresh.some((item) => item.type === "KYC_APPROVED")) {
            onKycApproved?.();
          }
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
                    badge: "/badge.svg",
                    tag: notificationTag(notification),
                    requireInteraction: true,
                    silent: muted,
                    data: {
                      id: notification.id,
                      notification_id: notification.id,
                      type: notification.type,
                      booking_id: notification.booking_id,
                      message_id: notification.message_id,
                    },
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
          setLoading(false);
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
    const timer = window.setInterval(() => void poll(), 5000);
    const onVisible = () => {
      if (!document.hidden) {
        setIsOnline(navigator.onLine);
        void poll();
      }
    };
    const onOnline = () => {
      setIsOnline(true);
      void poll();
    };
    const onOffline = () => setIsOnline(false);
    const onWorkerMessage = (event: MessageEvent<{
      type?: string;
      unread_count?: number;
      unread_chat_count?: number;
      total_unread_count?: number;
    }>) => {
      if (
        event.data?.type !== "notification:new" &&
        event.data?.type !== "notification:count"
      ) {
        return;
      }
      if (
        typeof event.data.unread_count === "number" &&
        typeof event.data.unread_chat_count === "number"
      ) {
        applyUnreadCounts(
          event.data.unread_count,
          event.data.unread_chat_count,
        );
      } else if (typeof event.data.total_unread_count === "number") {
        syncAppBadge(event.data.total_unread_count);
      } else if (typeof event.data.unread_count === "number") {
        applyUnreadCounts(
          event.data.unread_count,
          unreadCountsRef.current.chats,
        );
      }
      if (event.data.type === "notification:new") void poll();
    };
    const onNotificationCount = (event: Event) => {
      const count = (event as CustomEvent<number>).detail;
      if (typeof count !== "number") return;
      applyUnreadCounts(count, unreadCountsRef.current.chats);
    };
    const onChatCount = (event: Event) => {
      const count = (event as CustomEvent<number>).detail;
      if (typeof count === "number") {
        applyUnreadCounts(unreadCountsRef.current.notifications, count);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("alyani-notification-count", onNotificationCount);
    window.addEventListener("alyani-chat-count", onChatCount);
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("alyani-notification-count", onNotificationCount);
      window.removeEventListener("alyani-chat-count", onChatCount);
      navigator.serviceWorker?.removeEventListener("message", onWorkerMessage);
    };
  }, [
    applyUnreadCounts,
    language,
    muted,
    onKycApproved,
    openNotification,
    text.notificationError,
    token,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (
        drawerContainerRef.current &&
        !drawerContainerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!banner) return;
    const autoDismiss = window.setTimeout(() => setBanner(null), 6500);
    return () => window.clearTimeout(autoDismiss);
  }, [banner]);

  async function deleteNotification(notificationId: string) {
    try {
      await apiRequest(`/notifications/${notificationId}`, token, {
        method: "DELETE",
      });
      setNotifications((current) =>
        current.filter((item) => item.id !== notificationId),
      );
      setBanner((current) =>
        current?.id === notificationId ? null : current,
      );
      const [notificationCount, chatCount] = await Promise.all([
        apiRequest<{ unread_count: number }>("/notifications/unread-count", token),
        apiRequest<{ unread_count: number }>("/chat/unread-count", token),
      ]);
      applyUnreadCounts(notificationCount.unread_count, chatCount.unread_count);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : text.notificationError,
      );
    }
  }

  async function clearAllNotifications() {
    try {
      await apiRequest("/notifications", token, { method: "DELETE" });
      setNotifications([]);
      setBanner(null);
      const chatCount = await apiRequest<{ unread_count: number }>(
        "/chat/unread-count",
        token,
      );
      applyUnreadCounts(0, chatCount.unread_count);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : text.notificationError,
      );
    }
  }

  function toggleMute() {
    setMuted((current) => {
      const next = !current;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(SOUND_MUTE_KEY, String(next));
      }
      return next;
    });
  }

  return (
    <>
      <div className="relative" ref={drawerContainerRef}>
        <button
          aria-expanded={isOpen}
          aria-label={`${text.notifications}: ${unreadCount}`}
          className="relative grid h-10 w-10 place-items-center rounded-full border border-white/10 text-lg text-slate-200 hover:border-[#818CF8]/40 hover:text-[#818CF8]"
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
          <section className="absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#080C21] shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
              <h2 className="text-sm font-semibold">{text.notifications}</h2>
              <div className="flex items-center gap-1.5">
                {notifications.length > 0 && (
                  <button
                    className="rounded-lg border border-rose-400/25 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/15"
                    onClick={() => void clearAllNotifications()}
                    type="button"
                  >
                    Clear All
                  </button>
                )}
                <button
                  className="rounded-lg border border-white/10 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-[#818CF8]/40 hover:text-[#818CF8]"
                  onClick={toggleMute}
                  type="button"
                >
                  {muted ? "Sound Off" : "Sound On"}
                </button>
              </div>
            </div>
            {error && (
              <p className="px-4 py-3 text-xs text-rose-200" role="alert">
                {error}
              </p>
            )}
            {!isOnline && (
              <p className="px-4 py-2 text-xs text-amber-200" role="status">
                {text.offlineNotifications}
              </p>
            )}
            {unreadChatCount > 0 && (
              <p className="px-4 py-2 text-xs text-[#818CF8]">
                {text.unreadChats}: {unreadChatCount}
              </p>
            )}
            {loading ? (
              <p className="px-4 py-5 text-sm text-slate-400" role="status">
                {text.loadingNotifications}
              </p>
            ) : notifications.length === 0 ? (
              <p className="px-4 py-5 text-sm text-slate-400">
                {text.noNotifications}
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-white/[0.07] overflow-y-auto">
                {notifications.map((notification) => (
                  <li
                    className={`px-4 py-3 ${
                      notification.is_read ? "opacity-65" : "bg-[#4F46E5]/[0.05]"
                    }`}
                    key={notification.id}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        onClick={() => void openNotification(notification)}
                        type="button"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#6366F1]/10 text-sm font-bold text-[#818CF8]">
                          {notificationIcon(notification.type)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white">
                            {language === "ur"
                              ? notification.title_ur
                              : notification.title_en}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-slate-400">
                            {language === "ur"
                              ? notification.body_ur
                              : notification.body_en}
                          </p>
                          <span className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                            <span>
                              {new Date(notification.created_at).toLocaleString(
                                language === "ur" ? "ur-PK" : "en-PK",
                                { dateStyle: "short", timeStyle: "short" },
                              )}
                              {notification.is_read ? " · Seen (auto-clears 30m)" : ""}
                            </span>
                            {notification.booking_id && (
                              <span className="truncate">
                                {notification.type === "NEW_MESSAGE"
                                  ? "Chat"
                                  : "Booking"}{" "}
                                · {notification.booking_id.slice(0, 8)}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                      <button
                        aria-label="Delete notification"
                        className="shrink-0 rounded-lg p-1.5 text-xs text-slate-400 hover:bg-rose-500/15 hover:text-rose-200"
                        onClick={() => void deleteNotification(notification.id)}
                        title="Delete notification"
                        type="button"
                      >
                        🗑
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-white/[0.06] bg-[#060918]/70 px-4 py-2 text-[10px] text-slate-500">
              Unseen alerts clear after 24h · Seen alerts clear 30m after reading
            </p>
          </section>
        )}
      </div>
      {banner && (
        <div
          className="fixed inset-x-4 top-[4.5rem] z-[60] mx-auto max-w-lg animate-pulse rounded-2xl border border-[#6366F1]/45 bg-[#080C21] p-4 shadow-2xl shadow-[#6366F1]/10"
          role="status"
        >
          <div className="flex items-start justify-between gap-3">
            <button
              className="flex flex-1 items-start gap-3 text-left"
              onClick={() => void openNotification(banner)}
              type="button"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#6366F1]/15 text-[#818CF8]">
                {notificationIcon(banner.type)}
              </span>
              <div>
                <p className="text-sm font-bold text-white">
                  {language === "ur" ? banner.title_ur : banner.title_en}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-300">
                  {language === "ur" ? banner.body_ur : banner.body_en}
                </p>
              </div>
            </button>
            <button
              aria-label={text.dismiss}
              className="shrink-0 text-xs font-semibold text-[#818CF8]"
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

function notificationTag(notification: AppNotification) {
  return notification.type === "NEW_MESSAGE"
    ? `msg-${notification.message_id || notification.id}`
    : `notification-${notification.id}`;
}

function notificationIcon(type: NotificationType) {
  switch (type) {
    case "NEW_REQUEST":
      return "↗";
    case "BOOKING_ACCEPTED":
      return "✓";
    case "COUNTER_OFFER":
      return "↔";
    case "NEW_MESSAGE":
      return "✉";
    case "KYC_APPROVED":
      return "✓";
    case "KYC_REJECTED":
      return "!";
  }
}

export default function Home() {
  const [language, setLanguage] = useState<Language>("en");
  const [role, setRole] = useState<Role>("customer");
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authInitializing, setAuthInitializing] = useState(true);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [authFullName, setAuthFullName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [authResetToken, setAuthResetToken] = useState("");
  const [authOtp, setAuthOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [devAuthBypassAvailable, setDevAuthBypassAvailable] = useState(false);
  const [webPushPublicKey, setWebPushPublicKey] = useState<string | null>(null);
  const [pushState, setPushState] = useState<PushState>("checking");
  const [providerOnboardingRequired, setProviderOnboardingRequired] =
    useState(false);
  const [onboardingFullName, setOnboardingFullName] = useState("");
  const [onboardingPhone, setOnboardingPhone] = useState("");
  const [onboardingCity, setOnboardingCity] = useState("");
  const [onboardingCategoryIds, setOnboardingCategoryIds] = useState<number[]>(
    [],
  );
  const [onboardingCnicNumber, setOnboardingCnicNumber] = useState("");
  const [onboardingPortfolioPhotos, setOnboardingPortfolioPhotos] = useState<
    string[]
  >([]);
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
  const [bookingPhotos, setBookingPhotos] = useState<string[]>([]);
  // Dynamic category form state
  const [materialQuantity, setMaterialQuantity] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [workDetails, setWorkDetails] = useState("");
  const [urgency, setUrgency] = useState<"normal" | "urgent">("normal");
  const [optionalNotes, setOptionalNotes] = useState("");
  const [eventDetails, setEventDetails] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [guestCount, setGuestCount] = useState("");
  const [tutorSubject, setTutorSubject] = useState("");
  const [tutorGrade, setTutorGrade] = useState("");
  const [teachingMode, setTeachingMode] = useState<"home_visit" | "online">("home_visit");
  const [moveInDate, setMoveInDate] = useState("");
  const [durationOrCheckout, setDurationOrCheckout] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [guestsCount, setGuestsCount] = useState("1");
  const [generalDetails, setGeneralDetails] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [categoryProviders, setCategoryProviders] = useState<NearbyProvider[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [expandedProviderReviews, setExpandedProviderReviews] = useState<
    Record<string, ProviderReviewsSummary | "loading" | undefined>
  >({});
  const [kycCelebrationOpen, setKycCelebrationOpen] = useState(false);
  const previousProviderVerifiedRef = useRef<boolean | null>(null);

  const [quotePrice, setQuotePrice] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [bookingBids, setBookingBids] = useState<BookingBid[]>([]);
  const [chatJobId, setChatJobId] = useState<string | null>(null);
  const [chatJobMessages, setChatJobMessages] = useState<Message[]>([]);
  const [chatJobDraft, setChatJobDraft] = useState("");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [deviceLocation, setDeviceLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locationStatus, setLocationStatus] = useState<LocationStatus>("idle");
  const [fallbackCity, setFallbackCity] = useState<string>(() => {
    if (typeof window === "undefined") return "Lahore";
    return window.localStorage.getItem(CITY_STORAGE_KEY)?.trim() || "Lahore";
  });
  const [manualCitySelected, setManualCitySelected] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const t = text[language];
  const jazzCashAccount =
    process.env.NEXT_PUBLIC_JAZZCASH_ACCOUNT?.trim() || null;
  const easyPaisaAccount =
    process.env.NEXT_PUBLIC_EASYPAISA_ACCOUNT?.trim() || null;
  const commissionSupportPhone = safePhone(
    process.env.NEXT_PUBLIC_COMMISSION_WHATSAPP,
  );
  const homeCategories = categories;
  const bookableCategories = categories;
  const selectedBookingCategory =
    bookableCategories.find(
      (category) => String(category.id) === selectedCategoryId,
    ) ?? bookableCategories[0];
  const selectedFormKind = getCategoryFormKind(
    selectedBookingCategory?.slug ?? "",
  );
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
    void apiRequest<{
      dev_auth_bypass: boolean;
      web_push_public_key?: string | null;
    }>("/auth/options")
      .then((options) => {
        if (!cancelled) {
          setDevAuthBypassAvailable(options.dev_auth_bypass);
          setWebPushPublicKey(options.web_push_public_key ?? null);
        }
      })
      .catch((optionsError: unknown) => {
        console.error("Could not load authentication options.", optionsError);
      });

    // Restore persistent session on startup (cookie + fallback refresh token)
    const savedRefresh =
      typeof window !== "undefined"
        ? window.localStorage.getItem(REFRESH_STORAGE_KEY)
        : null;
    void apiRequest<AuthResponse>("/auth/refresh", undefined, {
      method: "POST",
      body: JSON.stringify(
        savedRefresh ? { refresh_token: savedRefresh } : {},
      ),
    })
      .then((response) => {
        if (!cancelled) {
          acceptAuth(response);
        }
      })
      .catch(() => {
        if (!cancelled && typeof window !== "undefined") {
          window.localStorage.removeItem(REFRESH_STORAGE_KEY);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthInitializing(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", installListener);
    };
  }, []);

  const autoPromptedPushToken = useRef<string | null>(null);
  const permissionPromptedDuringAuth = useRef(false);
  async function requestNotificationPermissionForAuth() {
    permissionPromptedDuringAuth.current = true;
    await requestNotificationPermission();
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const syncGrantedSubscription = async () => {
      if (cancelled || !token) return;
      if (!webPushPublicKey) {
        setPushState("unavailable");
        return;
      }
      if (!("PushManager" in window)) {
        setPushState("unsupported");
        return;
      }
      try {
        await syncPushSubscription(token, webPushPublicKey);
        if (!cancelled) setPushState("enabled");
      } catch (pushError: unknown) {
        if (!cancelled) {
          setPushState("default");
          console.error("Could not sync the Web Push subscription.", pushError);
        }
      }
    };
    const syncPushState = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (!token) {
        setPushState("checking");
        return;
      }
      if (!("Notification" in window) || !("serviceWorker" in navigator)) {
        setPushState("unsupported");
        return;
      }
      if (window.Notification.permission === "denied") {
        setPushState("denied");
        return;
      }
      if (window.Notification.permission === "granted") {
        await syncGrantedSubscription();
        return;
      }
      setPushState("default");
      if (autoPromptedPushToken.current === token) return;
      autoPromptedPushToken.current = token;
      try {
        const permission = await window.Notification.requestPermission();
        if (cancelled) return;
        if (permission === "granted") {
          await syncGrantedSubscription();
        } else {
          setPushState(permission === "denied" ? "denied" : "default");
        }
      } catch (pushError: unknown) {
        if (!cancelled) {
          setPushState("default");
          console.error("Could not request notification permission.", pushError);
        }
      }
    };
    void syncPushState();
    return () => {
      cancelled = true;
    };
  }, [webPushPublicKey, token]);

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
    let cancelled = false;
    const syncInitialLocation = async () => {
      await Promise.resolve();
      if (cancelled) return;
      await requestLocation({ syncProvider: user.role === "provider" });
    };
    void syncInitialLocation();
    return () => {
      cancelled = true;
    };
    // Trigger automatic geolocation whenever dashboard opens for customer or provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.id, user?.role, providerOnboardingRequired]);

  useEffect(() => {
    if (
      role !== "customer" ||
      !token ||
      !categories.some((category) => category.is_active)
    ) {
      return;
    }
    if (!deviceLocation && locationStatus !== "blocked" && !manualCitySelected) {
      return;
    }
    let cancelled = false;
    const services = categories.filter((category) => category.is_active);
    const loadCounts = async () => {
      try {
        const locationQuery =
          deviceLocation && !manualCitySelected
            ? `lat=${deviceLocation.lat}&lng=${deviceLocation.lng}&radius_km=10&city=${encodeURIComponent(fallbackCity)}`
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
  }, [role, token, categories, deviceLocation, locationStatus, fallbackCity, manualCitySelected]);

  const selectedBookingCategoryId = selectedBookingCategory?.id;
  useEffect(() => {
    let cancelled = false;
    const loadCategoryProviders = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (role !== "customer" || !selectedBookingCategoryId) {
        setCategoryProviders([]);
        return;
      }
      setLoadingProviders(true);
      try {
        const locationQuery =
          deviceLocation && !manualCitySelected
            ? `lat=${deviceLocation.lat}&lng=${deviceLocation.lng}&radius_km=10&city=${encodeURIComponent(fallbackCity)}`
            : `city=${encodeURIComponent(fallbackCity)}`;
        const providers = await apiRequest<NearbyProvider[]>(
          `/providers/nearby?${locationQuery}&category_id=${selectedBookingCategoryId}`,
        );
        if (!cancelled) setCategoryProviders(providers);
      } catch (requestError) {
        if (!cancelled) {
          console.error("Could not load category providers.", requestError);
          setCategoryProviders([]);
        }
      } finally {
        if (!cancelled) setLoadingProviders(false);
      }
    };
    void loadCategoryProviders();
    return () => {
      cancelled = true;
    };
  }, [role, selectedBookingCategoryId, deviceLocation, fallbackCity, manualCitySelected, tab]);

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
          previousProviderVerifiedRef.current = statusResult.is_verified;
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
    let inFlight = false;
    const refreshLiveData = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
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
          if (
            previousProviderVerifiedRef.current === false &&
            nextStatus.is_verified &&
            typeof window !== "undefined" &&
            window.localStorage.getItem(`alyani_kyc_celebrated:${user.id}`) !== "1"
          ) {
            window.localStorage.setItem(`alyani_kyc_celebrated:${user.id}`, "1");
            setKycCelebrationOpen(true);
            playNotificationChime();
            void apiRequest<KycStatus>("/kyc/status", token)
              .then((res) => {
                if (!cancelled) setKycStatus(res);
              })
              .catch(() => undefined);
          }
          previousProviderVerifiedRef.current = nextStatus.is_verified;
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
          console.error("Could not refresh live booking data.", requestError);
        }
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => void refreshLiveData(), 5000);
    const onVisibility = () => {
      if (!document.hidden) void refreshLiveData();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [token, user, providerOnboardingRequired]);

  const activeBookingId = activeBooking?.id;
  const activeBookingPricingMode = activeBooking?.pricing_mode;
  const activeBookingStatus = activeBooking?.status;
  useEffect(() => {
    if (!token || !activeBookingId || tab !== "active") return;
    let cancelled = false;
    let inFlight = false;
    const loadMessagesAndBids = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const result = await apiRequest<Message[]>(
          `/bookings/${activeBookingId}/messages`,
          token,
        );
        if (!cancelled) setMessages(result);
        if (!cancelled && isChatPanelVisible(activeBookingId)) {
          await markConversationSeen(token, activeBookingId);
        }
        if (
          role === "customer" &&
          activeBookingPricingMode === "bidding" &&
          activeBookingStatus === "bidding"
        ) {
          const bids = await apiRequest<BookingBid[]>(
            `/bookings/${activeBookingId}/bids`,
            token,
          );
          if (!cancelled) setBookingBids(bids);
        } else if (!cancelled) {
          setBookingBids([]);
        }
      } catch (requestError) {
        if (!cancelled) {
          console.error("Could not load booking messages or bids.", requestError);
        }
      } finally {
        inFlight = false;
      }
    };
    void loadMessagesAndBids();
    const timer = window.setInterval(() => void loadMessagesAndBids(), 2500);
    const onVisible = () => {
      if (!document.hidden) void loadMessagesAndBids();
    };
    const onViewportChange = () => {
      if (
        !document.hidden &&
        isChatPanelVisible(activeBookingId)
      ) {
        void loadMessagesAndBids();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("scroll", onViewportChange, { passive: true });
    window.addEventListener("resize", onViewportChange);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("scroll", onViewportChange);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [
    token,
    activeBookingId,
    activeBookingPricingMode,
    activeBookingStatus,
    role,
    tab,
  ]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const loadJobChat = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (
        !token ||
        !chatJobId ||
        (tab !== "jobs" && tab !== "dashboard")
      ) {
        setChatJobMessages([]);
        return;
      }
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const result = await apiRequest<Message[]>(
          `/bookings/${chatJobId}/messages`,
          token,
        );
        if (!cancelled) setChatJobMessages(result);
        if (!cancelled && isChatPanelVisible(chatJobId)) {
          await markConversationSeen(token, chatJobId);
        }
      } catch (chatError) {
        if (!cancelled) {
          console.error("Could not load pending job chat.", chatError);
        }
      } finally {
        inFlight = false;
      }
    };
    void loadJobChat();
    if (
      !token ||
      !chatJobId ||
      (tab !== "jobs" && tab !== "dashboard")
    ) {
      return () => {
        cancelled = true;
      };
    }
    const timer = window.setInterval(() => void loadJobChat(), 2500);
    const onVisible = () => {
      if (!document.hidden) void loadJobChat();
    };
    const onViewportChange = () => {
      if (chatJobId && isChatPanelVisible(chatJobId)) void loadJobChat();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("scroll", onViewportChange, { passive: true });
    window.addEventListener("resize", onViewportChange);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("scroll", onViewportChange);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [token, chatJobId, tab]);

  const openNotificationDestination = useCallback(
    async (notification: AppNotification) => {
      if (!token || !notification.booking_id) return;
      const bookingId = notification.booking_id;
      const currentBookings = await apiRequest<Booking[]>(
        "/bookings/mine",
        token,
      );
      setBookings(currentBookings);
      const isAssignedBooking = currentBookings.some(
        (booking) => booking.id === bookingId,
      );
      const isPendingProviderJob =
        role === "provider" && !isAssignedBooking;
      if (isPendingProviderJob) {
        const jobs = await apiRequest<AvailableJob[]>(
          "/bookings/available",
          token,
        );
        setAvailableJobs(jobs);
        if (!jobs.some((job) => job.id === bookingId)) {
          throw new Error("This booking is no longer available to your account.");
        }
        setTab("jobs");
        setChatJobId(notification.type === "NEW_MESSAGE" ? bookingId : null);
      } else {
        if (!isAssignedBooking) {
          throw new Error("This booking is no longer available to your account.");
        }
        setSelectedBookingId(bookingId);
        setChatJobId(null);
        setTab("active");
      }

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });
      await apiRequest<Message[]>(`/bookings/${bookingId}/messages`, token);
      if (
        notification.type === "NEW_MESSAGE" &&
        isChatPanelVisible(bookingId)
      ) {
        await markConversationSeen(token, bookingId);
      }
    },
    [role, token],
  );

  function acceptAuth(response: AuthResponse) {
    if (permissionPromptedDuringAuth.current) {
      autoPromptedPushToken.current = response.access_token;
      permissionPromptedDuringAuth.current = false;
    }
    if (typeof window !== "undefined" && response.refresh_token) {
      window.localStorage.setItem(REFRESH_STORAGE_KEY, response.refresh_token);
    }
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

  async function enablePushNotifications() {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator)
    ) {
      setPushState("unsupported");
      return;
    }
    setError("");
    try {
      const permission = await window.Notification.requestPermission();
      if (permission === "denied") {
        setPushState("denied");
        return;
      }
      if (permission !== "granted") {
        setPushState("default");
        return;
      }
      if (!webPushPublicKey) {
        setPushState("unavailable");
        setError("Web Push is unavailable because the server has no VAPID public key.");
        return;
      }
      if (!token) throw new Error("Sign in before enabling Web Push.");
      await syncPushSubscription(token, webPushPublicKey);
      setPushState("enabled");
      playNotificationChime();
      setNotice("Real-time notifications are enabled.");
    } catch (pushError) {
      setPushState("default");
      setError(
        pushError instanceof Error
          ? pushError.message
          : "Could not enable push notifications.",
      );
    }
  }

  async function handleEmailAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (authMode === "signup") {
      if (authPassword.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      await requestNotificationPermissionForAuth();
      setBusy(true);
      try {
        const response = await apiRequest<{ success: true; message: string }>(
          "/auth/register",
          undefined,
          {
          method: "POST",
          body: JSON.stringify({
            full_name: authFullName.trim(),
            email: authEmail.trim(),
            password: authPassword,
            role,
          }),
          },
        );
        setAuthMode("verify");
        setAuthOtp("");
        setNotice(response.message);
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Account creation failed.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (authMode === "verify") {
      await requestNotificationPermissionForAuth();
      setBusy(true);
      try {
        const response = await apiRequest<AuthResponse>(
          "/auth/verify-email-otp",
          undefined,
          {
            method: "POST",
            body: JSON.stringify({
              email: authEmail.trim(),
              otp: authOtp.trim(),
            }),
          },
        );
        acceptAuth(response);
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Email verification failed.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (authMode === "forgot") {
      setBusy(true);
      try {
        const result = await apiRequest<{
          success: boolean;
          message: string;
          dev_reset_token?: string;
        }>("/auth/forgot-password", undefined, {
          method: "POST",
          body: JSON.stringify({ email: authEmail.trim() }),
        });
        setNotice(result.message);
        if (result.dev_reset_token) {
          setAuthResetToken(result.dev_reset_token);
        }
        setAuthMode("reset");
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not start password reset.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (authMode === "reset") {
      if (authPassword.length < 8) {
        setError("New password must be at least 8 characters long.");
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      setBusy(true);
      try {
        const result = await apiRequest<{ success: boolean; message: string }>(
          "/auth/reset-password",
          undefined,
          {
            method: "POST",
            body: JSON.stringify({
              token: authResetToken.trim(),
              new_password: authPassword,
            }),
          },
        );
        setNotice(result.message);
        setAuthPassword("");
        setAuthConfirmPassword("");
        setAuthMode("signin");
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not reset password.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    await requestNotificationPermissionForAuth();
    setBusy(true);
    try {
      const response = await apiRequest<AuthResponse>("/auth/login", undefined, {
        method: "POST",
        body: JSON.stringify({
          email: authEmail.trim(),
          password: authPassword,
          role,
        }),
      });
      acceptAuth(response);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Invalid email or password.";
      setError(message);
      if (message.includes("Verify your email address")) {
        setAuthMode("verify");
        void resendEmailVerificationCode();
      }
    } finally {
      setBusy(false);
    }
  }

  async function resendEmailVerificationCode() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await apiRequest<{ success: true; message: string }>(
        "/auth/request-email-otp",
        undefined,
        {
          method: "POST",
          body: JSON.stringify({ email: authEmail.trim() }),
        },
      );
      setNotice(response.message);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not request a verification code.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle(idToken: string) {
    await requestNotificationPermissionForAuth();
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
    await requestNotificationPermissionForAuth();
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
    if (
      onboardingCategoryIds.length < 1 ||
      onboardingCategoryIds.length > 2
    ) {
      setError("Choose one or two primary service skills.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const cityToSave = onboardingCity.trim() || fallbackCity;
      await apiRequest("/providers/onboarding", token, {
        method: "POST",
        body: JSON.stringify({
          full_name: onboardingFullName.trim(),
          phone: onboardingPhone.trim(),
          category_ids: onboardingCategoryIds,
          city: cityToSave,
          cnic_number: onboardingCnicNumber.trim(),
          portfolio_photo_urls: onboardingPortfolioPhotos,
        }),
      });
      setFallbackCity(cityToSave);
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
    const savedRefresh =
      typeof window !== "undefined"
        ? window.localStorage.getItem(REFRESH_STORAGE_KEY)
        : null;
    try {
      await apiRequest("/auth/logout", token ?? undefined, {
        method: "POST",
        body: JSON.stringify(
          savedRefresh ? { refresh_token: savedRefresh } : {},
        ),
      });
    } catch {
      // Always clear local session state even if network is offline
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(REFRESH_STORAGE_KEY);
    }
    setToken(null);
    setUser(null);
    setProviderOnboardingRequired(false);
    setBookings([]);
    setMessages([]);
    setAvailableJobs([]);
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

  function updateCitySelection(nextCity: string) {
    const cleaned = nextCity.trim();
    if (!cleaned) return;
    setFallbackCity(cleaned);
    setManualCitySelected(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CITY_STORAGE_KEY, cleaned);
    }
    if (role === "provider" && token && providerStatus?.is_online) {
      void apiRequest<ProviderStatus>("/providers/status", token, {
        method: "PATCH",
        body: JSON.stringify({ city: cleaned }),
      })
        .then((updated) => {
          setProviderStatus((current) =>
            current ? { ...current, ...updated } : updated,
          );
          void loadAvailableJobs();
        })
        .catch((err) => console.error("Could not update provider city.", err));
    }
  }

  function buildBookingPayload(): {
    bookingDetails: Record<string, string | number>;
    summaryDescription: string;
  } | null {
    if (selectedFormKind === "construction") {
      if (!materialQuantity.trim() || !deliveryDate.trim()) {
        setError("Enter Material & Quantity and Delivery Date.");
        return null;
      }
      const details: Record<string, string | number> = {
        material_quantity: materialQuantity.trim(),
        delivery_date: deliveryDate.trim(),
        ...(additionalInstructions.trim()
          ? { additional_instructions: additionalInstructions.trim() }
          : {}),
      };
      const summary = [
        `Material: ${materialQuantity.trim()}`,
        `Delivery Date: ${deliveryDate.trim()}`,
        ...(additionalInstructions.trim()
          ? [`Notes: ${additionalInstructions.trim()}`]
          : []),
      ].join(" · ");
      return { bookingDetails: details, summaryDescription: summary };
    }

    if (selectedFormKind === "repair") {
      if (!workDetails.trim()) {
        setError("Please describe the work details.");
        return null;
      }
      const details: Record<string, string | number> = {
        work_details: workDetails.trim(),
        urgency,
        ...(optionalNotes.trim() ? { optional_notes: optionalNotes.trim() } : {}),
      };
      const summary = [
        workDetails.trim(),
        `Urgency: ${urgency === "urgent" ? "Urgent" : "Normal"}`,
        ...(optionalNotes.trim() ? [`Notes: ${optionalNotes.trim()}`] : []),
      ].join(" · ");
      return { bookingDetails: details, summaryDescription: summary };
    }

    if (selectedFormKind === "events") {
      const guests = Number(guestCount);
      if (!eventDetails.trim() || !eventDate.trim() || !Number.isInteger(guests) || guests < 1) {
        setError("Enter Event Details, Event Date, and a valid Guest Count.");
        return null;
      }
      const details: Record<string, string | number> = {
        event_details: eventDetails.trim(),
        event_date: eventDate.trim(),
        guest_count: guests,
      };
      return {
        bookingDetails: details,
        summaryDescription: `${eventDetails.trim()} · Date: ${eventDate.trim()} · Guests: ${guests}`,
      };
    }

    if (selectedFormKind === "tutor") {
      if (!tutorSubject.trim() || !tutorGrade.trim()) {
        setError("Enter Subject and Class/Grade.");
        return null;
      }
      const details: Record<string, string | number> = {
        subject: tutorSubject.trim(),
        class_grade: tutorGrade.trim(),
        teaching_mode: teachingMode,
      };
      return {
        bookingDetails: details,
        summaryDescription: `Subject: ${tutorSubject.trim()} · Class: ${tutorGrade.trim()} · Mode: ${teachingMode === "online" ? "Online" : "Home Visit"}`,
      };
    }

    if (selectedFormKind === "accommodation") {
      const guests = Number(guestsCount);
      if (
        !moveInDate.trim() ||
        !durationOrCheckout.trim() ||
        !propertyType.trim() ||
        !Number.isInteger(guests) ||
        guests < 1
      ) {
        setError("Fill in Check-in Date, Duration, Property Type, and Guests.");
        return null;
      }
      const details: Record<string, string | number> = {
        move_in_date: moveInDate.trim(),
        duration_or_checkout: durationOrCheckout.trim(),
        property_type: propertyType.trim(),
        guests_count: guests,
      };
      return {
        bookingDetails: details,
        summaryDescription: `${propertyType.trim()} · Move-in: ${moveInDate.trim()} · Duration: ${durationOrCheckout.trim()} · Occupants: ${guests}`,
      };
    }

    const detailsText = generalDetails.trim() || description.trim();
    const timeText = preferredTime.trim();
    if (!detailsText || !timeText) {
      setError("Enter Service Details and Preferred Time.");
      return null;
    }
    return {
      bookingDetails: {
        service_details: detailsText,
        preferred_time: timeText,
      },
      summaryDescription: `${detailsText} · Preferred Time: ${timeText}`,
    };
  }

  async function submitBookingRequest(targetProvider?: NearbyProvider) {
    if (!token) return;
    const categoryId = Number(selectedCategoryId || selectedBookingCategory?.id);
    if (!bookableCategories.some((category) => category.id === categoryId)) {
      setError("Choose an active service category.");
      return;
    }
    if (address.trim().length < 3) {
      setError("Enter a valid address or area (at least 3 characters).");
      return;
    }
    const built = buildBookingPayload();
    if (!built) return;

    setBusy(true);
    setError("");
    try {
      const location = manualCitySelected
        ? null
        : deviceLocation ?? (await requestLocation());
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
            description: built.summaryDescription,
            booking_details: built.bookingDetails,
            delivery_mode: targetProvider ? "direct" : "broadcast",
            offered_price_pkr: Number(offeredPrice || 0),
            photo_urls: bookingPhotos,
          }),
        },
      );
      if (targetProvider) {
        await apiRequest(`/bookings/${booking.id}/request-provider`, token, {
          method: "POST",
          body: JSON.stringify({ provider_id: targetProvider.user_id }),
        });
      }
      setSelectedBookingId(booking.id);
      setTab("active");
      setDescription("");
      setMaterialQuantity("");
      setAdditionalInstructions("");
      setWorkDetails("");
      setOptionalNotes("");
      setEventDetails("");
      setTutorSubject("");
      setTutorGrade("");
      setGeneralDetails("");
      setBookingPhotos([]);
      setNotice(
        targetProvider
          ? `Direct request sent to ${targetProvider.full_name}!`
          : `Broadcast sent to verified ${selectedBookingCategory?.name_en ?? "service"} pros in ${fallbackCity}.`,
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

  async function createBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitBookingRequest();
  }

  async function broadcastExistingBooking() {
    if (!token || !activeBooking) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<{ notified_count: number }>(
        `/bookings/${activeBooking.id}/broadcast`,
        token,
        { method: "POST" },
      );
      setNotice(
        `Broadcast sent to ${result.notified_count} online ${activeBooking.category_name} pros.`,
      );
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not broadcast booking.",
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

  async function acceptVisit(booking: AvailableJob, counterOfferPkr?: number) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      if (booking.pricing_mode === "bidding") {
        const offerAmount =
          typeof counterOfferPkr === "number" && Number.isFinite(counterOfferPkr)
            ? counterOfferPkr
            : booking.offered_price_pkr;
        await apiRequest(`/bookings/${booking.id}/bids`, token, {
          method: "POST",
          body: JSON.stringify({
            offered_price_pkr: offerAmount,
            eta_minutes: 30,
            note:
              typeof counterOfferPkr === "number"
                ? `Counter-offer: PKR ${offerAmount}`
                : "Accepted at customer budget",
          }),
        });
        setNotice(
          `Offer of ${formatPkr(offerAmount)} sent to the customer. You will get their phone & address once they accept.`,
        );
        await loadAvailableJobs();
        setBusy(false);
        return;
      }

      await apiRequest(`/bookings/${booking.id}/accept`, token, {
        method: "POST",
        ...(typeof counterOfferPkr === "number" && Number.isFinite(counterOfferPkr)
          ? { body: JSON.stringify({ counter_offer_pkr: counterOfferPkr }) }
          : {}),
      });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not accept job.");
      setBusy(false);
      return;
    }

    setSelectedBookingId(booking.id);
    setTab("active");
    setNotice(
      typeof counterOfferPkr === "number"
        ? "Job accepted with your counter-offer. Customer phone and exact address are now unlocked."
        : "Job accepted! Customer phone and exact address are now unlocked.",
    );
    try {
      const [nextBookings, nextWallet, nextStatus] = await Promise.all([
        apiRequest<Booking[]>("/bookings/mine", token),
        apiRequest<Wallet>("/wallet/me", token),
        apiRequest<ProviderStatus>("/providers/me", token),
      ]);
      setBookings(nextBookings);
      setWallet(nextWallet);
      setProviderStatus(nextStatus);
      const acceptedBooking = nextBookings.find((b) => b.id === booking.id);
      const mapUrl =
        acceptedBooking &&
        typeof acceptedBooking.pickup_lat === "number" &&
        typeof acceptedBooking.pickup_lng === "number"
          ? `https://www.google.com/maps/dir/?api=1&destination=${acceptedBooking.pickup_lat},${acceptedBooking.pickup_lng}`
          : acceptedBooking
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(acceptedBooking.address_text)}`
            : null;
      if (mapUrl) {
        window.open(mapUrl, "_blank", "noopener,noreferrer");
      }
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

  async function acceptCustomerBid(bidId: string) {
    if (!token || !activeBooking) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${activeBooking.id}/bids/${bidId}/accept`, token, {
        method: "POST",
      });
      setNotice("Offer accepted! Provider contact details are now unlocked.");
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
      setBookingBids([]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not accept offer.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelActiveBooking() {
    if (!token || !activeBooking) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${activeBooking.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ status: "cancelled" }),
      });
      setNotice("Booking cancelled.");
      const nextBookings = await apiRequest<Booking[]>("/bookings/mine", token);
      setBookings(nextBookings);
      if (role === "provider") {
        const [nextWallet, nextStatus] = await Promise.all([
          apiRequest<Wallet>("/wallet/me", token),
          apiRequest<ProviderStatus>("/providers/me", token),
        ]);
        setWallet(nextWallet);
        setProviderStatus(nextStatus);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not cancel booking.");
    } finally {
      setBusy(false);
    }
  }

  const triggerKycCelebration = useCallback(() => {
    if (!user || user.role !== "provider" || typeof window === "undefined") {
      return;
    }
    const celebratedKey = `alyani_kyc_celebrated:${user.id}`;
    if (window.localStorage.getItem(celebratedKey) === "1") return;
    window.localStorage.setItem(celebratedKey, "1");
    setKycCelebrationOpen(true);
    playNotificationChime();
    if (token) {
      void apiRequest<KycStatus>("/kyc/status", token)
        .then((res) => setKycStatus(res))
        .catch(() => undefined);
      void apiRequest<ProviderStatus>("/providers/me", token)
        .then((res) => setProviderStatus(res))
        .catch(() => undefined);
    }
  }, [token, user]);

  const loadProviderReviewsSummary = useCallback(
    async (sort: "recent" | "highest" | "lowest", page: number) => {
      if (!token) {
        throw new Error("Sign in to view reviews.");
      }
      return apiRequest<ProviderReviewsSummary>(
        `/provider/reviews/summary?sort=${sort}&page=${page}&limit=5`,
        token,
      );
    },
    [token],
  );

  const reportReview = useCallback(
    async (reviewId: string, reason?: string) => {
      if (!token) return;
      await apiRequest(`/reviews/${reviewId}/report`, token, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setNotice("Review flagged for admin moderation.");
    },
    [token],
  );

  async function togglePublicProviderReviews(providerId: string) {
    if (expandedProviderReviews[providerId]) {
      setExpandedProviderReviews((current) => {
        const next = { ...current };
        delete next[providerId];
        return next;
      });
      return;
    }
    setExpandedProviderReviews((current) => ({
      ...current,
      [providerId]: "loading",
    }));
    try {
      const summary = await apiRequest<ProviderReviewsSummary>(
        `/providers/${providerId}/reviews?sort=recent&page=1&limit=5`,
      );
      setExpandedProviderReviews((current) => ({
        ...current,
        [providerId]: summary,
      }));
    } catch (requestError) {
      setExpandedProviderReviews((current) => {
        const next = { ...current };
        delete next[providerId];
        return next;
      });
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not load provider reviews.",
      );
    }
  }

  async function submitCustomerReview(payload: {
    booking_id: string;
    rating: number;
    review_text?: string;
  }) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/reviews", token, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setNotice("Thank you! Your verified review has been saved.");
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not submit review.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function updateCustomerReview(
    reviewId: string,
    payload: { rating?: number; review_text?: string },
  ) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/reviews/${reviewId}`, token, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setNotice("Your verified review was updated.");
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not update review.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteCustomerReview(reviewId: string) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/reviews/${reviewId}`, token, {
        method: "DELETE",
      });
      setNotice("Your review was deleted.");
      setBookings(await apiRequest<Booking[]>("/bookings/mine", token));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not delete review.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function declineAvailableJob(jobId: string) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${jobId}/decline`, token, {
        method: "POST",
      });
      setAvailableJobs((current) => current.filter((job) => job.id !== jobId));
      if (chatJobId === jobId) setChatJobId(null);
      setNotice("Job removed from your incoming requests.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not decline job.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendPendingJobMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !chatJobId || !chatJobDraft.trim()) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/bookings/${chatJobId}/messages`, token, {
        method: "POST",
        body: JSON.stringify({ content: chatJobDraft.trim() }),
      });
      setChatJobDraft("");
      setChatJobMessages(
        await apiRequest<Message[]>(`/bookings/${chatJobId}/messages`, token),
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not send message.");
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
          { id: "jobs", label: t.jobsNav, icon: "jobs" },
          { id: "active", label: t.active, icon: "active" },
          { id: "profile", label: t.profile, icon: "profile" },
        ];

  if (authInitializing) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#060918] px-5 text-slate-100">
        <Brand />
        <div className="mt-6 h-8 w-8 animate-spin rounded-full border-2 border-[#6366F1]/20 border-t-[#818CF8]" />
        <p className="mt-3 text-xs font-semibold tracking-wider text-slate-400">
          Restoring session...
        </p>
      </main>
    );
  }

  if (!token || !user) {
    return (
      <main
        className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#060918] px-0 py-0 sm:bg-[#060918] sm:px-5 sm:py-10"
        dir={language === "ur" ? "rtl" : "ltr"}
      >
        <div className="pointer-events-none absolute -left-32 top-[-8rem] h-72 w-72 rounded-full bg-[#6366F1]/15 blur-[100px]" />
        <section className="relative z-10 min-h-screen w-full max-w-md border-0 bg-[#060918] p-5 shadow-none sm:min-h-0 sm:rounded-[2rem] sm:border sm:border-white/10 sm:bg-[#0E142F]/95 sm:p-8 sm:shadow-2xl sm:shadow-black/30">
          <div className="mb-7 flex items-center justify-between">
            <Brand />
            <LanguageToggle language={language} onChange={setLanguage} />
          </div>
          <div className="mb-3 flex justify-center">
            <GlowingSquare />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#818CF8]">
            PAKISTAN
          </p>
          <h1 className="mt-2 text-2xl font-bold">{t.welcome}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Book a trusted service or join as a service provider.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-[#060918] p-1">
            {(["customer", "provider"] as const).map((nextRole) => (
              <button
                aria-pressed={role === nextRole}
                className={`relative z-10 cursor-pointer touch-manipulation pointer-events-auto rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                  role === nextRole
                    ? "bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] text-white"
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
            {error && <Notice kind="error">{error}</Notice>}
            {notice && <Notice kind="success">{notice}</Notice>}

            <p className="text-center text-sm font-semibold text-slate-300">
              {t.continueWithGoogle}
            </p>
            {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ? (
              <div className={`flex justify-center rounded-full ${busy ? "pointer-events-none opacity-50" : ""}`}>
                <GoogleLogin
                  onError={() => setError("Google sign-in was cancelled or failed.")}
                  onSuccess={(credentialResponse) => {
                    if (!credentialResponse.credential) {
                      setError("Google did not return a sign-in credential.");
                      return;
                    }
                    void signInWithGoogle(credentialResponse.credential);
                  }}
                  shape="pill"
                  size="large"
                  text="continue_with"
                  theme="filled_black"
                  width="340"
                />
              </div>
            ) : (
              <Notice kind="warning">
                Google sign-in is not configured. Set
                NEXT_PUBLIC_GOOGLE_CLIENT_ID.
              </Notice>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-white/10" />
              <span className="mx-3 shrink text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Or Email & Password
              </span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            {authMode !== "verify" && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#080C21] p-1 text-xs font-semibold">
              <button
                className={`rounded-lg py-2 transition ${
                  authMode === "signin"
                    ? "bg-[#161F45] text-[#818CF8]"
                    : "text-slate-400 hover:text-white"
                }`}
                onClick={() => {
                  setAuthMode("signin");
                  setError("");
                }}
                type="button"
              >
                Sign In
              </button>
              <button
                className={`rounded-lg py-2 transition ${
                  authMode === "signup"
                    ? "bg-[#161F45] text-[#818CF8]"
                    : "text-slate-400 hover:text-white"
                }`}
                onClick={() => {
                  setAuthMode("signup");
                  setError("");
                }}
                type="button"
              >
                Create Account
              </button>
            </div>
            )}

            <form className="space-y-3" onSubmit={handleEmailAuth}>
              {authMode === "signup" && (
                <Field label="Full Name">
                  <input
                    autoComplete="name"
                    className={inputClass}
                    minLength={2}
                    onChange={(event) => setAuthFullName(event.target.value)}
                    placeholder="e.g. Muhammad Ali"
                    required
                    value={authFullName}
                  />
                </Field>
              )}

              {authMode !== "reset" && (
                <Field label="Email Address">
                  <input
                    autoComplete="email"
                    className={inputClass}
                    onChange={(event) => setAuthEmail(event.target.value)}
                    placeholder="you@example.com"
                    required
                    readOnly={authMode === "verify"}
                    type="email"
                    value={authEmail}
                  />
                </Field>
              )}

              {authMode === "verify" && (
                <Field label="Six-digit email code">
                  <input
                    autoComplete="one-time-code"
                    className={`${inputClass} text-center text-lg tracking-[0.35em]`}
                    inputMode="numeric"
                    maxLength={6}
                    onChange={(event) =>
                      setAuthOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    pattern="\d{6}"
                    placeholder="000000"
                    required
                    value={authOtp}
                  />
                </Field>
              )}

              {authMode === "reset" && (
                <Field label="Reset Token">
                  <input
                    className={inputClass}
                    onChange={(event) => setAuthResetToken(event.target.value)}
                    placeholder="Paste reset token"
                    required
                    value={authResetToken}
                  />
                </Field>
              )}

              {authMode !== "forgot" && authMode !== "verify" && (
                <Field label={authMode === "reset" ? "New Password" : "Password"}>
                  <div className="relative">
                    <input
                      autoComplete={
                        authMode === "signin"
                          ? "current-password"
                          : "new-password"
                      }
                      className={`${inputClass} pe-16`}
                      minLength={authMode === "signin" ? 1 : 8}
                      onChange={(event) => setAuthPassword(event.target.value)}
                      placeholder="••••••••"
                      required
                      type={showPassword ? "text" : "password"}
                      value={authPassword}
                    />
                    <button
                      className="absolute inset-y-0 right-3 text-xs font-semibold text-[#818CF8]"
                      onClick={() => setShowPassword((prev) => !prev)}
                      type="button"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </Field>
              )}

              {(authMode === "signup" || authMode === "reset") && (
                <Field label="Confirm Password">
                  <input
                    autoComplete="new-password"
                    className={inputClass}
                    minLength={8}
                    onChange={(event) =>
                      setAuthConfirmPassword(event.target.value)
                    }
                    placeholder="••••••••"
                    required
                    type={showPassword ? "text" : "password"}
                    value={authConfirmPassword}
                  />
                </Field>
              )}

              <PrimaryButton disabled={busy} type="submit">
                {busy
                  ? "Please wait..."
                  : authMode === "verify"
                    ? "Verify email"
                    : authMode === "signup"
                    ? "Create Account"
                    : authMode === "forgot"
                      ? "Send Reset Token"
                      : authMode === "reset"
                        ? "Update Password"
                        : "Sign In"}
              </PrimaryButton>

              {authMode === "verify" && (
                <button
                  className="w-full rounded-full border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-[#818CF8]/50 hover:text-white"
                  disabled={busy}
                  onClick={() => void resendEmailVerificationCode()}
                  type="button"
                >
                  Resend verification code
                </button>
              )}

              <div className="flex items-center justify-between text-xs text-slate-400">
                {authMode === "signin" ? (
                  <button
                    className="text-[#818CF8] hover:underline"
                    onClick={() => {
                      setAuthMode("forgot");
                      setError("");
                    }}
                    type="button"
                  >
                    Forgot password?
                  </button>
                ) : (
                  <button
                    className="text-[#818CF8] hover:underline"
                    onClick={() => {
                      setAuthMode("signin");
                      setAuthOtp("");
                      setError("");
                    }}
                    type="button"
                  >
                    Back to Sign In
                  </button>
                )}
                {authMode === "forgot" && (
                  <button
                    className="text-slate-300 hover:underline"
                    onClick={() => setAuthMode("reset")}
                    type="button"
                  >
                    Have a reset token?
                  </button>
                )}
              </div>
            </form>

            {devAuthBypassAvailable && (
              <button
                className="w-full rounded-xl border border-[#6366F1]/25 bg-[#6366F1]/[0.06] px-4 py-3 text-sm font-semibold text-[#818CF8] hover:bg-[#6366F1]/[0.12] disabled:opacity-50"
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
        <section className="relative z-10 w-full max-w-lg rounded-[2rem] border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-6 shadow-2xl shadow-black/40 sm:p-8">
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
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#818CF8]">
            Provider application
          </p>
          <h1 className="mt-2 text-2xl font-bold">Complete your onboarding</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Submit your profile and CNIC number. Your provider account stays
            pending until an administrator reviews it.
          </p>
          <NotificationEnableCard
            language={language}
            onEnable={() => void enablePushNotifications()}
            pushState={pushState}
          />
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
                inputMode="tel"
                maxLength={13}
                onChange={(event) => setOnboardingPhone(event.target.value)}
                pattern="(?:03[0-9]{9}|\+923[0-9]{9})"
                placeholder="03XXXXXXXXX or +923XXXXXXXXX"
                required
                value={onboardingPhone}
              />
            </Field>
            <Field label="Primary service skills (choose 1–2)">
              <div className="flex flex-wrap gap-2">
                {categories
                  .filter((category) => category.is_active)
                  .map((category) => {
                    const selected = onboardingCategoryIds.includes(category.id);
                    return (
                      <button
                        aria-pressed={selected}
                        className={`rounded-full border px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          selected
                            ? "border-[#6366F1]/60 bg-[#6366F1]/10 text-[#818CF8]"
                            : "border-white/10 bg-[#060918] text-slate-300 hover:border-[#818CF8]/40"
                        }`}
                        disabled={
                          busy ||
                          (!selected && onboardingCategoryIds.length >= 2)
                        }
                        key={category.id}
                        onClick={() =>
                          setOnboardingCategoryIds((current) =>
                            selected
                              ? current.filter((id) => id !== category.id)
                              : current.length < 2
                                ? [...current, category.id]
                                : current,
                          )
                        }
                        type="button"
                      >
                        {selected ? "✓ " : ""}
                        {categoryName(category, language)}
                      </button>
                    );
                  })}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {onboardingCategoryIds.length}/2 selected. Skills are locked
                when your KYC application is submitted.
              </p>
            </Field>
            <Field label="City / Tehsil">
              <CityPickerTrigger
                city={onboardingCity || fallbackCity}
                onSelect={(chosen) => setOnboardingCity(chosen)}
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
            <PhotoPicker
              label="Showcase / portfolio photos (up to 3, optional)"
              onChange={setOnboardingPortfolioPhotos}
              value={onboardingPortfolioPhotos}
            />
            <PrimaryButton
              disabled={
                busy ||
                onboardingCategoryIds.length < 1 ||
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
      className="min-h-screen bg-[#060918] pb-[calc(6rem+env(safe-area-inset-bottom))] text-slate-100"
      dir={language === "ur" ? "rtl" : "ltr"}
    >
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#060918]/95 px-4 py-3 backdrop-blur-xl">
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
                className="rounded-full border border-[#6366F1]/25 px-3 py-2 text-xs font-semibold text-[#818CF8]"
                onClick={() => void installApp()}
                type="button"
              >
                {t.install}
              </button>
            )}
            <MobileNotificationCenter
              language={language}
              onKycApproved={triggerKycCelebration}
              onOpenNotification={openNotificationDestination}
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
          <CityPickerTrigger
            city={fallbackCity}
            compact
            onSelect={updateCitySelection}
          />
        </div>

        {error && <Notice kind="error">{error}</Notice>}
        {notice && <Notice kind="success">{notice}</Notice>}

        <NotificationEnableCard
          language={language}
          onEnable={() => void enablePushNotifications()}
          pushState={pushState}
        />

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
                className="shrink-0 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white"
                onClick={() => {
                  setManualCitySelected(false);
                  void requestLocation({ syncProvider: role === "provider" });
                }}
                type="button"
              >
                {t.enableLocation}
              </button>
            </div>
            <div className="mt-3 border-t border-amber-300/15 pt-3">
              <CityPickerTrigger
                city={fallbackCity}
                label={t.cityFallbackLabel}
                onSelect={updateCitySelection}
              />
            </div>
          </div>
        )}

        {role === "customer" && tab === "home" && (
          <section className="space-y-5">
            <div className="alyani-shimmer-card rounded-[1.75rem] shadow-xl shadow-black/40">
              <div className="relative overflow-hidden rounded-[calc(1.75rem-1px)] bg-gradient-to-br from-[#0E142F] via-[#080C21] to-[#060918] p-5">
                <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#6366F1]/10 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-10 left-10 h-28 w-28 rounded-full bg-[#93C5FD]/10 blur-2xl" />
                <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 opacity-90 sm:right-6">
                  <GlowingSquare />
                </div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#818CF8]">
                  PAKISTAN
                </p>
                <h2 className="mt-2.5 max-w-[72%] text-2xl font-bold leading-tight text-white sm:max-w-xs">
                  {t.welcome}
                </h2>
                <p className="mt-2 max-w-[72%] text-sm text-slate-300/85 sm:max-w-xs">
                  Verified local professionals, fair prices, easy booking.
                </p>
                <button
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#7C3AED] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#6366F1]/30 transition hover:brightness-110"
                  onClick={() => navigate("new")}
                  type="button"
                >
                  {t.bookServiceHero}
                </button>
              </div>
            </div>
            <div>
              <div className="mb-3 flex items-end justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#93C5FD]">
                    Service catalog
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-white">
                    {t.selectService}
                  </h2>
                </div>
                <span className="rounded-full border border-white/10 bg-[#080C21] px-2.5 py-1 text-xs font-semibold text-slate-300">
                  {categories.length} services
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {homeCategories.map((category, index) => {
                  const isSelected = selectedCategoryId === String(category.id);
                  return (
                    <div
                      className={`h-full rounded-2xl ${
                        isSelected
                          ? "gemini-spark-card gemini-spark-card--selected shadow-lg shadow-[#6366F1]/20"
                          : "gemini-spark-card shadow-md shadow-black/30"
                      }`}
                      key={category.id}
                      style={{ animationDelay: `${(index % 6) * -0.85}s` }}
                    >
                      <button
                        className={`group flex h-full min-h-[146px] w-full flex-col items-center justify-between rounded-[calc(1rem-1.5px)] p-2.5 text-center transition disabled:cursor-not-allowed disabled:opacity-45 sm:p-3 ${
                          isSelected
                            ? "bg-gradient-to-b from-[#141D42] to-[#080C21]"
                            : "bg-gradient-to-b from-[#0E142F] to-[#080C21] hover:from-[#17214B] hover:to-[#0E142F]"
                        }`}
                        disabled={!category.is_active}
                        onClick={() => {
                          setSelectedCategoryId(String(category.id));
                          setOfferedPrice(
                            category.pricing_mode === "bidding" ? "" : "500",
                          );
                          navigate("new");
                        }}
                        type="button"
                      >
                        <CategoryIconBadge slug={category.slug} />
                        <span className="mt-2 line-clamp-2 w-full text-[11px] font-bold leading-snug text-slate-100 sm:text-xs">
                          {categoryName(category, language)}
                        </span>
                        <div className="mt-2 flex w-full flex-col items-center gap-1">
                          <span className="text-[10px] font-bold text-[#818CF8]">
                            {!category.is_active
                              ? "Soon"
                              : category.pricing_mode === "fixed_visit"
                                ? `${formatPkr(category.base_visit_fee_pkr)}`
                                : language === "ur"
                                  ? "بولی"
                                  : "Bidding"}
                          </span>
                          {category.is_active && (
                            <span className="max-w-full truncate rounded-full border border-white/10 bg-[#060918]/80 px-2 py-0.5 text-[9px] font-medium text-slate-300">
                              {nearbyCounts[category.id] ?? 0} nearby
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
                {homeCategories.length === 0 && (
                  <p className="col-span-3 rounded-2xl border border-white/10 bg-[#0E142F] p-4 text-sm text-slate-400">
                    Service categories are loading or unavailable.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {role === "customer" && tab === "new" && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
              <div className="flex items-start justify-between gap-3">
                <SectionHeading eyebrow="New request" title={t.bookServiceHero} />
                <CityPickerTrigger
                  city={fallbackCity}
                  compact
                  onSelect={updateCitySelection}
                />
              </div>

              <button
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-[#6366F1]/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy || categories.length === 0}
                onClick={() => void submitBookingRequest()}
                type="button"
              >
                {busy
                  ? "Sending..."
                  : `Broadcast to All Nearby ${selectedBookingCategory ? categoryName(selectedBookingCategory, language) : ""} Pros`}
              </button>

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

                {selectedFormKind === "construction" && (
                  <>
                    <Field label="Material & Quantity">
                      <input
                        className={inputClass}
                        onChange={(event) => setMaterialQuantity(event.target.value)}
                        placeholder="e.g. 1,000 bricks, 50 cement bags"
                        required
                        value={materialQuantity}
                      />
                    </Field>
                    <Field label="Delivery Address">
                      <input
                        className={inputClass}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder={`Street, Area, ${fallbackCity}`}
                        required
                        value={address}
                      />
                    </Field>
                    <Field label="Delivery Date">
                      <input
                        className={inputClass}
                        onChange={(event) => setDeliveryDate(event.target.value)}
                        required
                        type="date"
                        value={deliveryDate}
                      />
                    </Field>
                    <Field label="Additional Instructions (Optional)">
                      <textarea
                        className={`${inputClass} min-h-20 resize-y`}
                        onChange={(event) =>
                          setAdditionalInstructions(event.target.value)
                        }
                        placeholder="Floor, unloading access, preferred cement brand..."
                        value={additionalInstructions}
                      />
                    </Field>
                  </>
                )}

                {selectedFormKind === "repair" && (
                  <>
                    <Field label="Work Details">
                      <textarea
                        className={`${inputClass} min-h-24 resize-y`}
                        onChange={(event) => setWorkDetails(event.target.value)}
                        placeholder="Describe the repair or installation needed..."
                        required
                        value={workDetails}
                      />
                    </Field>
                    <Field label="Service Address">
                      <input
                        className={inputClass}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder={`House / Street, Area, ${fallbackCity}`}
                        required
                        value={address}
                      />
                    </Field>
                    <Field label="Urgency">
                      <div className="grid grid-cols-2 gap-2">
                        {(["normal", "urgent"] as const).map((level) => (
                          <button
                            className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                              urgency === level
                                ? "border-[#6366F1] bg-[#6366F1]/15 text-[#818CF8]"
                                : "border-white/10 bg-[#060918] text-slate-400"
                            }`}
                            key={level}
                            onClick={() => setUrgency(level)}
                            type="button"
                          >
                            {level === "normal" ? "Normal" : "Urgent (ASAP)"}
                          </button>
                        ))}
                      </div>
                    </Field>
                    <Field label="Optional Notes">
                      <input
                        className={inputClass}
                        onChange={(event) => setOptionalNotes(event.target.value)}
                        placeholder="Gate instructions, landmark, timing..."
                        value={optionalNotes}
                      />
                    </Field>
                  </>
                )}

                {selectedFormKind === "events" && (
                  <>
                    <Field label="Event Details">
                      <textarea
                        className={`${inputClass} min-h-24 resize-y`}
                        onChange={(event) => setEventDetails(event.target.value)}
                        placeholder="Mehndi, Walima, Corporate dinner, menu or setup details..."
                        required
                        value={eventDetails}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Event Date">
                        <input
                          className={inputClass}
                          onChange={(event) => setEventDate(event.target.value)}
                          required
                          type="date"
                          value={eventDate}
                        />
                      </Field>
                      <Field label="Guest Count">
                        <input
                          className={inputClass}
                          min="1"
                          onChange={(event) => setGuestCount(event.target.value)}
                          placeholder="e.g. 150"
                          required
                          type="number"
                          value={guestCount}
                        />
                      </Field>
                    </div>
                    <Field label="Venue Address">
                      <input
                        className={inputClass}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder={`Marquee / Venue, Area, ${fallbackCity}`}
                        required
                        value={address}
                      />
                    </Field>
                  </>
                )}

                {selectedFormKind === "tutor" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Subject">
                        <input
                          className={inputClass}
                          onChange={(event) => setTutorSubject(event.target.value)}
                          placeholder="e.g. Quran, Maths, Physics"
                          required
                          value={tutorSubject}
                        />
                      </Field>
                      <Field label="Class / Grade">
                        <input
                          className={inputClass}
                          onChange={(event) => setTutorGrade(event.target.value)}
                          placeholder="e.g. Grade 9, O-Level, Nazra"
                          required
                          value={tutorGrade}
                        />
                      </Field>
                    </div>
                    <Field label="Teaching Mode">
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: "home_visit", label: "Home Visit" },
                            { id: "online", label: "Online" },
                          ] as const
                        ).map((mode) => (
                          <button
                            className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                              teachingMode === mode.id
                                ? "border-[#6366F1] bg-[#6366F1]/15 text-[#818CF8]"
                                : "border-white/10 bg-[#060918] text-slate-400"
                            }`}
                            key={mode.id}
                            onClick={() => setTeachingMode(mode.id)}
                            type="button"
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </Field>
                    <Field label="Location / Area">
                      <input
                        className={inputClass}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder={`Sector / Town, ${fallbackCity}`}
                        required
                        value={address}
                      />
                    </Field>
                  </>
                )}

                {selectedFormKind === "accommodation" && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Check-in / Move-in Date">
                        <input
                          className={inputClass}
                          onChange={(event) => setMoveInDate(event.target.value)}
                          required
                          type="date"
                          value={moveInDate}
                        />
                      </Field>
                      <Field label="Duration / Check-out Date">
                        <input
                          className={inputClass}
                          onChange={(event) =>
                            setDurationOrCheckout(event.target.value)
                          }
                          placeholder="e.g. 6 months or 2027-01-15"
                          required
                          value={durationOrCheckout}
                        />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Room / Property Type">
                        <input
                          className={inputClass}
                          onChange={(event) => setPropertyType(event.target.value)}
                          placeholder="e.g. Single room, 5 Marla portion"
                          required
                          value={propertyType}
                        />
                      </Field>
                      <Field label="Guests / Family Members">
                        <input
                          className={inputClass}
                          min="1"
                          onChange={(event) => setGuestsCount(event.target.value)}
                          required
                          type="number"
                          value={guestsCount}
                        />
                      </Field>
                    </div>
                    <Field label="Location / Area">
                      <input
                        className={inputClass}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder={`Block / Area, ${fallbackCity}`}
                        required
                        value={address}
                      />
                    </Field>
                  </>
                )}

                {selectedFormKind === "general" && (
                  <>
                    <Field label="Service Details">
                      <textarea
                        className={`${inputClass} min-h-24 resize-y`}
                        onChange={(event) => setGeneralDetails(event.target.value)}
                        placeholder="Describe what you need..."
                        required
                        value={generalDetails}
                      />
                    </Field>
                    <Field label="Location / Area">
                      <input
                        className={inputClass}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder={`Area / Street, ${fallbackCity}`}
                        required
                        value={address}
                      />
                    </Field>
                    <Field label="Preferred Time">
                      <input
                        className={inputClass}
                        onChange={(event) => setPreferredTime(event.target.value)}
                        placeholder="e.g. Today 4:00 PM or Tomorrow morning"
                        required
                        value={preferredTime}
                      />
                    </Field>
                  </>
                )}

                <Field
                  label={
                    isBiddingBooking ||
                    selectedFormKind === "events" ||
                    selectedFormKind === "general"
                      ? t.expectedBudget
                      : "Initial offer (PKR)"
                  }
                >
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
                <PhotoPicker
                  label="Add up to 3 job photos (optional)"
                  onChange={setBookingPhotos}
                  value={bookingPhotos}
                />
                <p className="text-xs leading-5 text-slate-400">
                  {isBiddingBooking ? t.biddingHint : t.fixedVisitHint}
                </p>
                <PrimaryButton disabled={busy || categories.length === 0} type="submit">
                  {busy ? "Sending..." : t.submit}
                </PrimaryButton>
              </form>
            </div>

            <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
              <div className="flex items-center justify-between gap-3">
                <SectionHeading
                  eyebrow={fallbackCity}
                  title={`Verified ${selectedBookingCategory ? categoryName(selectedBookingCategory, language) : ""} Pros`}
                />
                <span className="rounded-full border border-[#6366F1]/25 bg-[#6366F1]/10 px-2.5 py-1 text-xs font-bold text-[#818CF8]">
                  {categoryProviders.length} found
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                CNIC-verified professionals matched by GPS radius or city. Phone numbers unlock only after acceptance.
              </p>

              {loadingProviders ? (
                <p className="mt-4 text-xs text-slate-400">
                  Searching verified providers...
                </p>
              ) : categoryProviders.length === 0 ? (
                <div className="mt-4 rounded-xl border border-white/10 bg-[#060918]/75 p-4 text-center">
                  <p className="text-sm font-semibold text-slate-200">
                    No verified providers listed in {fallbackCity} yet
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    You can still broadcast your request so newly online pros in {fallbackCity} receive it.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {categoryProviders.map((provider) => {
                    const totalReviews = Number(provider.total_reviews ?? 0);
                    const avgRating = Number(
                      provider.average_rating ?? provider.rating_avg ?? 0,
                    );
                    const reviewDrawer = expandedProviderReviews[provider.user_id];
                    return (
                      <article
                        className="rounded-2xl border border-white/10 bg-[#080C21] p-4 shadow-md shadow-black/25"
                        key={provider.user_id}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-white">
                                {provider.full_name}
                              </h3>
                              {provider.is_verified && (
                                <span className="rounded-full border border-[#6366F1]/30 bg-[#6366F1]/10 px-2 py-0.5 text-[10px] font-bold text-[#818CF8]">
                                  CNIC Verified
                                </span>
                              )}
                            </div>
                            <div className="mt-2">
                              <ProviderRatingSummaryPill
                                averageRating={avgRating}
                                totalReviews={totalReviews}
                              />
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                              <span>
                                {provider.completed_jobs_count} completed jobs
                              </span>
                              <span className="text-[#818CF8]">
                                {provider.distance_km !== null
                                  ? `${provider.distance_km.toFixed(1)} km away`
                                  : provider.city || fallbackCity}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                              provider.is_online
                                ? "bg-[#6366F1]/15 text-[#818CF8]"
                                : "bg-white/10 text-slate-400"
                            }`}
                          >
                            {provider.is_online ? "Online" : "Offline"}
                          </span>
                        </div>
                        <PhotoGallery
                          altPrefix={`${provider.full_name} work`}
                          photos={provider.portfolio_photo_urls}
                        />
                        <div className="mt-3 flex gap-2">
                          <button
                            className="flex-1 rounded-xl border border-[#6366F1]/40 bg-[#6366F1]/10 px-3 py-2.5 text-xs font-bold text-[#818CF8] transition hover:bg-[#4F46E5] hover:text-white disabled:opacity-50"
                            disabled={busy}
                            onClick={() => void submitBookingRequest(provider)}
                            type="button"
                          >
                            Request This Provider
                          </button>
                          <button
                            className="rounded-xl border border-white/15 bg-[#060918] px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-[#818CF8]/50"
                            onClick={() =>
                              void togglePublicProviderReviews(provider.user_id)
                            }
                            type="button"
                          >
                            {reviewDrawer ? "Hide Reviews" : "View Reviews"}
                          </button>
                        </div>
                        {reviewDrawer === "loading" && (
                          <p className="mt-3 text-xs text-slate-400">
                            Loading verified reviews...
                          </p>
                        )}
                        {reviewDrawer && reviewDrawer !== "loading" && (
                          <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-[#060918]/80 p-3">
                            <StarBreakdownChart
                              distribution={reviewDrawer.rating_distribution}
                              totalReviews={reviewDrawer.total_reviews}
                            />
                            {reviewDrawer.reviews.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                New Provider — No Reviews Yet
                              </p>
                            ) : (
                              <div className="space-y-2 border-t border-white/10 pt-2.5">
                                {reviewDrawer.reviews.map((review) => (
                                  <div className="text-xs" key={review.id}>
                                    <p className="font-semibold text-slate-200">
                                      {review.customer_label} · {"⭐".repeat(review.rating)}
                                    </p>
                                    {review.review_text && (
                                      <p className="mt-0.5 text-slate-400">
                                        {review.review_text}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {role === "customer" && tab === "active" && (
          <ActiveBookingView
            activeBooking={activeBooking}
            bids={bookingBids}
            bookings={bookings}
            busy={busy}
            language={language}
            messages={messages}
            messageDraft={messageDraft}
            onAcceptBid={acceptCustomerBid}
            onApproveQuote={approveQuote}
            onBroadcastBooking={broadcastExistingBooking}
            onCancelBooking={cancelActiveBooking}
            onChoose={(id) => setSelectedBookingId(id)}
            onDeleteReview={deleteCustomerReview}
            onDraftChange={setMessageDraft}
            onRefresh={refreshBookings}
            onSendMessage={sendMessage}
            onSubmitReview={submitCustomerReview}
            onUpdateReview={updateCustomerReview}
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
            <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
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
                      ? "bg-[#6366F1]/10 text-[#818CF8]"
                      : "bg-white/[0.06] text-slate-400"
                  }`}
                >
                  {providerStatus?.is_online ? t.online : t.offline}
                </span>
              </div>
              <div className="mt-5">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Verified Skill Badges
                </p>
                <div className="flex flex-wrap gap-2">
                  {selectedCategoryIds.map((categoryId) => {
                    const category = categories.find(
                      (item) => item.id === categoryId,
                    );
                    return (
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/35 bg-[#6366F1]/10 px-3 py-1.5 text-xs font-semibold text-[#818CF8]"
                        key={categoryId}
                      >
                        ✓ {category ? categoryName(category, language) : "Service"}
                        <span className="text-slate-300">
                          · {providerStatus?.is_verified
                            ? "CNIC Verified"
                            : "CNIC Review Pending"}
                        </span>
                      </span>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Skills are locked after KYC submission. Contact an admin for
                  an approved change.
                </p>
              </div>
              <button
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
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

            {(wallet?.is_locked || providerStatus?.is_locked) && (
              <div className="rounded-2xl border border-amber-300/25 bg-gradient-to-b from-[#191E3F] to-[#080C21] p-5 shadow-xl shadow-black/30">
                <SectionHeading
                  eyebrow="Commission Payment"
                  title="Unlock your provider account"
                />
                <p className="mt-2 text-sm text-slate-300">
                  Pay the outstanding commission of{" "}
                  <span className="font-bold text-[#818CF8]">
                    {formatPkr(wallet?.wallet_balance_pkr ?? 0)}
                  </span>{" "}
                  using either verified wallet account:
                </p>
                <div className="mt-4 space-y-2 rounded-xl border border-white/[0.07] bg-[#060918]/70 p-3 text-sm">
                  <p>
                    <span className="font-semibold text-slate-200">
                      JazzCash:
                    </span>{" "}
                    <span className="text-slate-400">
                      {jazzCashAccount ?? "Request verified account details from support"}
                    </span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-200">
                      EasyPaisa:
                    </span>{" "}
                    <span className="text-slate-400">
                      {easyPaisaAccount ?? "Request verified account details from support"}
                    </span>
                  </p>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-400">
                  Include your registered phone number as the payment note, then
                  send the receipt to support for verification.
                </p>
                {commissionSupportPhone ? (
                  <a
                    className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white transition hover:brightness-110"
                    href={`https://wa.me/${commissionSupportPhone}?text=${encodeURIComponent(
                      `Assalam-o-Alaikum, I paid my Alyani Services commission. Provider: ${user.full_name}. Phone: ${user.phone ?? "not provided"}. Amount: ${formatPkr(wallet?.wallet_balance_pkr ?? 0)}. I am attaching my payment receipt.`,
                    )}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    Send Receipt on WhatsApp
                  </a>
                ) : (
                  <p className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-xs text-amber-100">
                    WhatsApp support is not configured. Contact the admin to
                    submit your receipt.
                  </p>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <SectionHeading
                    eyebrow={t.jobs}
                    title={t.incomingRequests}
                  />
                  <span className="rounded-full bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-2.5 py-0.5 text-xs font-extrabold text-white">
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
                      chatDraft={chatJobDraft}
                      chatMessages={chatJobMessages}
                      chatOpen={chatJobId === job.id}
                      fallbackCity={fallbackCity}
                      isVerified={Boolean(providerStatus?.is_verified)}
                      job={job}
                      key={job.id}
                      language={language}
                      onAccept={(counterOffer) => void acceptVisit(job, counterOffer)}
                      onChatDraftChange={setChatJobDraft}
                      onDecline={() => void declineAvailableJob(job.id)}
                      onSendChat={sendPendingJobMessage}
                      onToggleChat={() =>
                        setChatJobId((current) =>
                          current === job.id ? null : job.id,
                        )
                      }
                      t={t}
                      userId={user.id}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
              <SectionHeading eyebrow={t.wallet} title="Commission balance" />
              <div className="mt-4 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">Owed commission</p>
                  <p className="mt-1 text-2xl font-bold text-[#818CF8]">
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
                  className="h-full rounded-full bg-gradient-to-r from-[#4F46E5] to-[#7C3AED]"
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

            <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
              <SectionHeading eyebrow={t.kyc} title="Provider verification" />
              <p className="mt-2 text-sm text-slate-400">
                Verification status:{" "}
                <span
                  className={
                    kycStatus?.is_verified ? "text-[#818CF8]" : "text-amber-200"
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

            <ProviderReviewsAnalyticsCard
              onLoadSummary={loadProviderReviewsSummary}
              onReportReview={reportReview}
            />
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
              <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-7 text-center shadow-lg shadow-black/25">
                <p className="font-semibold">No matching open jobs</p>
                <p className="mt-2 text-sm text-slate-500">
                  New jobs within 10 km or in {fallbackCity} will appear here.
                </p>
              </div>
            ) : (
              availableJobs.map((job) => (
                <ProviderJobCard
                  busy={busy}
                  chatDraft={chatJobDraft}
                  chatMessages={chatJobMessages}
                  chatOpen={chatJobId === job.id}
                  fallbackCity={fallbackCity}
                  isVerified={Boolean(providerStatus?.is_verified)}
                  job={job}
                  key={job.id}
                  language={language}
                  onAccept={(counterOffer) => void acceptVisit(job, counterOffer)}
                  onChatDraftChange={setChatJobDraft}
                  onDecline={() => void declineAvailableJob(job.id)}
                  onSendChat={sendPendingJobMessage}
                  onToggleChat={() =>
                    setChatJobId((current) =>
                      current === job.id ? null : job.id,
                    )
                  }
                  t={t}
                  userId={user.id}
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
            onCancelBooking={cancelActiveBooking}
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
          <section className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5 shadow-xl shadow-black/30">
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

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#080C21]/95 px-2 pb-[env(safe-area-inset-bottom)] pt-1.5 backdrop-blur-xl">
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
          {navItems.map((item) => (
            <button
              aria-current={tab === item.id ? "page" : undefined}
              className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition ${
                tab === item.id
                  ? "bg-[#6366F1]/[0.08] text-[#818CF8]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              key={item.id}
              onClick={() => navigate(item.id)}
              type="button"
            >
              <span className="relative inline-flex items-center justify-center">
                <NavIcon name={item.icon} />
                {role === "provider" &&
                  item.id === "jobs" &&
                  availableJobs.length > 0 && (
                    <span className="absolute -right-3.5 -top-1.5 min-w-[1.1rem] rounded-full bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-1 py-0.5 text-center text-[9px] font-extrabold leading-none text-white">
                      {availableJobs.length}
                    </span>
                  )}
              </span>
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
      {kycCelebrationOpen && (
        <KycCelebrationModal
          language={language}
          onClose={() => setKycCelebrationOpen(false)}
        />
      )}
    </main>
  );
}

function ActiveBookingView({
  activeBooking,
  bids = [],
  bookings,
  busy,
  language,
  messages,
  messageDraft,
  onAcceptBid,
  onApproveQuote,
  onBroadcastBooking,
  onCancelBooking,
  onChoose,
  onDeleteReview,
  onDraftChange,
  onRefresh,
  onSendMessage,
  onSubmitQuote,
  onSubmitReview,
  onUpdateReview,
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
  bids?: BookingBid[];
  bookings: Booking[];
  busy: boolean;
  language: Language;
  messages: Message[];
  messageDraft: string;
  onAcceptBid?: (bidId: string) => void;
  onApproveQuote?: () => void;
  onBroadcastBooking?: () => void;
  onCancelBooking?: () => void;
  onChoose: (id: string) => void;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onDraftChange: (value: string) => void;
  onRefresh: () => void;
  onSendMessage: (event: React.FormEvent<HTMLFormElement>) => void;
  onSubmitQuote?: (event: React.FormEvent<HTMLFormElement>) => void;
  onSubmitReview?: (payload: {
    booking_id: string;
    rating: number;
    review_text?: string;
  }) => Promise<void>;
  onUpdateReview?: (
    reviewId: string,
    payload: { rating?: number; review_text?: string },
  ) => Promise<void>;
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
  const completedOrExpired = bookings.filter((booking) => !isActive(booking));
  const resolvedBooking =
    activeBooking ?? candidates[0] ?? completedOrExpired[0];
  const otherCandidates = candidates.filter(
    (booking) => booking.id !== resolvedBooking?.id,
  );
  const pastCandidates = completedOrExpired.filter(
    (booking) => booking.id !== resolvedBooking?.id,
  );
  const phone = resolvedBooking?.provider_phone;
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
      {!resolvedBooking ? (
        <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-8 text-center shadow-xl shadow-black/25">
          <p className="font-semibold">{t.noBookings}</p>
          {role === "customer" && (
            <p className="mt-2 text-sm text-slate-400">
              Choose a service from Home to get started.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="alyani-shimmer-card rounded-2xl shadow-xl shadow-black/35">
            <article className="rounded-[calc(1rem-1px)] bg-gradient-to-b from-[#0E142F] to-[#080C21] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#93C5FD]">
                    {resolvedBooking.category_name}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-white">
                    {resolvedBooking.address_text}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full border border-[#6366F1]/30 bg-[#6366F1]/15 px-3 py-1 text-xs font-bold capitalize text-[#818CF8]">
                  {resolvedBooking.status === "accepted"
                    ? t.acceptedBadge
                    : statusLabel(resolvedBooking.status)}
                </span>
              </div>
              <BookingStepTracker status={resolvedBooking.status} />
              <p className="mt-4 text-sm leading-6 text-slate-300">
                {cleanDescription(resolvedBooking.description)}
              </p>
              <PhotoGallery
                altPrefix="Booking photo"
                photos={resolvedBooking.photo_urls}
              />
              {role === "customer" &&
                resolvedBooking.status === "expired" &&
                !resolvedBooking.provider_id && (
                  <div className="mt-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] p-3">
                    <p className="text-xs font-semibold text-amber-100">
                      This unclaimed request expired after 60 minutes.
                    </p>
                    <button
                      className="mt-2.5 w-full rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
                      disabled={busy}
                      onClick={() => onBroadcastBooking?.()}
                      type="button"
                    >
                      Retry Broadcast to Nearby {resolvedBooking.category_name} Pros
                    </button>
                  </div>
                )}
              {role === "customer" &&
                resolvedBooking.delivery_mode === "direct" &&
                ["searching", "bidding"].includes(resolvedBooking.status) &&
                !resolvedBooking.provider_id && (
                  <button
                    className="mt-3 w-full rounded-xl border border-[#6366F1]/35 bg-[#6366F1]/10 px-4 py-2.5 text-xs font-bold text-[#818CF8] hover:bg-[#4F46E5] hover:text-white disabled:opacity-50"
                    disabled={busy}
                    onClick={() => onBroadcastBooking?.()}
                    type="button"
                  >
                    Broadcast to All Nearby {resolvedBooking.category_name} Pros
                  </button>
                )}
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-[#060918]/80 p-3 text-sm">
                <div>
                  <p className="text-xs text-slate-400">
                    {resolvedBooking.pricing_mode === "bidding"
                      ? language === "ur"
                        ? "متوقع بجٹ"
                        : "Expected budget"
                      : language === "ur"
                        ? "وزٹ فیس"
                        : "Visit fee"}
                  </p>
                  <p className="mt-1 font-semibold text-white">
                    {formatPkr(resolvedBooking.offered_price_pkr)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Final quote</p>
                  <p className="mt-1 font-semibold text-[#818CF8]">
                    {resolvedBooking.quoted_price_pkr === null
                      ? "Not quoted"
                      : formatPkr(resolvedBooking.quoted_price_pkr)}
                  </p>
                </div>
              </div>

              {!["completed", "cancelled", "disputed", "expired"].includes(
                resolvedBooking.status,
              ) && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                  {role === "provider" &&
                  !["searching", "bidding"].includes(resolvedBooking.status) ? (
                    <p className="flex-1 text-[11px] leading-4 text-rose-200/80">
                      Commission stays due unless Admin waives; &gt;2 cancels suspends account.
                    </p>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Need to change plans?
                    </span>
                  )}
                  <button
                    className="ms-auto inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition hover:brightness-110 disabled:opacity-50"
                    disabled={busy}
                    onClick={() => onCancelBooking?.()}
                    style={{
                      color: "#FF4D6D",
                      borderColor: "rgba(255, 77, 109, 0.45)",
                      backgroundColor: "rgba(255, 77, 109, 0.12)",
                    }}
                    type="button"
                  >
                    <svg
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                      viewBox="0 0 24 24"
                    >
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                    <span>Cancel booking</span>
                  </button>
                </div>
              )}
            </article>
          </div>

          {role === "customer" &&
            resolvedBooking.status === "completed" &&
            onSubmitReview &&
            onUpdateReview &&
            onDeleteReview && (
              <CustomerBookingReviewCard
                bookingId={resolvedBooking.id}
                busy={busy}
                existingReview={resolvedBooking.my_review ?? null}
                onDeleteReview={onDeleteReview}
                onSubmitReview={onSubmitReview}
                onUpdateReview={onUpdateReview}
              />
            )}

          {role === "provider" &&
            !["searching", "bidding", "expired"].includes(resolvedBooking.status) &&
            resolvedBooking.customer_phone && (
              <article
                className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25"
                data-chat-booking-id={resolvedBooking.id}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-400">Customer unlocked</p>
                    <h3 className="mt-1 font-bold text-white">
                      {resolvedBooking.customer_name}
                    </h3>
                    <p className="mt-1 text-sm font-semibold text-[#818CF8]" dir="ltr">
                      {resolvedBooking.customer_phone}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <a
                      className="rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3.5 py-2 text-center text-xs font-bold text-white"
                      href={`tel:${resolvedBooking.customer_phone}`}
                    >
                      Call Customer
                    </a>
                    {safePhone(resolvedBooking.customer_phone) && (
                      <a
                        className="rounded-lg border border-[#6366F1]/25 px-3.5 py-2 text-center text-xs font-semibold text-[#818CF8]"
                        href={`https://wa.me/${safePhone(resolvedBooking.customer_phone)}`}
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
            resolvedBooking.pricing_mode === "bidding" &&
            resolvedBooking.status === "bidding" && (
              <article className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25">
                <h3 className="font-bold text-white">
                  Provider Offers ({bids.length})
                </h3>
                {bids.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    Waiting for providers to accept or send counter-offers...
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {bids.map((bid) => (
                      <div
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#060918] p-3"
                        key={bid.id}
                      >
                        <div>
                          <p className="text-sm font-bold text-white">
                            {bid.provider_name}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-[#818CF8]">
                            {formatPkr(bid.offered_price_pkr)} · ETA {bid.eta_minutes}m
                          </p>
                          {bid.note && (
                            <p className="mt-1 text-xs text-slate-400">{bid.note}</p>
                          )}
                        </div>
                        <button
                          className="shrink-0 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                          disabled={busy}
                          onClick={() => onAcceptBid?.(bid.id)}
                          type="button"
                        >
                          Accept Offer
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            )}

          {role === "provider" &&
            !["searching", "bidding", "expired"].includes(resolvedBooking.status) &&
            typeof resolvedBooking.pickup_lat === "number" &&
            typeof resolvedBooking.pickup_lng === "number" && (
              <a
                className="block rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3 text-center text-sm font-bold text-white"
                href={`https://www.google.com/maps/dir/?api=1&destination=${resolvedBooking.pickup_lat},${resolvedBooking.pickup_lng}`}
                rel="noreferrer"
                target="_blank"
              >
                Navigate to Customer (Google Maps)
              </a>
            )}
          {role === "customer" &&
            ["accepted", "arrived", "in_progress"].includes(resolvedBooking.status) &&
            typeof resolvedBooking.provider_lat === "number" &&
            typeof resolvedBooking.provider_lng === "number" && (
              <a
                className="block rounded-xl border border-[#6366F1]/35 bg-[#6366F1]/[0.08] px-4 py-3 text-center text-sm font-bold text-[#818CF8]"
                href={`https://www.google.com/maps/search/?api=1&query=${resolvedBooking.provider_lat},${resolvedBooking.provider_lng}`}
                rel="noreferrer"
                target="_blank"
              >
                {t.liveMapLink}
              </a>
            )}

          {role === "customer" && resolvedBooking.provider_id && (
            <article className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs text-slate-500">Your provider</p>
                    <span className="rounded-full bg-[#6366F1]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#818CF8]">
                      {resolvedBooking.status === "accepted"
                        ? t.acceptedBadge
                        : statusLabel(resolvedBooking.status)}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-white">
                    {resolvedBooking.provider_name || "Alyani Provider"}
                  </h3>
                  <div className="mt-1.5">
                    <ProviderRatingSummaryPill
                      averageRating={Number(resolvedBooking.provider_average_rating ?? 0)}
                      totalReviews={Number(resolvedBooking.provider_total_reviews ?? 0)}
                    />
                  </div>
                  {phone && (
                    <p className="mt-1.5 text-sm font-semibold text-[#818CF8]" dir="ltr">
                      {phone}
                    </p>
                  )}
                  <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-[#6366F1]/20 bg-[#6366F1]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#818CF8]">
                    {resolvedBooking.provider_is_verified
                      ? "CNIC Verified"
                      : "Verification pending"}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  {phone && (
                    <a
                      className="rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3.5 py-2.5 text-center text-xs font-bold text-white"
                      href={`tel:${phone}`}
                    >
                      {t.directCall}
                    </a>
                  )}
                  {waPhone && (
                    <a
                      className="rounded-lg border border-[#6366F1]/25 px-3.5 py-2 text-center text-xs font-semibold text-[#818CF8]"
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
            resolvedBooking.quoted_price_pkr !== null &&
            !resolvedBooking.quote_approved && (
              <div className="rounded-2xl border border-amber-200/20 bg-amber-200/[0.06] p-4">
                <p className="text-sm font-semibold text-amber-100">
                  Provider quote: {formatPkr(resolvedBooking.quoted_price_pkr)}
                </p>
                {resolvedBooking.work_notes && (
                  <p className="mt-2 text-sm text-slate-300">
                    {resolvedBooking.work_notes}
                  </p>
                )}
                <button
                  className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
                  disabled={busy}
                  onClick={onApproveQuote}
                  type="button"
                >
                  Approve provider quote
                </button>
              </div>
            )}

          {role === "provider" &&
            ["accepted", "arrived"].includes(resolvedBooking.status) && (
            <form
              className="space-y-3 rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25"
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

          {role === "provider" && resolvedBooking.status === "accepted" && (
            <ActionButton
              disabled={busy}
              onClick={() => onUpdateStatus?.("arrived")}
            >
              Mark arrived
            </ActionButton>
          )}
          {role === "provider" &&
            resolvedBooking.status === "arrived" &&
            (resolvedBooking.pricing_mode !== "fixed_visit" ||
              resolvedBooking.quote_approved) && (
              <ActionButton
                disabled={busy}
                onClick={() => onUpdateStatus?.("in_progress")}
              >
                Start work
              </ActionButton>
            )}
          {role === "provider" &&
            resolvedBooking.status === "arrived" &&
            resolvedBooking.pricing_mode === "fixed_visit" &&
            !resolvedBooking.quote_approved && (
              <Notice kind="warning">
                Wait for the customer to approve your quote before starting work.
              </Notice>
            )}
          {role === "provider" && resolvedBooking.status === "in_progress" && (
            <ActionButton
              disabled={busy}
              onClick={() => onUpdateStatus?.("completed")}
            >
              Mark completed
            </ActionButton>
          )}

          <article className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">{t.chat}</h3>
              {["searching", "bidding"].includes(resolvedBooking.status) && (
                <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                  Phone numbers masked until accepted
                </span>
              )}
            </div>
            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl bg-[#060918] p-3">
              {messages.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Messages with your booking provider appear here.
                </p>
              ) : (
                messages.map((message) => (
                  <div
                    className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                      message.sender_id === userId
                        ? "ms-auto bg-[#6366F1]/10 text-[#E0E7FF]"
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
                      {message.sender_id === userId && message.delivered_at && (
                        <span
                          aria-label={message.seen_at ? "Seen" : "Delivered"}
                          className={`ms-1 font-semibold ${
                            message.seen_at
                              ? "text-[#818CF8] drop-shadow-[0_0_6px_#818CF8]"
                              : "text-slate-400"
                          }`}
                        >
                          {message.seen_at ? "✓✓" : "✓"}
                        </span>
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
                className="rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 text-sm font-bold text-white disabled:opacity-50"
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
              className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#080C21] p-3 text-left transition hover:border-[#818CF8]/40"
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
              <span className="text-xs capitalize text-[#818CF8]">
                {statusLabel(booking.status)}
              </span>
            </button>
          ))}
        </div>
      )}

      {pastCandidates.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Completed &amp; Past Bookings ({pastCandidates.length})
          </h3>
          {pastCandidates.map((booking) => (
            <button
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#080C21] p-3 text-left transition hover:border-[#818CF8]/40"
              key={booking.id}
              onClick={() => onChoose(booking.id)}
              type="button"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-white">
                  {booking.category_name}
                </span>
                <span className="mt-1 block truncate text-xs text-slate-500">
                  {booking.address_text}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-xs capitalize text-[#818CF8]">
                  {statusLabel(booking.status)}
                </span>
                {role === "customer" && booking.status === "completed" && (
                  <span className="mt-0.5 block text-[10px] font-semibold text-[#A78BFA]">
                    {booking.my_review
                      ? `Rated ${booking.my_review.rating}/5 ⭐`
                      : "Tap to Rate"}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

const inputClass =
  "min-h-11 w-full rounded-xl border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#818CF8]/60 focus:ring-2 focus:ring-[#6366F1]/15";

function GlowingSquare() {
  return (
    <div className="glowing-square-stage" aria-hidden="true">
      <div className="glowing-square">
        <div className="glowing-square__core">A</div>
      </div>
    </div>
  );
}

function PhotoPicker({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (photos: string[]) => void;
  value: string[];
}) {
  const [uploadError, setUploadError] = useState("");

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setUploadError("");
    try {
      const resized = await resizePhotos(files, value.length);
      onChange([...value, ...resized]);
    } catch (photoError) {
      setUploadError(
        photoError instanceof Error ? photoError.message : "Could not add these photos.",
      );
    }
  }

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="mb-2 block text-xs font-semibold text-slate-400">
          {label}
        </span>
        <input
          accept="image/*"
          className="block w-full cursor-pointer rounded-xl border border-white/10 bg-[#080C21] p-2 text-xs text-slate-300 file:me-3 file:rounded-full file:border-0 file:bg-[#6366F1]/20 file:px-3 file:py-2 file:font-semibold file:text-[#C7D2FE]"
          disabled={value.length >= MAX_PHOTO_COUNT}
          multiple
          onChange={(event) => {
            void addPhotos(event.target.files);
            event.target.value = "";
          }}
          type="file"
        />
      </label>
      <p className="text-[11px] text-slate-500">
        Photos are resized to JPEG, max 1024px wide · {value.length}/{MAX_PHOTO_COUNT}
      </p>
      {uploadError && (
        <p className="text-xs text-rose-300" role="alert">
          {uploadError}
        </p>
      )}
      {value.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {value.map((photo, index) => (
            <div className="relative aspect-square overflow-hidden rounded-xl border border-white/10" key={`${index}-${photo.length}`}>
              <img
                alt={`Selected photo ${index + 1}`}
                className="h-full w-full object-cover"
                src={photo}
              />
              <button
                aria-label={`Remove photo ${index + 1}`}
                className="absolute right-1 top-1 rounded-full bg-[#060918]/90 px-2 py-1 text-xs font-bold text-white"
                onClick={() => onChange(value.filter((_, item) => item !== index))}
                type="button"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PhotoGallery({
  altPrefix,
  photos,
}: {
  altPrefix: string;
  photos?: string[];
}) {
  if (!photos || photos.length === 0) return null;
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {photos.slice(0, MAX_PHOTO_COUNT).map((photo, index) => (
        <div
          className="aspect-square overflow-hidden rounded-xl border border-white/10 bg-[#080C21]"
          key={`${altPrefix}-${index}-${photo.length}`}
        >
          <img
            alt={`${altPrefix} photo ${index + 1}`}
            className="h-full w-full object-cover"
            src={photo}
          />
        </div>
      ))}
    </div>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="gemini-spark-logo h-9 w-9 rounded-xl font-black text-white">
        A
      </span>
      <span className={compact ? "text-xs font-bold tracking-[0.12em]" : "text-sm font-bold tracking-[0.16em]"}>
        ALYANI <span className="text-[#A78BFA]">SERVICES</span>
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
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#A78BFA]">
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
      className="w-full rounded-xl bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-[#6366F1]/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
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
      className="w-full rounded-xl border border-[#6366F1]/25 bg-[#6366F1]/[0.06] px-4 py-3 text-sm font-bold text-[#818CF8] disabled:opacity-50"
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
  chatDraft,
  chatMessages,
  chatOpen,
  fallbackCity,
  isVerified,
  job,
  language,
  onAccept,
  onChatDraftChange,
  onDecline,
  onSendChat,
  onToggleChat,
  t,
  userId,
}: {
  busy: boolean;
  chatDraft: string;
  chatMessages: Message[];
  chatOpen: boolean;
  fallbackCity: string;
  isVerified: boolean;
  job: AvailableJob;
  language: Language;
  onAccept: (counterOfferPkr?: number) => void;
  onChatDraftChange: (value: string) => void;
  onDecline: () => void;
  onSendChat: (event: React.FormEvent<HTMLFormElement>) => void;
  onToggleChat: () => void;
  t: Record<string, string>;
  userId: string;
}) {
  const [counterOffer, setCounterOffer] = useState("");
  const parsedCounter = Number(counterOffer);
  const hasCounter =
    counterOffer.trim() !== "" &&
    Number.isFinite(parsedCounter) &&
    parsedCounter >= 0;

  const cardBody = (
    <article
      className={
        job.is_direct_request
          ? "rounded-[calc(1rem-1px)] bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4"
          : "rounded-2xl border border-white/10 bg-gradient-to-b from-[#0E142F] to-[#080C21] p-4 shadow-lg shadow-black/25"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <CategoryIconBadge size="sm" slug={job.category_slug ?? ""} />
          <div className="min-w-0">
            <h3 className="font-bold text-white">{job.category_name}</h3>
            <p className="mt-0.5 text-xs text-slate-400">{job.address_text}</p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-[#6366F1]/30 bg-[#6366F1]/15 px-2.5 py-1 text-xs font-bold text-[#818CF8]">
          {formatPkr(job.offered_price_pkr)}
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-[#93C5FD]/25 bg-[#93C5FD]/10 px-2.5 py-0.5 font-semibold text-[#93C5FD]">
          {job.distance_km !== null
            ? `${job.distance_km.toFixed(1)} km away`
            : `City: ${job.city || fallbackCity}`}
        </span>
        {job.is_direct_request && (
          <span className="rounded-full border border-[#A78BFA]/35 bg-[#A78BFA]/15 px-2.5 py-0.5 font-bold text-[#A78BFA]">
            Direct Request
          </span>
        )}
        <span className="rounded-full border border-white/10 bg-[#060918]/75 px-2.5 py-0.5 text-slate-300">
          {job.pricing_mode === "bidding" ? "Bidding" : "Fixed Visit"}
        </span>
        <span className="text-[11px] text-slate-400">
          Phone & exact address unlock after accept
        </span>
      </div>

      <p className="mt-3 text-sm leading-5 text-slate-300">
        {cleanDescription(job.description)}
      </p>
      <PhotoGallery
        altPrefix={`${job.category_name} request`}
        photos={job.photo_urls}
      />

      <div className="mt-4 space-y-2.5">
        <div className="flex gap-2">
          <button
            className="flex-1 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3 text-sm font-bold text-white shadow-md shadow-[#6366F1]/15 transition hover:brightness-110 disabled:opacity-50"
            disabled={busy || !isVerified}
            onClick={() => onAccept()}
            type="button"
          >
            {job.pricing_mode === "bidding"
              ? language === "ur"
                ? `قبول کریں (${formatPkr(job.offered_price_pkr)})`
                : `Accept (${formatPkr(job.offered_price_pkr)})`
              : t.acceptAndOpenMap}
          </button>
          <button
            className="rounded-xl border border-white/10 bg-[#060918]/75 px-3.5 py-3 text-xs font-semibold text-slate-200 transition hover:border-[#818CF8]/40"
            onClick={onToggleChat}
            type="button"
          >
            {chatOpen ? "Hide Chat" : "Chat"}
          </button>
          <button
            className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-3 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-45"
            disabled={busy}
            onClick={onDecline}
            title="Decline this job"
            type="button"
          >
            Decline
          </button>
        </div>

        <div className="flex gap-2">
          <input
            className="min-h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#060918] px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#818CF8]/50"
            min="0"
            onChange={(event) => setCounterOffer(event.target.value)}
            placeholder="Counter-offer PKR (optional)"
            step="50"
            type="number"
            value={counterOffer}
          />
          <button
            className="shrink-0 rounded-xl border border-[#6366F1]/35 bg-[#6366F1]/10 px-3.5 py-2 text-xs font-bold text-[#818CF8] disabled:opacity-40"
            disabled={busy || !isVerified || !hasCounter}
            onClick={() => onAccept(parsedCounter)}
            type="button"
          >
            Send Counter-Offer
          </button>
        </div>
      </div>

      {chatOpen && (
        <div
          className="mt-3 rounded-xl border border-white/10 bg-[#060918]/85 p-3"
          data-chat-booking-id={job.id}
        >
          <p className="mb-2 text-[11px] font-semibold text-amber-200">
            In-App Chat · Phone numbers are blocked until accepted
          </p>
          <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg bg-[#080C21] p-2.5">
            {chatMessages.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-500">
                Ask about job details before accepting.
              </p>
            ) : (
              chatMessages.map((msg) => (
                <div
                  className={`max-w-[85%] rounded-lg px-2.5 py-1.5 text-xs ${
                    msg.sender_id === userId
                      ? "ms-auto bg-[#6366F1]/15 text-[#E0E7FF]"
                      : "bg-white/[0.06] text-slate-200"
                  }`}
                  key={msg.id}
                >
                  {msg.content}
                  {msg.sender_id === userId && msg.delivered_at && (
                    <span
                      aria-label={msg.seen_at ? "Seen" : "Delivered"}
                      className={`ms-1 font-semibold ${
                        msg.seen_at
                          ? "text-[#818CF8] drop-shadow-[0_0_6px_#818CF8]"
                          : "text-slate-400"
                      }`}
                    >
                      {msg.seen_at ? "✓✓" : "✓"}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
          <form className="mt-2 flex gap-2" onSubmit={onSendChat}>
            <input
              className="min-h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#080C21] px-2.5 text-xs text-white outline-none placeholder:text-slate-500"
              onChange={(event) => onChatDraftChange(event.target.value)}
              placeholder={t.message}
              value={chatDraft}
            />
            <button
              className="rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 text-xs font-bold text-white disabled:opacity-40"
              disabled={busy || !chatDraft.trim()}
              type="submit"
            >
              {t.send}
            </button>
          </form>
        </div>
      )}
    </article>
  );

  if (job.is_direct_request) {
    return (
      <div className="alyani-shimmer-card rounded-2xl shadow-xl shadow-black/30">
        {cardBody}
      </div>
    );
  }
  return cardBody;
}

function NotificationEnableCard({
  language,
  onEnable,
  pushState,
}: {
  language: Language;
  onEnable: () => void;
  pushState: PushState;
}) {
  if (pushState === "checking" || pushState === "enabled") {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="mb-4 rounded-2xl border border-[#6366F1]/45 bg-gradient-to-r from-[#818CF8]/[0.12] to-[#080C21] p-4 shadow-lg shadow-[#6366F1]/[0.06]"
      role="status"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-bold text-white">
            {language === "ur"
              ? "فوری اطلاعات فعال کریں"
              : "Enable Instant Notifications"}
          </p>
          <p className="mt-1 text-xs text-slate-300">
            {pushState === "unsupported"
              ? "Web Push notifications are not supported in this browser."
              : pushState === "denied"
                ? "Notifications are blocked in browser settings. Enable them to receive instant booking and chat alerts."
                : pushState === "unavailable"
                  ? "Background push is unavailable because the server has not configured its VAPID public key."
                : language === "ur"
                  ? "نئے کام، قبولیت، اور چیٹ پیغامات کی فوری اطلاع حاصل کریں۔"
                  : "Get instant alerts for new jobs, provider acceptance, counter-offers, and chat messages."}
          </p>
        </div>
        {pushState === "default" && (
          <button
            className="shrink-0 rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2.5 text-xs font-bold text-white"
            onClick={onEnable}
            type="button"
          >
            Enable Notifications
          </button>
        )}
      </div>
    </div>
  );
}

function BookingStepTracker({ status }: { status: string }) {
  const steps = [
    { key: "searching", label: "Searching" },
    { key: "accepted", label: "Accepted" },
    { key: "arrived", label: "Arrived" },
    { key: "in_progress", label: "In Progress" },
    { key: "completed", label: "Done" },
  ];
  const normalized = status === "bidding" ? "searching" : status;
  const activeIndex = steps.findIndex((step) => step.key === normalized);
  if (activeIndex === -1) return null;

  return (
    <div className="mt-4 grid grid-cols-5 gap-1.5">
      {steps.map((step, index) => {
        const reached = index <= activeIndex;
        return (
          <div className="flex flex-col items-center text-center" key={step.key}>
            <div
              className={`h-1.5 w-full rounded-full ${
                reached ? "bg-gradient-to-r from-[#4F46E5] to-[#7C3AED]" : "bg-white/10"
              }`}
            />
            <span
              className={`mt-1.5 text-[10px] font-semibold ${
                reached ? "text-[#818CF8]" : "text-slate-500"
              }`}
            >
              {step.label}
            </span>
          </div>
        );
      })}
    </div>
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
    success: "border-[#6366F1]/20 bg-[#6366F1]/[0.06] text-[#C7D2FE]",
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
