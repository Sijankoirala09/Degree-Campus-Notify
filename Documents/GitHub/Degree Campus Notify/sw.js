/* ==========================================================================
   Degree Campus Notify — Service Worker (PWA Cache + Firebase Cloud Messaging)
   ========================================================================== */

const CACHE_NAME = "degree-campus-notify-v8";
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icons/2026_01_22_09_23_58.webp",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

/* --------------------------------------------------------------------------
   Firebase Configuration (same as app.js)
   -------------------------------------------------------------------------- */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCDN1fQ5WToO3XjwCmYsPfQuLotzQXxPms",
  authDomain: "degree-campus-notify-2d4ba.firebaseapp.com",
  projectId: "degree-campus-notify-2d4ba",
  storageBucket: "degree-campus-notify-2d4ba.firebasestorage.app",
  messagingSenderId: "1025113409978",
  appId: "1:1025113409978:web:712fafe3d6c11cd3227583",
  measurementId: "G-YZX1V1G2W6"
};

const isFirebaseConfigured =
  FIREBASE_CONFIG.apiKey &&
  !FIREBASE_CONFIG.apiKey.startsWith("YOUR_");

if (isFirebaseConfigured) {
  try {
    importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js");
    importScripts("https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js");

    firebase.initializeApp(FIREBASE_CONFIG);
    const messaging = firebase.messaging();

    messaging.onBackgroundMessage((payload) => {
      const data = payload.data || {};
      const notification = payload.notification || {};
      const title = notification.title || data.title || "Class has started!";
      const body =
        notification.body ||
        data.body ||
        (data.subject ? `${data.subject}${data.note ? ` — ${data.note}` : ""}` : "Tap to view class details.");

      const tag = data.sessionId ? `degree-campus-notify-${data.sessionId}` : "degree-campus-notify-live";

      return self.registration.showNotification(title, {
        body,
        icon: "./icons/icon-192.png",
        badge: "./icons/icon-192.png",
        tag,
        renotify: true,
        data: { url: "./index.html", sessionId: data.sessionId || "" }
      });
    });
  } catch (err) {
    console.warn("[SW] Firebase Messaging init skipped:", err);
  }
}

/* --------------------------------------------------------------------------
   PWA Lifecycle & Offline Caching
   -------------------------------------------------------------------------- */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for app shell so changes deploy immediately, cache fallback offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match("./index.html")))
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "./index.html";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
