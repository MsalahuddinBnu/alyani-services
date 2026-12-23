"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

function getApiUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configuredUrl) return configuredUrl.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "development") return "http://localhost:3000";
  throw new Error("NEXT_PUBLIC_API_URL must be set to the NestJS API URL.");
}
const sessionSubscribers = new Set<() => void>();

function subscribeToSession(subscriber: () => void) {
  sessionSubscribers.add(subscriber);
  return () => sessionSubscribers.delete(subscriber);
}

function getSessionToken() {
  return typeof window === "undefined"
    ? null
    : window.sessionStorage.getItem("alyani-admin-token");
}

function getSessionPhone() {
  return typeof window === "undefined"
    ? null
    : window.sessionStorage.getItem("alyani-admin-phone");
}

function getServerSessionValue() {
  return null;
}

function notifySessionSubscribers() {
  sessionSubscribers.forEach((subscriber) => subscriber());
}

type AdminCategory = {
  id: number;
  slug: string;
  name_en: string;
  name_ur: string;
  pricing_mode: string;
  base_visit_fee_pkr: number;
  commission_rate_pct: number;
  is_active: boolean;
};

type PendingKyc = {
  id: string;
  user_id: string;
  phone: string | null;
  full_name: string;
  city: string | null;
  category_name: string | null;
  cnic_number: string | null;
  status: string;
  created_at: string;
};

type AdminProvider = {
  user_id: string;
  full_name: string;
  phone: string | null;
  category_ids: number[];
  wallet_balance_pkr: number;
  picked_customers_count: number;
  commission_block_limit_pkr: number | null;
  commission_block_limit_picked_count: number | null;
  commission_block_limit_pkr_override: number | null;
  commission_block_limit_picked_count_override: number | null;
  is_verified: boolean;
  is_locked: boolean;
  is_online: boolean;
};

type CommissionSettings = {
  commission_block_limit_pkr: number | null;
  commission_block_limit_picked_count: number | null;
  flat_lead_fee_pkr: number;
};

type AdminBooking = {
  id: string;
  category_name: string;
  pricing_mode: string;
  status: string;
  address_text: string;
  customer_name: string;
  provider_name: string | null;
  offered_price_pkr: number | null;
  quoted_price_pkr: number | null;
  agreed_price_pkr: number | null;
  created_at: string;
  completed_at: string | null;
};

type AdminNotification = {
  id: string;
  title_en: string;
  body_en: string;
  is_read: boolean;
  created_at: string;
};

type AdminReviewAuditItem = {
  id: string;
  previous_status: string;
  new_status: string;
  reason: string | null;
  created_at: string;
};

type AdminReview = {
  id: string;
  booking_id: string;
  provider_id: string;
  category_name: string;
  booking_city: string | null;
  customer_label: string;
  provider_name: string;
  provider_average_rating: number;
  provider_total_reviews: number;
  rating: number;
  review_text: string | null;
  is_verified: boolean;
  moderation_status: "active" | "hidden" | "reported";
  moderation_reason: string | null;
  moderated_at: string | null;
  created_at: string;
  updated_at: string;
  audit_trail: AdminReviewAuditItem[];
};

type AuthResponse = {
  access_token: string;
  user: { phone: string; full_name: string };
};

type DashboardTab = "kyc" | "pricing" | "providers" | "bookings" | "reviews";
type CategoryEdit = {
  commission_rate_pct: string;
  base_visit_fee_pkr: string;
};
type CommissionSettingsEdit = {
  commission_block_limit_pkr: string;
  commission_block_limit_picked_count: string;
  flat_lead_fee_pkr: string;
};
type ProviderEdit = {
  commission_block_limit_pkr: string;
  commission_block_limit_picked_count: string;
};
type SettlementEdit = {
  amount_pkr: string;
  payment_method: "jazzcash" | "easypaisa";
  payment_reference: string;
};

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
    maximumFractionDigits: 2,
  }).format(amount);
}

