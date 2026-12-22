import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

/** Keeps the site working offline. */
declare const self: typeof globalThis & {
  __WB_MANIFEST: (PrecacheEntry | string)[];
  skipWaiting(): Promise<void>;
  clients: { claim(): Promise<void> };
};

void self.skipWaiting();
self.addEventListener('activate', (event) => (event as Event & { waitUntil(p: Promise<unknown>): void }).waitUntil(self.clients.claim()));

const PAGE = `${import.meta.env.BASE_URL}index.html`;
/** Every address shows the same page. The network comes first, so that a new version appears as soon as the site is opened. */
async function page(): Promise<Response> {
  try {
    const fresh = await fetch(PAGE, { cache: 'no-cache', signal: AbortSignal.timeout(2500) });
    if (fresh.ok && !fresh.redirected) return fresh;
  } catch {
    // Offline, or too slow: the copy kept in the browser will do.
  }
  return (await matchPrecache(PAGE)) ?? fetch(PAGE);
}
// Before the kept files, which would otherwise answer for the home page.
// Previews of pull requests sit in folders of the site, and are other versions of it: they go to the network.
registerRoute(new NavigationRoute(page, { denylist: [new RegExp(`^${import.meta.env.BASE_URL}pr-`)] }));
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
