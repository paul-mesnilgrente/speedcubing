import { expect, test, type Page } from '@playwright/test';
import { PUZZLE_NAMES, SETS } from '../src/algs/catalog.ts';
import { LESSONS } from '../src/courses/courses.ts';
import { PAGES } from '../src/routes.ts';

const phone = () => test.info().project.name.endsWith('phone');

/** Opens the site with a level already chosen, so that every page has something to show. */
async function start(page: Page, puzzle: '3x3' | '2x2' | 'Skewb' = '3x3') {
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

for (const puzzle of ['3x3', '2x2', 'Skewb'] as const) {
  test(`no ${puzzle} page is wider than the screen`, async ({ page }) => {
    await start(page, puzzle);
    const sets = SETS.filter((s) => PUZZLE_NAMES[s.puzzle] === puzzle);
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

test('a skewb scramble is drawn, replayed and solved', async ({ page }) => {
  await start(page, 'Skewb');
  await page.goto('cube?cube=skewb&scramble=R%20U%27%20L%20B');
  await expect(page.locator('.solution li').first()).toBeVisible();
  await page.getByRole('button', { name: 'Courte' }).click();
  await expect(page.locator('.solution .step-moves button')).toHaveText(["b'", "l'", 'B', "r'"]);
  await page.getByRole('button', { name: 'Saisir les couleurs' }).click();
  await expect(page.locator('.paint-net [role=button]')).toHaveCount(30);
  await page.goto('timer');
  await expect(page.locator('.scramble .alg-big')).toHaveText(/^([RULB]'? ?)+$/);
  await expect(page.locator('.net polygon')).toHaveCount(30);
});

test('a basic move is never cut in two', async ({ page }) => {
  await start(page, '2x2');
  await page.goto('algs/ortega-oll/2x2-oll-sune');
  await expect(page.locator('.alg-big .group')).toHaveText(["[R U R' U R U2 R']"]);
});

test('each group of an algorithm says what it is', async ({ page }) => {
  await start(page);
  if (phone()) await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('algs/oll/3x3-oll-45');
  const groups = page.locator('.alg-big .group');
  const note = page.locator('.group-note');
  await expect(groups).toHaveText(['(F)', "[R U R' U']", "(F')"]);
  for (const [i, text] of ['Mise en place', 'Sexy move', 'Mise en place'].entries()) {
    await groups.nth(i).click();
    await expect(note).toHaveCount(1);
    await expect(note).toContainText(text);
    await expect(note).toBeInViewport({ ratio: 1 });
    expect(await tooWide(page)).toEqual([]);
  }
  await page.keyboard.press('Escape');
  await expect(note).toHaveCount(0);
  if (!phone()) {
    await groups.nth(1).hover();
    await expect(note).toContainText('Sexy move');
    await page.mouse.move(5, 400);
    await expect(note).toHaveCount(0);
  }
  await groups.nth(1).click();
  await note.getByRole('link').click();
  await expect(page).toHaveURL(/learn\/reading$/);
});

test('the list says in words which cases are mastered', async ({ page }) => {
  await start(page, '2x2');
  if (phone()) await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('algs/ortega-oll');
  const labels = page.locator('.case .tag');
  await expect(page.locator('.case').first()).toBeVisible();
  await expect(labels).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Je les connais déjà' }).click();
  await expect(labels).toHaveText(Array(await page.locator('.case').count()).fill('Appris'));
  await expect(page.getByText('Maîtrisé : tu le retiens bien')).toBeVisible();
  // Months of reviews, in one go.
  await page.evaluate(() => new Promise<void>((done, fail) => {
    const open = indexedDB.open('speedcubing');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const change = open.result.transaction('cases', 'readwrite');
      const cases = change.objectStore('cases');
      const all = cases.getAll();
      all.onsuccess = () => all.result.slice(0, 3).forEach((c) => cases.put({ ...c, interval: 35 }));
      change.oncomplete = () => { open.result.close(); done(); };
      change.onerror = () => fail(change.error);
    };
  }));
  await page.reload();
  await expect(labels.filter({ hasText: 'Maîtrisé' })).toHaveCount(3);
  // The bar shows the same split: 3 mastered cases, then the 4 others learned.
  const parts = await page.locator('.set-progress .bar span').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width));
  expect(parts[1]! / parts[0]!).toBeCloseTo(4 / 3, 1);
  expect(await tooWide(page)).toEqual([]);
});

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

/** The colours of the nine squares of the logo, and whether they are all fully open. */
const logo = (page: Page) =>
  page.evaluate(() => {
    const squares = [...document.querySelectorAll('.brand rect')].map((r) => getComputedStyle(r));
    return { fills: squares.map((s) => s.fill), open: squares.every((s) => ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(s.transform)) };
  });

test('hovering the logo solves it, and leaving it brings its colours back', async ({ page }) => {
  test.skip(phone());
  await page.goto('');
  // The page can finish loading before the logo is drawn.
  await expect(page.locator('.brand rect')).toHaveCount(9);
  const before = await logo(page);
  const solved = { fills: Array(9).fill(before.fills[1]), open: true };
  expect(new Set(before.fills).size).toBe(5);
  await page.locator('.brand').hover();
  await expect.poll(async () => (await logo(page)).open).toBe(false);
  await expect.poll(() => logo(page)).toEqual(solved);
  // It stays solved, also when the keyboard reaches the link while the mouse is on it.
  await page.keyboard.press('Tab');
  await expect(page.locator('.brand')).toBeFocused();
  expect(await logo(page)).toEqual(solved);
  await page.mouse.move(600, 600);
  await expect.poll(() => logo(page)).toEqual(before);
});

test('the logo stays still for people who asked for less motion', async ({ page }) => {
  test.skip(phone());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await page.locator('.brand').hover();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});
