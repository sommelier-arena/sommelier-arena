import { test, expect } from '@playwright/test';

// The intro film is a canvas video (canvas-video-skill): a static page under
// /videos/intro/, embedded on the home page in an iframe.

test.describe('Intro video', () => {
  test('Home - embeds the intro film without playing it @smoke', async ({ page }) => {
    await page.goto('/');
    const frame = page.locator('iframe[title="Sommelier Arena in one minute"]');
    await expect(frame).toBeVisible();
    await expect(frame).toHaveAttribute('src', /^\/videos\/intro\/\?embed=1&lang=en$/);
    await expect(frame).toHaveAttribute('loading', 'lazy');
  });

  test('Video page - loads its player without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/videos/intro/?embed=1&lang=en');
    await expect(page.locator('canvas')).toBeVisible();
    await page.waitForFunction(() => typeof (window as any).DURATION === 'number');
    const duration = await page.evaluate(() => (window as any).DURATION as number);
    expect(duration).toBeGreaterThan(40);
    expect(duration).toBeLessThan(90);
    expect(errors).toEqual([]);
  });

  test('Video assets - narration and timing are served', async ({ request }) => {
    for (const path of ['/videos/intro/audio/en.m4a', '/videos/intro/timing.js', '/videos/engine/engine.js']) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
    }
  });
});
