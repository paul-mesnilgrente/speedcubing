import { PREVIEW } from './preview.ts';

let ready = false;

/** Whether a newer version is waiting for a page load to show up. */
export const updateReady = () => ready;

/** Installs the offline copy, and looks for a newer version whenever the user comes back to the site. */
export function watchForUpdates(): void {
  const worker = navigator.serviceWorker;
  if (!import.meta.env.PROD || PREVIEW || !worker) return;
  // On a first visit the worker takes control too, but there is nothing newer to show.
  const updating = Boolean(worker.controller);
  worker.addEventListener('controllerchange', () => {
    ready = updating;
  });
  worker.register(`${import.meta.env.BASE_URL}sw.js`).then((registration) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {});
    });
  }).catch(() => {});
}
