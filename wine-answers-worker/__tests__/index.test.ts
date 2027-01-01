import { SELF, env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import seedData from '../seed-data.json';

// Every request goes through the Worker, the way the host form, the admin page
// and the seed script call it.
const ORIGIN = 'https://answers.example.com';

function call(method: string, path: string, options: { secret?: string; body?: string } = {}) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.secret !== undefined) headers.Authorization = `Bearer ${options.secret}`;
  return SELF.fetch(`${ORIGIN}${path}`, { method, headers, body: options.body });
}

function add(category: string, value: string, secret: string | undefined = env.ADMIN_SECRET) {
  return call('POST', `/answers/${category}`, { secret, body: JSON.stringify({ value }) });
}

async function allAnswers(): Promise<Record<string, string[]>> {
  const res = await call('GET', '/answers');
  expect(res.status).toBe(200);
  return res.json();
}

beforeEach(async () => {
  const { keys } = await env.WINE_ANSWERS_KV.list();
  await Promise.all(keys.map(({ name }) => env.WINE_ANSWERS_KV.delete(name)));
});

describe('Reading answers', () => {
  it('returns an empty list for every category the seed file fills', async () => {
    const answers = await allAnswers();
    expect(Object.keys(answers).sort()).toEqual(Object.keys(seedData).sort());
    expect(Object.values(answers).flat()).toEqual([]);
  });

  it('returns each value under its own category', async () => {
    expect((await add('color', 'Rouge')).status).toBe(201);
    expect((await add('region', 'Bordeaux')).status).toBe(201);

    expect(await allAnswers()).toMatchObject({ color: ['Rouge'], region: ['Bordeaux'] });

    const one = await call('GET', '/answers/region');
    expect(one.status).toBe(200);
    expect(await one.json()).toEqual({ category: 'region', values: ['Bordeaux'] });
  });
});

describe('Calls from the website, which is on another origin', () => {
  it('lets the browser read the answers', async () => {
    const res = await call('GET', '/answers');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('lets the browser read a refusal, so the admin page can log out', async () => {
    const res = await add('color', 'Rouge', 'wrong');
    expect(res.status).toBe(401);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('allows the admin page to add and delete with its secret', async () => {
    const res = await call('OPTIONS', '/answers/color');
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toMatch(/POST.*DELETE/);
    expect(res.headers.get('Access-Control-Allow-Headers')).toMatch(/Content-Type.*Authorization/);
  });
});

describe('Adding an answer', () => {
  it('trims the value and keeps the ones already there', async () => {
    await add('color', 'Rouge');
    const res = await add('color', '  Blanc  ');
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ category: 'color', values: ['Rouge', 'Blanc'] });
    expect((await allAnswers()).color).toEqual(['Rouge', 'Blanc']);
  });

  it('refuses a duplicate with the message the seed script looks for', async () => {
    await add('color', 'Rouge');
    const res = await add('color', 'Rouge');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toContain('already exists');
    expect((await allAnswers()).color).toEqual(['Rouge']);
  });

  it.each([
    ['an empty value', JSON.stringify({ value: '   ' })],
    ['a value that is not text', JSON.stringify({ value: 42 })],
    ['a body that is not JSON', 'not json'],
  ])('refuses %s', async (_label, body) => {
    const res = await call('POST', '/answers/color', { secret: env.ADMIN_SECRET, body });
    expect(res.status).toBe(400);
    expect((await allAnswers()).color).toEqual([]);
  });
});

describe('Deleting an answer', () => {
  it('removes only that value, accents and spaces included', async () => {
    await add('wine_name', 'Château Margaux');
    await add('wine_name', 'Château Pétrus');
    await add('wine_name', 'Opus One');

    const path = `/answers/wine_name/${encodeURIComponent('Château Pétrus')}`;
    const res = await call('DELETE', path, { secret: env.ADMIN_SECRET });
    expect(res.status).toBe(200);
    expect((await allAnswers()).wine_name).toEqual(['Château Margaux', 'Opus One']);
  });

  it('answers 404 for an unknown value and removes nothing', async () => {
    await add('color', 'Rouge');
    const res = await call('DELETE', '/answers/color/Vert', { secret: env.ADMIN_SECRET });
    expect(res.status).toBe(404);
    expect((await allAnswers()).color).toEqual(['Rouge']);
  });
});

describe('Without the admin secret', () => {
  it.each([
    ['no secret', undefined],
    ['a wrong secret', 'wrong'],
    ['an empty secret', ''],
  ])('refuses to add or delete with %s', async (_label, secret) => {
    await add('color', 'Rouge');

    const post = await call('POST', '/answers/color', {
      secret,
      body: JSON.stringify({ value: 'Blanc' }),
    });
    expect(post.status).toBe(401);
    expect((await call('DELETE', '/answers/color/Rouge', { secret })).status).toBe(401);

    expect((await allAnswers()).color).toEqual(['Rouge']);
  });
});

describe('Requests the API does not know', () => {
  it('refuses an unknown category', async () => {
    expect((await call('GET', '/answers/country')).status).toBe(400);
    expect((await add('country', 'France')).status).toBe(400);
  });

  it('answers 405 for a method a route does not take', async () => {
    expect((await call('PUT', '/answers')).status).toBe(405);
    expect((await call('PUT', '/answers/color')).status).toBe(405);
    expect((await call('GET', '/answers/color/Rouge')).status).toBe(405);
  });

  it('answers 404 elsewhere', async () => {
    expect((await call('GET', '/nope')).status).toBe(404);
  });
});
