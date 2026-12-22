import { expect, test, type Page } from '@playwright/test';
import { SETS } from '../src/algs/catalog.ts';
import { LESSONS } from '../src/courses/courses.ts';
import { PAGES } from '../src/routes.ts';

const phone = () => test.info().project.name.endsWith('phone');

/** Opens the site with a level already chosen, so that every page has something to show. */
async function start(page: Page, puzzle: '3x3' | '2x2' = '3x3') {
  await page.goto('');
  await page.locator('.top .segmented').getByText(puzzle).click();
  await page.locator('.level').nth(1).click();
  await expect(page.locator('.roadmap')).toBeVisible();
}

/** Everything that sticks out on the right of the window. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out = [...document.querySelectorAll('body *')]
      .filter((e) => !e.closest('svg') && e.getBoundingClientRect().width > 1 && e.getBoundingClientRect().right > width + 1)
      .map((e) => `${e.tagName}.${e.className}`);
    return document.documentElement.scrollWidth > width ? ['page', ...out] : out;
  });

for (const puzzle of ['3x3', '2x2'] as const) {
  test(`no ${puzzle} page is wider than the screen`, async ({ page }) => {
    await start(page, puzzle);
    const sets = SETS.filter((s) => s.puzzle === (puzzle === '3x3' ? '333' : '222'));
    const pages = [
      '', ...PAGES, 'train?pick=all',
      ...sets.flatMap((s) => [`algs/${s.id}`, `algs/${s.id}/${s.cases[0]!.id}`, ...(s.cases[0]!.slots ? [`algs/${s.id}?slot=bl`, `algs/${s.id}/${s.cases[0]!.id}?slot=bl`] : []), `train/quiz?set=${s.id}`]),
      ...LESSONS.map((l) => `learn/${l.id}`),
    ];
    for (const width of phone() ? [320, 384] : [780, 1280]) {
      await page.setViewportSize({ width, height: 700 });
      for (const path of pages) {
        await page.goto(path);
        await expect(page.locator('main > *').first()).toBeVisible();
        expect.soft(await tooWide(page), `${path || 'home'} at ${width}px`).toEqual([]);
      }
    }
  });
}

/** Where the bottom menu and its links end, compared with the bottom of the window. */
const menu = (page: Page) =>
  page.evaluate(() => {
    const below = (selector: string) => Math.round(window.innerHeight - document.querySelector(selector)!.getBoundingClientRect().bottom);
    return { menu: below('.nav'), links: below('.nav a') };
  });

test('the phone menu sits at the very bottom, wherever the page is scrolled', async ({ page }) => {
  test.skip(!phone());
  await start(page);
  await page.goto('algs/oll');
  await expect(page.locator('.case').first()).toBeVisible();
  for (const y of [0, 900, 5000, 300, 0]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    const { menu: below, links } = await menu(page);
    expect(below, `background at ${y}`).toBeLessThanOrEqual(0);
    expect(links, `links at ${y}`).toBe(0);
  }
});

// Firefox on Android reports 48px while its toolbar is shown and 0px once it is hidden.
for (const inset of [0, 24, 48]) {
  test(`no gap under the phone menu with an inset of ${inset}px`, async ({ page, browserName }) => {
    test.skip(!phone());
    await page.route('**/*.css', async (route) => {
      const response = await route.fetch();
      const css = await response.text();
      expect(css).toContain('env(safe-area-inset-bottom');
      await route.fulfill({
        response,
        body: css.replace(/env\(safe-area-inset-bottom[^)]*\)/g, `${inset}px`).replace(/env\(safe-area-max-inset-bottom,\s*([^)]*)\)/g, '$1'),
      });
    });
    await start(page);
    const { menu: below, links } = await menu(page);
    expect(below).toBeLessThanOrEqual(0);
    // The others only report an inset when something covers the page there, so the links stay above it.
    expect(links).toBe(browserName === 'firefox' ? 0 : Math.min(inset, 36));
  });
}