function statusPill(active: boolean, activeText: string, inactiveText: string) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${
        active
          ? "border-[#6366F1]/25 bg-[#6366F1]/10 text-[#818CF8]"
          : "border-white/10 bg-white/[0.04] text-slate-400"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          active ? "bg-[#818CF8]" : "bg-slate-500"
        }`}
      />
      {active ? activeText : inactiveText}
    </span>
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

function AdminNotificationCenter({ token }: { token: string }) {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [banner, setBanner] = useState<AdminNotification | null>(null);
  const [error, setError] = useState("");
  const drawerContainerRef = useRef<HTMLDivElement | null>(null);
  const seenIds = useRef(new Set<string>());
  const hasLoaded = useRef(false);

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
    let cancelled = false;
    let running = false;
    const poll = async () => {
      if (running) return;
      running = true;
      try {
        const next = await apiRequest<AdminNotification[]>(
          "/notifications",
          token,
        );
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
                await registration.showNotification(notification.title_en, {
                  body: notification.body_en,
                  tag: notification.id,
                });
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
              : "Could not load notifications.",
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
  }, [token]);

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
          : "Could not mark notification as read.",
      );
    }
  }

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
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not delete notification.",
      );
    }
  }

  async function clearAllNotifications() {
    try {
      await apiRequest("/notifications", token, { method: "DELETE" });
      setNotifications([]);
      setBanner(null);
      setError("");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not clear notifications.",
      );
    }
  }

  const unreadCount = notifications.filter(
    (notification) => !notification.is_read,
  ).length;

  return (
    <>
      <div className="relative" ref={drawerContainerRef}>
        <button
          aria-expanded={isOpen}
          aria-label={`Notifications: ${unreadCount}`}
          className="relative grid h-10 w-10 place-items-center rounded-xl border border-white/10 text-lg text-slate-200 transition hover:border-[#818CF8]/40 hover:text-[#818CF8]"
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
          <section className="absolute right-0 top-12 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#080C21] text-left shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <h2 className="text-sm font-semibold">Notifications</h2>
              {notifications.length > 0 && (
                <button
                  className="rounded-lg border border-rose-400/25 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/15"
                  onClick={() => void clearAllNotifications()}
                  type="button"
                >
                  Clear All
                </button>
              )}
            </div>
            {error && (
              <p className="px-4 py-3 text-xs text-rose-200" role="alert">
                {error}
              </p>
            )}
            {notifications.length === 0 ? (
              <p className="px-4 py-5 text-sm text-slate-400">
                No notifications yet.
              </p>
            ) : (
              <ul className="max-h-80 divide-y divide-white/[0.07] overflow-y-auto">
                {notifications.map((notification) => (
                  <li
                    className={`px-4 py-3 ${notification.is_read ? "opacity-65" : ""}`}
                    key={notification.id}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          {notification.title_en}
                        </p>
                        <p className="mt-1 text-xs leading-5 text-slate-400">
                          {notification.body_en}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {!notification.is_read && (
                          <button
                            className="text-[11px] font-semibold text-[#818CF8]"
                            onClick={() => void markAsRead(notification.id)}
                            type="button"
                          >
                            Mark read
                          </button>
                        )}
                        <button
                          aria-label="Delete notification"
                          className="rounded p-1 text-xs text-slate-400 hover:bg-rose-500/15 hover:text-rose-200"
                          onClick={() => void deleteNotification(notification.id)}
                          title="Delete notification"
                          type="button"
                        >
                          🗑
                        </button>
                      </div>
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
          className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-lg rounded-2xl border border-[#6366F1]/30 bg-[#0E142F] p-4 shadow-xl"
          role="status"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{banner.title_en}</p>
              <p className="mt-1 text-xs leading-5 text-slate-300">
                {banner.body_en}
              </p>
            </div>
            <button
              aria-label="Dismiss notification"
              className="text-xs text-[#818CF8]"
              onClick={() => setBanner(null)}
              type="button"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function Home() {
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("Alyani Admin");
  const [otp, setOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const token = useSyncExternalStore(
    subscribeToSession,
    getSessionToken,
    getServerSessionValue,
  );
  const signedInPhone = useSyncExternalStore(
    subscribeToSession,
    getSessionPhone,
    getServerSessionValue,
  );
  const [reloadVersion, setReloadVersion] = useState(0);
  const [activeTab, setActiveTab] = useState<DashboardTab>("kyc");
  const [devAuthBypassAvailable, setDevAuthBypassAvailable] = useState(false);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [commissionSettingsEdit, setCommissionSettingsEdit] =
    useState<CommissionSettingsEdit | null>(null);
  const [pendingKyc, setPendingKyc] = useState<PendingKyc[]>([]);
  const [providers, setProviders] = useState<AdminProvider[]>([]);
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<
    "all" | "reported" | "active" | "hidden"
  >("all");
  const [reviewReasonEdits, setReviewReasonEdits] = useState<
    Record<string, string>
  >({});
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>([]);
  const [bookingStatusFilter, setBookingStatusFilter] = useState<
    "all" | "searching" | "accepted" | "completed" | "cancelled"
  >("all");
  const [categoryEdits, setCategoryEdits] = useState<
    Record<number, CategoryEdit>
  >({});
  const [providerEdits, setProviderEdits] = useState<
    Record<string, ProviderEdit>
  >({});
  const [providerSkillEdits, setProviderSkillEdits] = useState<
    Record<string, number[]>
  >({});
  const [editingProviderSkills, setEditingProviderSkills] = useState<
    Record<string, boolean>
  >({});
  const [settlementEdits, setSettlementEdits] = useState<
    Record<string, SettlementEdit>
  >({});
  const [busy, setBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const signOut = useCallback(() => {
    window.sessionStorage.removeItem("alyani-admin-token");
    window.sessionStorage.removeItem("alyani-admin-phone");
    notifySessionSubscribers();
    setCategories([]);
    setCommissionSettingsEdit(null);
    setPendingKyc([]);
    setProviders([]);
    setProviderSkillEdits({});
    setEditingProviderSkills({});
    setBookings([]);
    setReviews([]);
    setNotice("");
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch((registrationError) => {
      console.error("Admin service worker registration failed.", registrationError);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiRequest<{ dev_auth_bypass: boolean }>("/auth/options")
      .then((options) => {
        if (!cancelled) setDevAuthBypassAvailable(options.dev_auth_bypass);
      })
      .catch((optionsError: unknown) => {
        console.error("Could not load authentication options.", optionsError);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const refresh = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingData(true);
      setError("");
      try {
        const [
          nextCategories,
          nextKyc,
          nextProviders,
          nextBookings,
          nextReviews,
          nextCommissionSettings,
        ] = await Promise.all([
          apiRequest<AdminCategory[]>("/admin/categories", token),
          apiRequest<PendingKyc[]>("/admin/kyc/pending", token),
          apiRequest<AdminProvider[]>("/admin/providers", token),
          apiRequest<AdminBooking[]>("/admin/bookings", token),
          apiRequest<AdminReview[]>("/admin/reviews", token),
          apiRequest<CommissionSettings>("/admin/commission-settings", token),
        ]);
        if (cancelled) return;
        setCategories(nextCategories);
        setCommissionSettingsEdit({
          commission_block_limit_pkr:
            nextCommissionSettings.commission_block_limit_pkr?.toString() ?? "",
          commission_block_limit_picked_count:
            nextCommissionSettings.commission_block_limit_picked_count?.toString() ??
            "",
          flat_lead_fee_pkr: String(nextCommissionSettings.flat_lead_fee_pkr),
        });
        setPendingKyc(nextKyc);
        setProviders(nextProviders);
        setProviderSkillEdits(
          Object.fromEntries(
            nextProviders.map((provider) => [
              provider.user_id,
              provider.category_ids,
            ]),
          ),
        );
        setBookings(nextBookings);
        setReviews(nextReviews);
        setCategoryEdits(
          Object.fromEntries(
            nextCategories.map((category) => [
              category.id,
              {
                commission_rate_pct: String(category.commission_rate_pct),
                base_visit_fee_pkr: String(category.base_visit_fee_pkr),
              },
            ]),
          ),
        );
        setProviderEdits(
          Object.fromEntries(
            nextProviders.map((provider) => [
              provider.user_id,
              {
                commission_block_limit_pkr:
                  provider.commission_block_limit_pkr_override?.toString() ??
                  "",
                commission_block_limit_picked_count:
                  provider.commission_block_limit_picked_count_override?.toString() ??
                  "",
              },
            ]),
          ),
        );
        setSettlementEdits((current) =>
          Object.fromEntries(
            nextProviders.map((provider) => [
              provider.user_id,
              current[provider.user_id] ?? {
                amount_pkr: "",
                payment_method: "jazzcash",
                payment_reference: "",
              },
            ]),
          ),
        );
      } catch (requestError) {
        if (cancelled) return;
        const message =
          requestError instanceof Error
            ? requestError.message
            : "Could not load admin data.";
        setError(message);
        if (message.includes("Unauthorized") || message.includes("401")) {
          signOut();
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };
    void refresh();
    return () => {
      cancelled = true;
    };
  }, [token, reloadVersion, signOut]);

  useEffect(() => {
    if (!token || activeTab !== "bookings") return;
    let cancelled = false;
    let running = false;
    const refreshBookings = async () => {
      if (running) return;
      running = true;
      try {
        const nextBookings = await apiRequest<AdminBooking[]>(
          "/admin/bookings",
          token,
        );
        if (!cancelled) setBookings(nextBookings);
      } catch (requestError) {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not refresh live bookings.",
          );
        }
      } finally {
        running = false;
      }
    };
    void refreshBookings();
    const timer = window.setInterval(() => void refreshBookings(), 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeTab, token]);

  function saveSession(response: AuthResponse) {
    window.sessionStorage.setItem("alyani-admin-token", response.access_token);
    window.sessionStorage.setItem("alyani-admin-phone", response.user.phone);
    notifySessionSubscribers();
    setError("");
    setNotice("Admin session started.");
    setReloadVersion((version) => version + 1);
  }

  async function sendOtp() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await apiRequest<{ message: string }>("/auth/request-otp", undefined, {
        method: "POST",
        body: JSON.stringify({ phone: phone.trim(), role: "admin" }),
      });
      setOtpRequested(true);
      setNotice(result.message);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "OTP request failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(
    code: string,
    loginPhone = phone.trim(),
    askForNotificationPermission = true,
  ) {
    if (askForNotificationPermission) {
      await requestNotificationPermission();
    }
    const result = await apiRequest<AuthResponse>("/auth/verify-otp", undefined, {
      method: "POST",
      body: JSON.stringify({
        phone: loginPhone,
        otp: code,
        role: "admin",
        full_name: fullName.trim(),
      }),
    });
    saveSession(result);
  }

  async function quickDevLogin() {
    if (!devAuthBypassAvailable) {
      setError("Development authentication is not enabled.");
      return;
    }
    const devPhone =
      phone.trim() || process.env.NEXT_PUBLIC_DEV_ADMIN_PHONE?.trim() || "";
    if (!devPhone) {
      setError("Enter your provisioned admin phone number first.");
      return;
    }
    const permissionRequest = requestNotificationPermission();
    setPhone(devPhone);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await permissionRequest;
      await apiRequest("/auth/request-otp", undefined, {
        method: "POST",
        body: JSON.stringify({ phone: devPhone, role: "admin" }),
      });
      await verifyOtp("123456", devPhone, false);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Quick admin login failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Action failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function reviewKyc(recordId: string, decision: "approve" | "reject") {
    await runAction(async () => {
      await apiRequest(
        `/admin/kyc/${recordId}/review`,
        token ?? undefined,
        {
          method: "PATCH",
          body: JSON.stringify({ decision }),
        },
      );
      setReloadVersion((version) => version + 1);
    }, decision === "approve" ? "KYC approved." : "KYC rejected.");
  }

  async function saveCategory(categoryId: number) {
    const edit = categoryEdits[categoryId];
    if (!edit) return;
    await runAction(async () => {
      await apiRequest(
        `/admin/categories/${categoryId}/commission`,
        token ?? undefined,
        {
          method: "PATCH",
          body: JSON.stringify({
            commission_rate_pct: Number(edit.commission_rate_pct),
            base_visit_fee_pkr: Number(edit.base_visit_fee_pkr),
          }),
        },
      );
      setReloadVersion((version) => version + 1);
    }, "Category pricing saved for newly accepted bookings.");
  }

  async function saveCommissionSettings() {
    const edit = commissionSettingsEdit;
    if (!edit) return;
    await runAction(async () => {
      await apiRequest("/admin/commission-settings", token ?? undefined, {
        method: "PATCH",
        body: JSON.stringify({
          commission_block_limit_pkr:
            edit.commission_block_limit_pkr.trim() === ""
              ? null
              : Number(edit.commission_block_limit_pkr),
          commission_block_limit_picked_count:
            edit.commission_block_limit_picked_count.trim() === ""
              ? null
              : Number(edit.commission_block_limit_picked_count),
          flat_lead_fee_pkr: Number(edit.flat_lead_fee_pkr),
        }),
      });
      setReloadVersion((version) => version + 1);
    }, "Global commission limits and lead fee saved.");
  }

  async function saveProviderCommissionLimits(providerId: string) {
    const edit = providerEdits[providerId];
    if (!edit) return;
    await runAction(async () => {
      await apiRequest(
        `/admin/providers/${providerId}/commission-limits`,
        token ?? undefined,
        {
          method: "PATCH",
          body: JSON.stringify({
            commission_block_limit_pkr:
              edit.commission_block_limit_pkr.trim() === ""
                ? null
                : Number(edit.commission_block_limit_pkr),
            commission_block_limit_picked_count:
              edit.commission_block_limit_picked_count.trim() === ""
                ? null
                : Number(edit.commission_block_limit_picked_count),
          }),
        },
      );
      setReloadVersion((version) => version + 1);
    }, "Provider commission limits saved.");
  }

  async function toggleProviderLock(provider: AdminProvider) {
    await runAction(async () => {
      await apiRequest(
        `/admin/providers/${provider.user_id}/lock`,
        token ?? undefined,
        {
          method: "PATCH",
          body: JSON.stringify({ is_locked: !provider.is_locked }),
        },
      );
      setReloadVersion((version) => version + 1);
    }, provider.is_locked ? "Provider unlocked." : "Provider locked.");
  }

  async function saveProviderSkills(providerId: string) {
    const categoryIds = providerSkillEdits[providerId];
    if (!categoryIds) return;
    await runAction(async () => {
      await apiRequest(
        `/admin/providers/${providerId}/skills`,
        token ?? undefined,
        {
          method: "PATCH",
          body: JSON.stringify({ category_ids: categoryIds }),
        },
      );
      setReloadVersion((version) => version + 1);
      setEditingProviderSkills((current) => ({
        ...current,
        [providerId]: false,
      }));
    }, "Provider service skills saved by admin.");
  }

  async function deleteBookings(bookingIds: string[]) {
    if (bookingIds.length === 0 || !token) return;
    if (
      !window.confirm(
        `Delete ${bookingIds.length} selected booking${bookingIds.length === 1 ? "" : "s"}? Financially recorded bookings are protected.`,
      )
    ) {
      return;
    }

    await runAction(async () => {
      await apiRequest<{ success: true; deleted_count: number }>(
        "/admin/bookings/delete",
        token,
        {
          method: "POST",
          body: JSON.stringify({ booking_ids: bookingIds }),
        },
      );
      setBookings((current) =>
        current.filter((booking) => !bookingIds.includes(booking.id)),
      );
      setSelectedBookingIds((current) =>
        current.filter((id) => !bookingIds.includes(id)),
      );
      setReloadVersion((version) => version + 1);
    }, `${bookingIds.length} booking${bookingIds.length === 1 ? "" : "s"} deleted.`);
  }

  async function moderateReview(
    reviewId: string,
    status: "active" | "hidden",
  ) {
    if (!token) return;
    const reason = reviewReasonEdits[reviewId]?.trim();
    await runAction(async () => {
      await apiRequest(`/admin/reviews/${reviewId}/moderation`, token, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          ...(reason ? { reason } : {}),
        }),
      });
      setReloadVersion((version) => version + 1);
    }, status === "hidden" ? "Review hidden and provider rating recalculated." : "Review restored and provider rating recalculated.");
  }

  async function settleProvider(providerId: string) {
    const settlement = settlementEdits[providerId];
    if (!settlement) return;
    await runAction(async () => {
      await apiRequest(
        `/admin/providers/${providerId}/settle`,
        token ?? undefined,
        {
          method: "POST",
          body: JSON.stringify({
            amount_pkr: Number(settlement.amount_pkr),
            payment_method: settlement.payment_method,
            payment_reference: settlement.payment_reference.trim(),
          }),
        },
      );
      setReloadVersion((version) => version + 1);
    }, "Settlement recorded and wallet refreshed.");
  }

  async function settleAndUnlockProvider(provider: AdminProvider) {
    const settlement = settlementEdits[provider.user_id];
    if (!settlement) return;
    await runAction(async () => {
      await apiRequest(
        `/admin/providers/${provider.user_id}/settle-and-unlock`,
        token ?? undefined,
        {
          method: "POST",
          body: JSON.stringify({
            amount_pkr: Number(settlement.amount_pkr),
            payment_method: settlement.payment_method,
            payment_reference: settlement.payment_reference.trim(),
          }),
        },
      );
      setReloadVersion((version) => version + 1);
    }, "Full payment recorded; provider unlocked and picked count reset.");
  }

  if (!token) {
    return (
      <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#060918] px-5 py-12 text-white">
        <div className="pointer-events-none absolute -left-40 top-[-10rem] h-[28rem] w-[28rem] rounded-full bg-[#6366F1]/10 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-48 right-[-8rem] h-[32rem] w-[32rem] rounded-full bg-cyan-500/10 blur-[120px]" />
        <section className="relative w-full max-w-[460px] rounded-3xl border border-white/10 bg-[#0E142F]/90 p-8 shadow-2xl shadow-black/30 sm:p-10">
          <div className="mb-9 flex items-center gap-3">
            <div className="gemini-spark-logo h-12 w-12 rounded-2xl text-lg font-black text-white">
              A
            </div>
            <div>
              <p className="text-sm font-bold tracking-[0.2em] text-white">
                ALYANI <span className="text-[#818CF8]">SERVICES</span>
              </p>
              <p className="mt-1 text-xs text-slate-400">Admin control panel</p>
            </div>
          </div>
          <div className="mb-7">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#818CF8]">
              Secure access
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
            <p className="mt-2 text-sm leading-6 text-slate-400">
              Trusted home services in Pakistan. Sign in to manage provider operations.
            </p>
          </div>
          <div className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Phone number
              </span>
              <input
                autoComplete="tel"
                className="w-full rounded-xl border border-white/10 bg-[#060918] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-[#6366F1]/60 focus:ring-2 focus:ring-[#6366F1]/15"
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+923001234567"
                value={phone}
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">
                Name
              </span>
              <input
                autoComplete="name"
                className="w-full rounded-xl border border-white/10 bg-[#060918] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-[#6366F1]/60 focus:ring-2 focus:ring-[#6366F1]/15"
                onChange={(event) => setFullName(event.target.value)}
                value={fullName}
              />
            </label>
            <div className="flex gap-3">
              <label className="block min-w-0 flex-1">
                <span className="mb-2 block text-sm font-medium text-slate-300">
                  One-time password
                </span>
                <input
                  autoComplete="one-time-code"
                  className="w-full rounded-xl border border-white/10 bg-[#060918] px-4 py-3 text-sm tracking-[0.25em] text-white outline-none transition placeholder:tracking-normal placeholder:text-slate-600 focus:border-[#6366F1]/60 focus:ring-2 focus:ring-[#6366F1]/15"
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) => setOtp(event.target.value)}
                  placeholder="••••••"
                  value={otp}
                />
              </label>
              <button
                className="mt-[30px] shrink-0 rounded-xl border border-white/10 px-4 text-xs font-semibold text-slate-300 transition hover:border-[#818CF8]/40 hover:text-[#818CF8] disabled:opacity-50"
                disabled={busy || !phone.trim()}
                onClick={sendOtp}
                type="button"
              >
                Send OTP
              </button>
            </div>
            <button
              className="w-full rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#6366F1]/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy || !otpRequested || otp.length !== 6}
              onClick={() =>
                void runAction(
                  () => verifyOtp(otp),
                  "Admin session started.",
                )
              }
              type="button"
            >
              {busy ? "Signing in..." : "Sign in"}
            </button>
            {devAuthBypassAvailable && (
              <>
                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-white/[0.08]" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-[#080C21] px-3 text-[11px] uppercase tracking-[0.18em] text-slate-600">
                      Development
                    </span>
                  </div>
                </div>
                <button
                  className="w-full rounded-xl border border-[#6366F1]/25 bg-[#6366F1]/[0.06] px-4 py-3 text-sm font-semibold text-[#818CF8] transition hover:bg-[#6366F1]/[0.12] disabled:opacity-50"
                  disabled={busy}
                  onClick={quickDevLogin}
                  type="button"
                >
                  Quick Dev Admin Login
                </button>
                <p className="text-center text-xs leading-5 text-slate-500">
                  Dev OTP is <span className="font-semibold text-slate-300">123456</span>.
                  The phone must already be provisioned as an admin.
                </p>
              </>
            )}
            {error && (
              <p
                className="rounded-xl border border-rose-400/20 bg-rose-400/[0.07] px-4 py-3 text-sm leading-5 text-rose-200"
                role="alert"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                className="rounded-xl border border-[#6366F1]/20 bg-[#6366F1]/[0.06] px-4 py-3 text-sm text-[#C7D2FE]"
                role="status"
              >
                {notice}
              </p>
            )}
          </div>
        </section>
      </main>
    );
  }

  const tabs: { id: DashboardTab; label: string; count: number }[] = [
    { id: "kyc", label: "KYC approvals", count: pendingKyc.length },
    { id: "pricing", label: "Commission & pricing", count: categories.length },
    { id: "providers", label: "Providers & wallets", count: providers.length },
    { id: "bookings", label: "Live Bookings", count: bookings.length },
    { id: "reviews", label: "Reviews Moderation", count: reviews.length },
  ];
  const visibleReviews =
    reviewStatusFilter === "all"
      ? reviews
      : reviews.filter((review) => review.moderation_status === reviewStatusFilter);
  const visibleBookings =
    bookingStatusFilter === "all"
      ? bookings
      : bookings.filter((booking) => booking.status === bookingStatusFilter);
  const allVisibleBookingsSelected =
    visibleBookings.length > 0 &&
    visibleBookings.every((booking) => selectedBookingIds.includes(booking.id));

  return (
    <main className="min-h-screen bg-[#060918] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(99,102,241,0.10),transparent_35%)]" />
      <div className="relative mx-auto max-w-[1440px] px-4 py-6 sm:px-7 lg:px-10">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-5 border-b border-white/[0.08] pb-6">
          <div className="flex items-center gap-3">
            <div className="gemini-spark-logo h-11 w-11 rounded-2xl font-black text-white">
              A
            </div>
            <div>
              <p className="text-sm font-bold tracking-[0.18em]">
                ALYANI <span className="text-[#A78BFA]">SERVICES</span>
              </p>
              <p className="mt-1 text-xs text-slate-500">Operations dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-slate-500">Signed in as admin</p>
              <p className="mt-1 text-sm font-medium text-slate-200">
                {signedInPhone}
              </p>
            </div>
            <AdminNotificationCenter key={token} token={token} />
            <button
              className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-rose-300/30 hover:text-rose-200"
              onClick={signOut}
              type="button"
            >
              Sign out
            </button>
          </div>
        </header>

        <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Pending KYC", value: pendingKyc.length, tint: "teal" },
            { label: "Service categories", value: categories.length, tint: "blue" },
            { label: "Registered providers", value: providers.length, tint: "violet" },
            { label: "Live bookings", value: bookings.length, tint: "teal" },
          ].map((stat) => (
            <div
              className="rounded-2xl border border-white/[0.08] bg-[#0E142F]/85 p-5"
              key={stat.label}
            >
              <p className="text-sm text-slate-400">{stat.label}</p>
              <p
                className={`mt-3 text-3xl font-semibold tracking-tight ${
                  stat.tint === "teal"
                    ? "text-[#818CF8]"
                    : stat.tint === "blue"
                      ? "text-sky-300"
                      : "text-violet-300"
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        <nav className="mb-6 flex gap-2 overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#0E142F]/80 p-2">
          {tabs.map((tab) => (
            <button
              aria-current={activeTab === tab.id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] text-white"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
              }`}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              type="button"
            >
              {tab.label}
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ${
                  activeTab === tab.id
                    ? "bg-white/20 text-white"
                    : "bg-white/[0.07] text-slate-400"
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
          <button
            className="ml-auto shrink-0 rounded-xl px-4 py-3 text-sm font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-[#818CF8] disabled:opacity-50"
            disabled={loadingData}
            onClick={() => setReloadVersion((version) => version + 1)}
            type="button"
          >
            {loadingData ? "Refreshing..." : "Refresh"}
          </button>
        </nav>

        {error && (
          <div
            className="mb-5 flex items-start justify-between gap-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] px-4 py-3 text-sm text-rose-200"
            role="alert"
          >
            <span>{error}</span>
            {error.includes("401") || error.includes("Unauthorized") ? (
              <button
                className="shrink-0 underline underline-offset-4"
                onClick={signOut}
                type="button"
              >
                Sign in again
              </button>
            ) : null}
          </div>
        )}
        {notice && (
          <div
            className="mb-5 rounded-xl border border-[#6366F1]/20 bg-[#6366F1]/[0.06] px-4 py-3 text-sm text-[#C7D2FE]"
            role="status"
          >
            {notice}
          </div>
        )}

        {loadingData ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E142F]/80 p-12 text-center text-sm text-slate-400">
            Loading admin data...
          </div>
        ) : (
          <>
            {activeTab === "kyc" && (
              <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E142F]/85">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-7">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#818CF8]">
                      Identity review
                    </p>
                    <h1 className="mt-2 text-xl font-semibold">Pending KYC approvals</h1>
                  </div>
                  <p className="text-sm text-slate-500">
                    Review provider identity documents before activation.
                  </p>
                </div>
                {pendingKyc.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="text-base font-medium text-slate-300">
                      No pending KYC applications
                    </p>
                    <p className="mt-2 text-sm text-slate-500">
                      New submissions will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-sm">
                      <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-6 py-4 font-medium">Provider</th>
                          <th className="px-6 py-4 font-medium">City / service</th>
                          <th className="px-6 py-4 font-medium">CNIC</th>
                          <th className="px-6 py-4 font-medium">Submitted</th>
                          <th className="px-6 py-4 text-right font-medium">Decision</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {pendingKyc.map((record) => (
                          <tr className="hover:bg-white/[0.02]" key={record.id}>
                            <td className="px-6 py-4">
                              <p className="font-medium text-slate-100">
                                {record.full_name}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {record.phone ?? "Phone not submitted"}
                              </p>
                            </td>
                            <td className="px-6 py-4 text-slate-300">
                              <p>{record.city ?? "City not provided"}</p>
                              <p className="mt-1 text-xs text-slate-500">
                                {record.category_name ?? "Service not selected"}
                              </p>
                            </td>
                            <td className="px-6 py-4 font-mono text-slate-300">
                              {record.cnic_number || "Not provided"}
                            </td>
                            <td className="px-6 py-4 text-slate-400">
                              {new Date(record.created_at).toLocaleDateString()}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex justify-end gap-2">
                                <button
                                  className="rounded-lg border border-rose-300/20 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-300/10 disabled:opacity-50"
                                  disabled={busy}
                                  onClick={() => void reviewKyc(record.id, "reject")}
                                  type="button"
                                >
                                  Reject
                                </button>
                                <button
                                  className="rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                                  disabled={busy}
                                  onClick={() => void reviewKyc(record.id, "approve")}
                                  type="button"
                                >
                                  Approve
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {activeTab === "pricing" && (
              <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E142F]/85">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-7">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#818CF8]">
                      Business controls
                    </p>
                    <h1 className="mt-2 text-xl font-semibold">
                      Commission & pricing
                    </h1>
                  </div>
                  <p className="text-sm text-slate-500">
                    Category rates are charged when a provider accepts a request.
                  </p>
                </div>
                <div className="m-4 grid gap-4 rounded-2xl border border-[#6366F1]/15 bg-[#6366F1]/[0.04] p-5 sm:m-6 sm:grid-cols-2 lg:grid-cols-4">
                  <label>
                    <span className="mb-2 block text-xs font-medium text-slate-400">
                      Global unpaid commission limit (PKR)
                    </span>
                    <input
                      className="w-full rounded-xl border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                      min="0.01"
                      onChange={(event) =>
                        setCommissionSettingsEdit((current) =>
                          current
                            ? {
                                ...current,
                                commission_block_limit_pkr: event.target.value,
                              }
                            : current,
                        )
                      }
                      placeholder="Disabled"
                      step="0.01"
                      type="number"
                      value={commissionSettingsEdit?.commission_block_limit_pkr ?? ""}
                    />
                  </label>
                  <label>
                    <span className="mb-2 block text-xs font-medium text-slate-400">
                      Global picked-customer limit
                    </span>
                    <input
                      className="w-full rounded-xl border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                      min="1"
                      onChange={(event) =>
                        setCommissionSettingsEdit((current) =>
                          current
                            ? {
                                ...current,
                                commission_block_limit_picked_count:
                                  event.target.value,
                              }
                            : current,
                        )
                      }
                      placeholder="Disabled"
                      step="1"
                      type="number"
                      value={
                        commissionSettingsEdit?.commission_block_limit_picked_count ??
                        ""
                      }
                    />
                  </label>
                  <label>
                    <span className="mb-2 block text-xs font-medium text-slate-400">
                      Flat lead fee when request amount is 0 (PKR)
                    </span>
                    <input
                      className="w-full rounded-xl border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                      min="0"
                      onChange={(event) =>
                        setCommissionSettingsEdit((current) =>
                          current
                            ? {
                                ...current,
                                flat_lead_fee_pkr: event.target.value,
                              }
                            : current,
                        )
                      }
                      step="0.01"
                      type="number"
                      value={commissionSettingsEdit?.flat_lead_fee_pkr ?? ""}
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      className="w-full rounded-xl bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                      disabled={busy || !commissionSettingsEdit}
                      onClick={() => void saveCommissionSettings()}
                      type="button"
                    >
                      Save global rules
                    </button>
                  </div>
                  <p className="text-xs leading-5 text-slate-500 sm:col-span-2 lg:col-span-4">
                    Leave a limit empty to disable it. Either configured limit
                    suspends a provider when reached. Providers may override
                    these defaults below.
                  </p>
                </div>
                <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-2">
                  {categories.map((category) => {
                    const edit = categoryEdits[category.id];
                    return (
                      <article
                        className="rounded-2xl border border-white/[0.08] bg-[#060918]/60 p-5"
                        key={category.id}
                      >
                        <div className="mb-5 flex items-start justify-between gap-3">
                          <div>
                            <h2 className="font-semibold text-slate-100">
                              {category.name_en}
                            </h2>
                            <p className="mt-1 text-xs text-slate-500">
                              {category.slug} · {category.pricing_mode}
                            </p>
                          </div>
                          {statusPill(category.is_active, "Active", "Inactive")}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label>
                            <span className="mb-2 block text-xs font-medium text-slate-400">
                              Commission rate (%)
                            </span>
                            <input
                              className="w-full rounded-xl border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                              max="100"
                              min="0"
                              onChange={(event) =>
                                setCategoryEdits((current) => ({
                                  ...current,
                                  [category.id]: {
                                    ...current[category.id],
                                    commission_rate_pct: event.target.value,
                                  },
                                }))
                              }
                              step="0.01"
                              type="number"
                              value={edit?.commission_rate_pct ?? ""}
                            />
                          </label>
                          <label>
                            <span className="mb-2 block text-xs font-medium text-slate-400">
                              Base visit fee (PKR)
                            </span>
                            <input
                              className="w-full rounded-xl border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                              min="0"
                              onChange={(event) =>
                                setCategoryEdits((current) => ({
                                  ...current,
                                  [category.id]: {
                                    ...current[category.id],
                                    base_visit_fee_pkr: event.target.value,
                                  },
                                }))
                              }
                              step="0.01"
                              type="number"
                              value={edit?.base_visit_fee_pkr ?? ""}
                            />
                          </label>
                        </div>
                        <div className="mt-5 flex items-center justify-between">
                          <p className="text-xs text-slate-500">
                            Urdu: {category.name_ur}
                          </p>
                          <button
                            className="rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-4 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                            disabled={busy || !edit}
                            onClick={() => void saveCategory(category.id)}
                            type="button"
                          >
                            Save changes
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {categories.length === 0 && (
                  <p className="px-6 py-12 text-center text-sm text-slate-500">
                    No service categories found.
                  </p>
                )}
              </section>
            )}

            {activeTab === "bookings" && (
              <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E142F]/90">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-7">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
                      Operations monitor
                    </p>
                    <h1 className="mt-2 text-xl font-semibold">Live Bookings</h1>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-500">
                      Refreshes every 4 seconds · latest 100
                    </span>
                    <button
                      className="rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      disabled={selectedBookingIds.length === 0 || busy}
                      onClick={() => void deleteBookings(selectedBookingIds)}
                      type="button"
                    >
                      Delete Selected ({selectedBookingIds.length})
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 border-b border-white/[0.06] px-5 py-3 sm:px-7">
                  {(
                    ["all", "searching", "accepted", "completed", "cancelled"] as const
                  ).map((status) => (
                    <button
                      aria-pressed={bookingStatusFilter === status}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                        bookingStatusFilter === status
                          ? "border-[#818CF8]/50 bg-[#6366F1]/20 text-[#C7D2FE]"
                          : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                      }`}
                      key={status}
                      onClick={() => setBookingStatusFilter(status)}
                      type="button"
                    >
                      {status === "all" ? "All" : status}
                    </button>
                  ))}
                </div>
                {visibleBookings.length === 0 ? (
                  <p className="px-6 py-12 text-center text-sm text-slate-500">
                    No bookings found for this filter.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1180px] text-left text-sm">
                      <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-4">
                            <input
                              aria-label="Select all visible bookings"
                              checked={allVisibleBookingsSelected}
                              onChange={(event) => {
                                const visibleIds = visibleBookings.map(
                                  (booking) => booking.id,
                                );
                                setSelectedBookingIds((current) =>
                                  event.target.checked
                                    ? Array.from(new Set([...current, ...visibleIds]))
                                    : current.filter((id) => !visibleIds.includes(id)),
                                );
                              }}
                              type="checkbox"
                            />
                          </th>
                          <th className="px-5 py-4 font-medium">Booking</th>
                          <th className="px-5 py-4 font-medium">Customer / provider</th>
                          <th className="px-5 py-4 font-medium">Service</th>
                          <th className="px-5 py-4 font-medium">Status</th>
                          <th className="px-5 py-4 text-right font-medium">Budget</th>
                          <th className="px-5 py-4 text-right font-medium">Quote</th>
                          <th className="px-5 py-4 text-right font-medium">Agreed</th>
                          <th className="px-5 py-4 font-medium">Created</th>
                          <th className="px-5 py-4 font-medium">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {visibleBookings.map((booking) => (
                          <tr className="align-top hover:bg-white/[0.02]" key={booking.id}>
                            <td className="px-4 py-4">
                              <input
                                aria-label={`Select booking ${booking.id.slice(0, 8)}`}
                                checked={selectedBookingIds.includes(booking.id)}
                                onChange={(event) =>
                                  setSelectedBookingIds((current) =>
                                    event.target.checked
                                      ? [...current, booking.id]
                                      : current.filter((id) => id !== booking.id),
                                  )
                                }
                                type="checkbox"
                              />
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-mono text-xs text-slate-300">
                                {booking.id.slice(0, 8)}
                              </p>
                              <p className="mt-1 max-w-48 truncate text-xs text-slate-500" title={booking.address_text}>
                                {booking.address_text}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-medium text-slate-200">
                                {booking.customer_name}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {booking.provider_name ?? "Unassigned"}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="font-medium text-slate-200">
                                {booking.category_name}
                              </p>
                              <p className="mt-1 text-xs capitalize text-slate-500">
                                {booking.pricing_mode.replaceAll("_", " ")}
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <span className="inline-flex rounded-full border border-[#6366F1]/20 bg-[#6366F1]/[0.06] px-2.5 py-1 text-xs capitalize text-[#818CF8]">
                                {booking.status.replaceAll("_", " ")}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-right text-slate-300">
                              {booking.offered_price_pkr === null
                                ? "—"
                                : formatPkr(booking.offered_price_pkr)}
                            </td>
                            <td className="px-5 py-4 text-right text-slate-300">
                              {booking.quoted_price_pkr === null
                                ? "—"
                                : formatPkr(booking.quoted_price_pkr)}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-[#818CF8]">
                              {booking.agreed_price_pkr === null
                                ? "—"
                                : formatPkr(booking.agreed_price_pkr)}
                            </td>
                            <td className="px-5 py-4 text-xs text-slate-500">
                              {new Date(booking.created_at).toLocaleString()}
                            </td>
                            <td className="px-5 py-4">
                              <button
                                aria-label={`Delete booking ${booking.id.slice(0, 8)}`}
                                className="rounded-lg border border-rose-400/25 px-3 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/15 disabled:opacity-40"
                                disabled={busy}
                                onClick={() => void deleteBookings([booking.id])}
                                type="button"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {activeTab === "providers" && (
              <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E142F]/85">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-7">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#818CF8]">
                      Provider accounts
                    </p>
                    <h1 className="mt-2 text-xl font-semibold">
                      Providers & wallets
                    </h1>
                  </div>
                  <p className="text-sm text-slate-500">
                    Review outstanding commission, set provider overrides, record
                    payment, then explicitly unblock accounts.
                  </p>
                </div>
                {providers.length === 0 ? (
                  <div className="px-6 py-16 text-center">
                    <p className="text-base font-medium text-slate-300">
                      No providers found
                    </p>
                    <p className="mt-2 text-sm text-slate-500">
                      Provider accounts will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.07]">
                    {providers.map((provider) => {
                      const edit = providerEdits[provider.user_id];
                      const settlement = settlementEdits[provider.user_id];
                      const skillIds =
                        providerSkillEdits[provider.user_id] ??
                        provider.category_ids;
                      return (
                        <article className="p-5 sm:p-6" key={provider.user_id}>
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <h2 className="font-semibold text-slate-100">
                                {provider.full_name}
                              </h2>
                              <p className="mt-1 text-sm text-slate-500">
                                {provider.phone ?? "Phone not submitted"}
                              </p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                {statusPill(provider.is_verified, "Verified", "Unverified")}
                                {statusPill(provider.is_locked, "Locked", "Unlocked")}
                                {statusPill(provider.is_online, "Online", "Offline")}
                              </div>
                              <div className="mt-4 max-w-2xl">
                                <div className="flex flex-wrap items-center gap-2">
                                  {(provider.category_ids ?? []).length === 0 ? (
                                    <span className="text-xs text-slate-500">
                                      No approved skills yet
                                    </span>
                                  ) : (
                                    provider.category_ids.map((categoryId) => {
                                      const categoryName =
                                        categories.find((c) => c.id === categoryId)
                                          ?.name_en ?? `Category #${categoryId}`;
                                      return (
                                        <span
                                          className="rounded-full border border-[#6366F1]/35 bg-[#4F46E5]/15 px-2.5 py-1 text-xs font-semibold text-[#C7D2FE]"
                                          key={categoryId}
                                        >
                                          {categoryName}
                                        </span>
                                      );
                                    })
                                  )}
                                  <button
                                    className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-slate-200 transition hover:border-[#818CF8]/60 hover:text-white"
                                    onClick={() =>
                                      setEditingProviderSkills((current) => ({
                                        ...current,
                                        [provider.user_id]: !current[provider.user_id],
                                      }))
                                    }
                                    type="button"
                                  >
                                    {editingProviderSkills[provider.user_id]
                                      ? "Close Skills"
                                      : "Edit Skills"}
                                  </button>
                                </div>
                                {editingProviderSkills[provider.user_id] && (
                                  <div className="mt-3 rounded-xl border border-white/10 bg-[#080C21] p-3">
                                    <p className="mb-2 text-xs font-semibold text-slate-400">
                                      Admin-approved service skills · choose 1–2
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      {categories.map((category) => {
                                        const selected = skillIds.includes(
                                          category.id,
                                        );
                                        const disabled =
                                          !selected &&
                                          (!category.is_active ||
                                            skillIds.length >= 2);
                                        return (
                                          <button
                                            aria-pressed={selected}
                                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                              selected
                                                ? "border-[#818CF8]/70 bg-[#4F46E5]/20 text-[#C7D2FE]"
                                                : "border-white/10 text-slate-400 hover:border-white/25"
                                            }`}
                                            disabled={disabled || busy}
                                            key={category.id}
                                            onClick={() =>
                                              setProviderSkillEdits((current) => {
                                                const selectedIds =
                                                  current[provider.user_id] ??
                                                  provider.category_ids;
                                                const nextIds = selected
                                                  ? selectedIds.filter(
                                                      (id) => id !== category.id,
                                                    )
                                                  : [...selectedIds, category.id];
                                                return {
                                                  ...current,
                                                  [provider.user_id]: nextIds,
                                                };
                                              })
                                            }
                                            type="button"
                                          >
                                            {selected ? "✓ " : ""}
                                            {category.name_en}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                      <button
                                        className="rounded-lg border border-[#6366F1]/40 bg-[#4F46E5]/20 px-3 py-2 text-xs font-semibold text-[#C7D2FE] transition hover:bg-[#4F46E5] hover:text-white disabled:opacity-50"
                                        disabled={
                                          busy ||
                                          skillIds.length < 1 ||
                                          skillIds.length > 2 ||
                                          (skillIds.length ===
                                            provider.category_ids.length &&
                                            skillIds.every(
                                              (id, index) =>
                                                id === provider.category_ids[index],
                                            ))
                                        }
                                        onClick={() =>
                                          void saveProviderSkills(provider.user_id)
                                        }
                                        type="button"
                                      >
                                        Approve skill changes
                                      </button>
                                      <button
                                        className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-400 transition hover:text-white"
                                        onClick={() => {
                                          setProviderSkillEdits((current) => ({
                                            ...current,
                                            [provider.user_id]:
                                              provider.category_ids,
                                          }));
                                          setEditingProviderSkills(
                                            (current) => ({
                                              ...current,
                                              [provider.user_id]: false,
                                            }),
                                          );
                                        }}
                                        type="button"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="grid min-w-[220px] grid-cols-2 gap-3 text-right">
                              <div>
                                <p className="text-[11px] uppercase tracking-wider text-slate-500">
                                  Owed commission
                                </p>
                                <p className="mt-1 font-semibold text-amber-200">
                                  {formatPkr(provider.wallet_balance_pkr)}
                                </p>
                              </div>
                              <div>
                                <p className="text-[11px] uppercase tracking-wider text-slate-500">
                                  Picked customers
                                </p>
                                <p className="mt-1 font-semibold text-slate-200">
                                  {provider.picked_customers_count}
                                  {provider.commission_block_limit_picked_count
                                    ? ` / ${provider.commission_block_limit_picked_count}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-5 grid gap-4 rounded-xl border border-white/[0.07] bg-[#060918]/55 p-4 lg:grid-cols-[minmax(150px,0.8fr)_minmax(150px,0.8fr)_auto_minmax(420px,1.5fr)] lg:items-end">
                            <label>
                              <span className="mb-2 block text-xs font-medium text-slate-400">
                                PKR block limit override
                              </span>
                              <input
                                className="w-full rounded-lg border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                                min="0.01"
                                onChange={(event) =>
                                  setProviderEdits((current) => ({
                                    ...current,
                                    [provider.user_id]: {
                                      ...current[provider.user_id],
                                      commission_block_limit_pkr:
                                        event.target.value,
                                    },
                                  }))
                                }
                                placeholder={
                                  provider.commission_block_limit_pkr === null
                                    ? "Disabled globally"
                                    : `Global: ${formatPkr(provider.commission_block_limit_pkr)}`
                                }
                                step="0.01"
                                type="number"
                                value={edit?.commission_block_limit_pkr ?? ""}
                              />
                              <span className="mt-1 block text-[11px] text-slate-500">
                                Blank inherits the global limit.
                              </span>
                            </label>
                            <label>
                              <span className="mb-2 block text-xs font-medium text-slate-400">
                                Picked-customer limit override
                              </span>
                              <input
                                className="w-full rounded-lg border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                                min="1"
                                onChange={(event) =>
                                  setProviderEdits((current) => ({
                                    ...current,
                                    [provider.user_id]: {
                                      ...current[provider.user_id],
                                      commission_block_limit_picked_count:
                                        event.target.value,
                                    },
                                  }))
                                }
                                placeholder={
                                  provider.commission_block_limit_picked_count ===
                                  null
                                    ? "Disabled globally"
                                    : `Global: ${provider.commission_block_limit_picked_count}`
                                }
                                step="1"
                                type="number"
                                value={
                                  edit?.commission_block_limit_picked_count ?? ""
                                }
                              />
                              <span className="mt-1 block text-[11px] text-slate-500">
                                Blank inherits the global limit.
                              </span>
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <button
                                className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-white/20 disabled:opacity-50"
                                disabled={busy || !edit}
                                onClick={() =>
                                  void saveProviderCommissionLimits(provider.user_id)
                                }
                                type="button"
                              >
                                Save limits
                              </button>
                              <button
                                className={`rounded-lg px-3 py-2.5 text-xs font-bold transition disabled:opacity-50 ${
                                  provider.is_locked
                                    ? "bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] text-white hover:brightness-110"
                                    : "border border-rose-300/20 text-rose-200 hover:bg-rose-300/10"
                                }`}
                                disabled={
                                  busy
                                }
                                onClick={() => void toggleProviderLock(provider)}
                                type="button"
                              >
                                {provider.is_locked
                                  ? "Unlock Provider"
                                  : "Lock"}
                              </button>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-[100px_130px_minmax(130px,1fr)_auto_auto]">
                              <input
                                aria-label="Settlement amount in PKR"
                                className="min-w-0 rounded-lg border border-white/10 bg-[#080C21] px-3 py-2.5 text-sm text-white outline-none focus:border-[#6366F1]/50"
                                min="0.01"
                                onChange={(event) =>
                                  setSettlementEdits((current) => ({
                                    ...current,
                                    [provider.user_id]: {
                                      ...current[provider.user_id],
                                      amount_pkr: event.target.value,
                                    },
                                  }))
                                }
                                placeholder="Amount"
                                step="0.01"
                                type="number"
                                value={settlement?.amount_pkr ?? ""}
                              />
                              <select
                                aria-label="Payment method"
                                className="rounded-lg border border-white/10 bg-[#080C21] px-2 py-2.5 text-xs text-slate-200 outline-none focus:border-[#6366F1]/50"
                                onChange={(event) =>
                                  setSettlementEdits((current) => ({
                                    ...current,
                                    [provider.user_id]: {
                                      ...current[provider.user_id],
                                      payment_method: event.target.value as
                                        | "jazzcash"
                                        | "easypaisa",
                                    },
                                  }))
                                }
                                value={settlement?.payment_method ?? "jazzcash"}
                              >
                                <option value="jazzcash">JazzCash</option>
                                <option value="easypaisa">EasyPaisa</option>
                              </select>
                              <input
                                aria-label="Payment reference"
                                className="min-w-0 rounded-lg border border-white/10 bg-[#080C21] px-3 py-2.5 text-xs text-white outline-none focus:border-[#6366F1]/50"
                                onChange={(event) =>
                                  setSettlementEdits((current) => ({
                                    ...current,
                                    [provider.user_id]: {
                                      ...current[provider.user_id],
                                      payment_reference: event.target.value,
                                    },
                                  }))
                                }
                                placeholder="Payment reference"
                                value={settlement?.payment_reference ?? ""}
                              />
                              <button
                                className="rounded-lg border border-[#6366F1]/25 px-3 py-2.5 text-xs font-semibold text-[#818CF8] transition hover:bg-[#6366F1]/10 disabled:opacity-50"
                                disabled={
                                  busy ||
                                  !settlement?.amount_pkr ||
                                  !settlement.payment_reference.trim()
                                }
                                onClick={() => void settleProvider(provider.user_id)}
                                type="button"
                              >
                                Record settlement
                              </button>
                              {provider.is_locked && (
                                <button
                                  className="rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 py-2.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                                  disabled={
                                    busy ||
                                    provider.wallet_balance_pkr <= 0 ||
                                    !settlement?.amount_pkr ||
                                    !settlement.payment_reference.trim() ||
                                    Math.abs(
                                      Number(settlement.amount_pkr) -
                                        provider.wallet_balance_pkr,
                                    ) > 0.005
                                  }
                                  onClick={() =>
                                    void settleAndUnlockProvider(provider)
                                  }
                                  type="button"
                                >
                                  Settle &amp; Unlock
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {activeTab === "reviews" && (
              <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E142F]/90">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] px-5 py-5 sm:px-7">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">
                      Trust &amp; safety
                    </p>
                    <h1 className="mt-2 text-xl font-semibold">
                      Customer Reviews Moderation
                    </h1>
                  </div>
                  <p className="text-sm text-slate-500">
                    Hide or restore flagged reviews with an audit trail; hiding triggers rating recalculation without altering star scores.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 border-b border-white/[0.06] px-5 py-3 sm:px-7">
                  {(["all", "reported", "active", "hidden"] as const).map(
                    (status) => (
                      <button
                        aria-pressed={reviewStatusFilter === status}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                          reviewStatusFilter === status
                            ? "border-[#818CF8]/50 bg-[#6366F1]/20 text-[#C7D2FE]"
                            : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                        }`}
                        key={status}
                        onClick={() => setReviewStatusFilter(status)}
                        type="button"
                      >
                        {status === "all" ? "All Reviews" : status}
                      </button>
                    ),
                  )}
                </div>
                {visibleReviews.length === 0 ? (
                  <p className="px-6 py-12 text-center text-sm text-slate-500">
                    No customer reviews match this filter.
                  </p>
                ) : (
                  <div className="divide-y divide-white/[0.07]">
                    {visibleReviews.map((review) => (
                      <article className="p-5 sm:p-6" key={review.id}>
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-white">
                                {"⭐".repeat(review.rating)} ({review.rating}/5)
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                                  review.moderation_status === "hidden"
                                    ? "border-rose-400/30 bg-rose-500/15 text-rose-200"
                                    : review.moderation_status === "reported"
                                      ? "border-amber-300/35 bg-amber-300/15 text-amber-200"
                                      : "border-[#6366F1]/30 bg-[#6366F1]/15 text-[#C7D2FE]"
                                }`}
                              >
                                {review.moderation_status}
                              </span>
                              <span className="font-mono text-xs text-slate-500">
                                Booking #{review.booking_id.slice(0, 8)} ·{" "}
                                {review.category_name}
                                {review.booking_city ? ` · ${review.booking_city}` : ""}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400">
                              Customer:{" "}
                              <span className="font-semibold text-slate-200">
                                {review.customer_label}
                              </span>{" "}
                              → Provider:{" "}
                              <span className="font-semibold text-[#818CF8]">
                                {review.provider_name}
                              </span>{" "}
                              (
                              {review.provider_total_reviews > 0
                                ? `⭐ ${review.provider_average_rating.toFixed(1)} / 5.0 · ${review.provider_total_reviews} reviews`
                                : "New Provider — No Reviews Yet"}
                              )
                            </p>
                            {review.review_text ? (
                              <p className="rounded-xl border border-white/[0.07] bg-[#080C21] p-3 text-sm text-slate-200">
                                {review.review_text}
                              </p>
                            ) : (
                              <p className="text-xs italic text-slate-500">
                                No written comment submitted.
                              </p>
                            )}
                            {review.moderation_reason && (
                              <p className="text-xs text-amber-200/90">
                                Moderation note: {review.moderation_reason}
                              </p>
                            )}
                            {review.audit_trail.length > 0 && (
                              <div className="space-y-1 pt-1 text-[11px] text-slate-500">
                                {review.audit_trail.slice(0, 3).map((entry) => (
                                  <p key={entry.id}>
                                    Audit: {entry.previous_status} →{" "}
                                    <span className="text-slate-300">
                                      {entry.new_status}
                                    </span>
                                    {entry.reason ? ` (${entry.reason})` : ""} ·{" "}
                                    {new Date(entry.created_at).toLocaleString()}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex w-full max-w-xs flex-col gap-2">
                            <input
                              aria-label={`Moderation reason for review ${review.id.slice(0, 8)}`}
                              className="rounded-lg border border-white/10 bg-[#080C21] px-3 py-2 text-xs text-white outline-none focus:border-[#6366F1]/50"
                              onChange={(event) =>
                                setReviewReasonEdits((current) => ({
                                  ...current,
                                  [review.id]: event.target.value,
                                }))
                              }
                              placeholder="Moderation audit note (optional)"
                              value={reviewReasonEdits[review.id] ?? ""}
                            />
                            <div className="flex gap-2">
                              {review.moderation_status !== "hidden" ? (
                                <button
                                  className="flex-1 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
                                  disabled={busy}
                                  onClick={() =>
                                    void moderateReview(review.id, "hidden")
                                  }
                                  type="button"
                                >
                                  Hide Review
                                </button>
                              ) : (
                                <button
                                  className="flex-1 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] px-3 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                                  disabled={busy}
                                  onClick={() =>
                                    void moderateReview(review.id, "active")
                                  }
                                  type="button"
                                >
                                  Restore Review
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-5 text-xs text-slate-600">
          <span>ALYANI SERVICES · PAKISTAN OPERATIONS</span>
          <span>
            Connected to{" "}
            {process.env.NEXT_PUBLIC_API_URL?.trim() ||
              (process.env.NODE_ENV === "development"
                ? "http://localhost:3000"
                : "API URL not configured")}
          </span>
        </footer>
      </div>
    </main>
  );
}
