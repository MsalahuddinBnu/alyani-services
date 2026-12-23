import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const serviceWorkerSource = readFileSync(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);

function createServiceWorker({
  clients = [],
  notifications = [],
  badgeSupport = true,
} = {}) {
  const handlers = new Map();
  const shownNotifications = [];
  const openedWindows = [];
  const badgeCalls = [];
  const self = {
    location: { origin: "https://alyani.example" },
    navigator: badgeSupport
      ? {
          setAppBadge: async (count) => {
            badgeCalls.push(["set", count]);
          },
          clearAppBadge: async () => {
            badgeCalls.push(["clear"]);
          },
        }
      : {},
    addEventListener: (name, handler) => handlers.set(name, handler),
    skipWaiting: async () => {},
    registration: {
      showNotification: async (title, options) => {
        shownNotifications.push({ title, options });
      },
      getNotifications: async () => notifications,
    },
    clients: {
      matchAll: async () => clients,
      openWindow: async (url) => {
        openedWindows.push(url);
      },
      claim: async () => {},
    },
  };
  runInNewContext(serviceWorkerSource, {
    URL,
    Promise,
    Response,
    caches: {},
    fetch: async () => {},
    self,
  });
  return { handlers, shownNotifications, openedWindows, badgeCalls };
}

async function dispatch(handler, event) {
  const pending = [];
  handler({
    ...event,
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
}

test("push notifications use unique message tags and update the unread app badge", async () => {
  const client = { postMessage() {} };
  const worker = createServiceWorker({ clients: [client] });

  await dispatch(worker.handlers.get("push"), {
    data: {
      json: () => ({
        id: "notification-1",
        type: "NEW_MESSAGE",
        booking_id: "booking-1",
        message_id: "message-1",
        unread_count: 4,
        unread_chat_count: 3,
        total_unread_count: 7,
        title: "New message",
        body: "Hello",
      }),
    },
  });

  const notification = worker.shownNotifications[0];
  assert.equal(notification.options.tag, "msg-message-1");
  assert.equal(notification.options.requireInteraction, true);
  assert.deepEqual(Array.from(notification.options.vibrate), [200, 100, 200]);
  assert.equal(notification.options.icon, "/icon-192.png");
  assert.equal(notification.options.badge, "/badge.svg");
  assert.deepEqual(
    JSON.parse(JSON.stringify(notification.options.data)),
    {
      id: "notification-1",
      notification_id: "notification-1",
      type: "NEW_MESSAGE",
      booking_id: "booking-1",
      message_id: "message-1",
      messageId: "message-1",
    },
  );
  assert.deepEqual(worker.badgeCalls, [["set", 7]]);

  await dispatch(worker.handlers.get("push"), {
    data: {
      json: () => ({
        type: "NEW_MESSAGE",
        booking_id: "booking-1",
        message_id: "message-2",
        total_unread_count: 8,
      }),
    },
  });
  assert.equal(worker.shownNotifications[1].options.tag, "msg-message-2");
});

test("push notifications clear the app badge at zero and tolerate unsupported badge APIs", async () => {
  const worker = createServiceWorker();
  await dispatch(worker.handlers.get("push"), {
    data: {
      json: () => ({
        id: "notification-1",
        type: "NEW_REQUEST",
        total_unread_count: 0,
      }),
    },
  });
  assert.deepEqual(worker.badgeCalls, [["clear"]]);

  const unsupported = createServiceWorker({ badgeSupport: false });
  await dispatch(unsupported.handlers.get("push"), {
    data: { json: () => ({ total_unread_count: 2 }) },
  });
  assert.deepEqual(unsupported.badgeCalls, []);
});

test("notification clicks focus the app and route with the notification id", async () => {
  let focused = false;
  let navigatedTo = "";
  let closedBeforeRead = false;
  const appWindow = {
    navigate: async (url) => {
      navigatedTo = url;
    },
    focus: async () => {
      focused = true;
    },
  };
  const worker = createServiceWorker({ clients: [appWindow] });

  await dispatch(worker.handlers.get("notificationclick"), {
    notification: {
      data: { notification_id: "notification-2" },
      close() {
        closedBeforeRead = true;
      },
    },
  });

  assert.equal(focused, true);
  assert.equal(closedBeforeRead, false);
  assert.equal(
    new URL(navigatedTo).searchParams.get("notification_id"),
    "notification-2",
  );
});

test("notification clicks open an app window when none exists", async () => {
  const worker = createServiceWorker();
  let closedBeforeRead = false;

  await dispatch(worker.handlers.get("notificationclick"), {
    notification: {
      data: { notification_id: "notification-3" },
      close() {
        closedBeforeRead = true;
      },
    },
  });

  assert.equal(worker.openedWindows.length, 1);
  assert.equal(closedBeforeRead, false);
  assert.equal(
    new URL(worker.openedWindows[0]).searchParams.get("notification_id"),
    "notification-3",
  );
});

test("read acknowledgements dismiss only the matching system notification", async () => {
  const matching = {
    data: { notification_id: "notification-4", booking_id: "booking-4" },
    close() {
      this.closed = true;
    },
  };
  const unrelated = {
    data: { notification_id: "notification-5", booking_id: "booking-5" },
    close() {
      this.closed = true;
    },
  };
  const worker = createServiceWorker({
    notifications: [matching, unrelated],
  });

  await dispatch(worker.handlers.get("message"), {
    data: {
      type: "notification:read",
      notification_id: "notification-4",
    },
  });

  assert.equal(matching.closed, true);
  assert.equal(unrelated.closed, undefined);
});
