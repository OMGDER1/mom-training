const CACHE_NAME = 'mom-training-v1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './data/plan-data.json',
  './data/foods.json',
  './data/videos.json',
  './src/main.js',
  './src/ui.js',
  './src/env.js',
  './src/dates.js',
  './src/ids.js',
  './src/schedule.js',
  './src/state.js',
  './src/backup.js',
  './src/workout.js',
  './src/checkins.js',
  './src/records.js',
  './src/diet.js',
  './src/charts.js',
  './src/views/install.js',
  './src/views/welcome.js',
  './src/views/today.js',
  './src/views/training.js',
  './src/views/start-flow.js',
  './src/views/quick-actions.js',
  './src/views/exercise-detail.js',
  './src/views/session.js',
  './src/views/diet.js',
  './src/views/records.js',
  './src/views/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('mom-training-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME)
          .then((cache) => cache.put(request, copy))
          .catch(() => {});
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') {
        const fallback = await caches.match('./index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
  })());
});
