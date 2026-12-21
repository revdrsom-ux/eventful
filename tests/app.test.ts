/**
 * Automated tests, run with: npm test
 *  - Unit tests check the cache helper on its own.
 *  - Integration tests send fake requests to the whole app (with Supertest) and check
 *    the answers: the home route, the docs page, login protection and rate limit headers.
 * None of them touch the database, so they are fast and cannot change any real data.
 */

import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { cacheGet, cacheSet, cacheClear } from '../src/services/cache.js';

describe('cache helper (unit)', () => {
  it('stores and returns a value', () => {
    cacheSet('test:a', { n: 1 }, 10);
    expect(cacheGet('test:a')).toEqual({ n: 1 });
  });

  it('returns nothing once it has expired', async () => {
    cacheSet('test:b', 'old', 0.01);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(cacheGet('test:b')).toBeUndefined();
  });

  it('clears keys by prefix', () => {
    cacheSet('test:c', 1, 10);
    cacheClear('test:');
    expect(cacheGet('test:c')).toBeUndefined();
  });
});

describe('API (integration)', () => {
  it('home route answers', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Eventful API is running');
  });

  it('serves the docs page', async () => {
    const res = await request(app).get('/docs/');
    expect(res.status).toBe(200);
  });

  it('rejects a protected route with no token', async () => {
    const res = await request(app).get('/events');
    expect(res.status).toBe(401);
  });

  it('rejects an invalid token', async () => {
    const res = await request(app).get('/auth/me').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });

  it('rejects registration with missing fields', async () => {
    const res = await request(app).post('/auth/register').send({ email: 'a@b.com' });
    expect(res.status).toBe(400);
  });

  it('rejects a bad event id on the public route', async () => {
    const res = await request(app).get('/events/not-an-id');
    expect(res.status).toBe(400);
  });

  it('adds rate limit headers', async () => {
    const res = await request(app).get('/');
    expect(res.headers['ratelimit']).toBeDefined();
  });
});
