import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

// The docs are a separate Docusaurus site (docs-site/), served on port 3002 by
// `npm run serve` in CI and by docker-compose locally.

const DOCS = 'http://localhost:3002';
const ARCHIVED_VERSIONS: string[] = JSON.parse(
  readFileSync(join(__dirname, '../../docs-site/versions.json'), 'utf8'),
);
const BRAND_RED = 'rgb(201, 63, 63)';

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Docs sidebar' });
const content = (page: Page) => page.locator('article .theme-doc-markdown');

/** Open a docs page and wait until its buttons respond. */
async function openDocs(page: Page, path = '/') {
  const res = await page.goto(DOCS + path);
  expect(res?.status(), path).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-has-hydrated', 'true');
}

/** A page is readable when its title and a real amount of text are displayed. */
async function expectReadablePage(page: Page, path: string) {
  await expect(content(page).getByRole('heading', { level: 1 }), path).toBeVisible();
  const text = await content(page).innerText();
  expect(text.length, `${path} must display its text`).toBeGreaterThan(300);
}

test.describe('Docs site', () => {
  test('Menu - every page opens with its text and without script errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`${page.url()} ${err}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`${page.url()} ${msg.text()}`);
    });

    await openDocs(page);
    await sidebar(page).getByRole('button', { name: 'Contributing' }).click();
    await expect(sidebar(page).getByRole('link', { name: 'For Developers' })).toBeVisible();

    const paths = await sidebar(page)
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
    expect(paths.length, 'the menu must list the docs pages').toBeGreaterThan(10);

    for (const path of paths) {
      await openDocs(page, path);
      await expectReadablePage(page, path);
    }
    expect(errors).toEqual([]);
  });

  test('Versions - every older version opens from the version menu', async ({ page }) => {
    expect(ARCHIVED_VERSIONS.length).toBeGreaterThan(0);
    for (const version of ARCHIVED_VERSIONS) {
      await openDocs(page);
      const link = page.getByRole('link', { name: new RegExp(`^${version.replaceAll('.', '\\.')} — `) });
      // The search bar loads late and moves the version button away from the mouse: hover until the menu opens.
      await expect(async () => {
        await page.getByRole('button', { name: /^\d+\.\d+\.\d+ — / }).hover();
        await expect(link).toBeVisible({ timeout: 1_000 });
      }).toPass();
      await link.click();
      await expect(page).toHaveURL(`${DOCS}/v${version}/`);
      await expectReadablePage(page, `v${version}`);
    }
  });

  test('Search - finds a section and opens it', async ({ page }) => {
    await openDocs(page);
    await page.getByRole('button', { name: 'Search' }).click();
    await page.getByRole('searchbox').fill('leaderboard');
    await page.getByRole('option', { name: 'Question leaderboard Features' }).getByRole('link').click();
    await expect(page).toHaveURL(`${DOCS}/features#question-leaderboard`);
    await expectReadablePage(page, '/features');
  });

  test('Architecture - the diagram is drawn with its labels', async ({ page }) => {
    await openDocs(page, '/architecture');
    const diagram = page.locator('.docusaurus-mermaid-container svg');
    await expect(diagram).toBeVisible();
    await expect(diagram).toContainText('Proxy Worker');
    const box = await diagram.boundingBox();
    expect(box?.width).toBeGreaterThan(300);
    expect(box?.height).toBeGreaterThan(100);
  });

  test('Appearance - layout, brand colour, footer and icon', async ({ page, request }) => {
    await openDocs(page);
    // The menu sits beside the text, not above it.
    const menu = await sidebar(page).boundingBox();
    const text = await content(page).boundingBox();
    expect(menu!.x + menu!.width).toBeLessThanOrEqual(text!.x);

    await expect(sidebar(page).getByRole('link', { name: 'Introduction' })).toHaveCSS('color', BRAND_RED);
    await expect(page.getByRole('contentinfo')).toContainText('François Ducatillon');

    const icon = await page.locator('link[rel="icon"]').getAttribute('href');
    const res = await request.get(DOCS + icon);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/svg+xml');
  });

  test('Phone - the menu opens and leads to a page', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openDocs(page);
    await expect(sidebar(page)).toBeHidden();
    await page.getByRole('button', { name: 'Toggle navigation bar' }).click();
    // Scoped to the menu: the page text also has a "Quick Start" link, hidden behind it.
    await page.locator('.navbar-sidebar').getByRole('link', { name: 'Quick Start' }).click();
    await expect(page).toHaveURL(`${DOCS}/quick-start`);
    await expectReadablePage(page, '/quick-start');
  });

  test('Sitemap - lists the docs pages', async ({ request }) => {
    const res = await request.get(`${DOCS}/sitemap.xml`);
    expect(res.status()).toBe(200);
    expect(await res.text()).toContain('/architecture</loc>');
  });
});
