const CACHE_NAME = "alyani-mobile-shell-v1";

function updateAppBadge(totalUnread) {
  const appNavigator = self.navigator;
  if (!appNavigator) return Promise.resolve();
  try {
    const update =
      totalUnread > 0
        ? appNavigator.setAppBadge?.(totalUnread)
        : appNavigator.clearAppBadge?.();
    return Promise.resolve(update).catch(() => undefined);
  } catch {
    return Promise.resolve();
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.add("/")));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || event.request.mode !== "navigate") {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          return caches
            .open(CACHE_NAME)
            .then((cache) => cache.put("/", copy))
            .then(() => response);
        }
        return response;
      })
      .catch(async () => (await caches.match("/")) || Response.error()),
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    const parsed = event.data.json();
    if (parsed && typeof parsed === "object") data = parsed;
  } catch {
    data = { title: "Alyani Services", body: event.data.text() };
  }

  const notificationId = data.notification_id || data.id || null;
  const bookingId = data.booking_id || null;
  const messageId = data.messageId || data.message_id || null;
  const type = data.type || "NEW_REQUEST";
  const tag =
    type === "NEW_MESSAGE"
      ? `msg-${messageId || Date.now()}`
      : `notification-${notificationId || Date.now()}`;
  const title = data.title || "Alyani Services";
  const options = {
    body: data.body || "You have a new update.",
    icon: "/icon-192.png",
    badge: "/badge.svg",
    tag,
    renotify: true,
    requireInteraction: true,
    vibrate: [200, 100, 200],
    silent: false,
    data: {
      id: notificationId,
      notification_id: notificationId,
      type,
      booking_id: bookingId,
      message_id: messageId,
      messageId,
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      Number.isSafeInteger(data.total_unread_count)
        ? updateAppBadge(data.total_unread_count)
        : Promise.resolve(),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(
        (clients) => {
          for (const client of clients) {
            client.postMessage({
              type: "notification:new",
              notification_id: notificationId,
              unread_count: data.unread_count,
              unread_chat_count: data.unread_chat_count,
              total_unread_count: data.total_unread_count,
            });
          }
        },
      ),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  const notificationId = data.notification_id || data.id || "";
  const target = new URL("/", self.location.origin);
  if (notificationId) {
    target.searchParams.set("notification_id", notificationId);
  }
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clients) => {
        const appWindow = clients.find((client) => "focus" in client);
        if (appWindow) {
          if (typeof appWindow.navigate === "function") {
            await appWindow.navigate(target.href);
          }
          await appWindow.focus();
          return;
        }
        await self.clients.openWindow(target.href);
      }),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (
    data?.type !== "notification:read" &&
    data?.type !== "notification:booking-read"
  ) {
    return;
  }
  if (
    data.type === "notification:read" &&
    typeof data.notification_id !== "string"
  ) {
    return;
  }
  if (
    data.type === "notification:booking-read" &&
    typeof data.booking_id !== "string"
  ) {
    return;
  }
  event.waitUntil(
    self.registration.getNotifications().then((notifications) => {
      for (const notification of notifications) {
        if (
          (data.type === "notification:read" &&
            (notification.data?.notification_id === data.notification_id ||
              notification.data?.id === data.notification_id)) ||
          (data.type === "notification:booking-read" &&
            notification.data?.booking_id === data.booking_id)
        ) {
          notification.close();
        }
      }
    }),
  );
});
