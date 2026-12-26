import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db/prisma.js';

const run = process.env.RUN_DB_TESTS === 'true';
const password = process.env.SEED_PASSWORD ?? 'QuadraDev!2026';
const app = createApp();

async function login(email: string) {
  const response = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  return response.body as {
    accessToken: string;
    csrfToken: string;
    user: { id: string; universityId: string };
  };
}

describe.runIf(run)('tenant isolation (integration)', () => {
  let quadra: Awaited<ReturnType<typeof login>>;
  let metro: Awaited<ReturnType<typeof login>>;

  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
    quadra = await login('ayesha@quadra.edu.pk');
    metro = await login('usman@metro.edu.pk');
  });

  it('gives each demo user a different university tenant', () => {
    expect(quadra.user.universityId).not.toBe(metro.user.universityId);
  });

  it('hides a quadra profile from a metro user with 404', async () => {
    const response = await request(app)
      .get(`/api/v1/users/${quadra.user.id}`)
      .set('Authorization', `Bearer ${metro.accessToken}`);
    expect(response.status).toBe(404);
  });

  it('keeps metro feeds free of quadra authors', async () => {
    const response = await request(app)
      .get('/api/v1/feed')
      .set('Authorization', `Bearer ${metro.accessToken}`);
    expect(response.status).toBe(200);
    const numbers = (response.body.items as Array<{ author: { universityIdNumber: string } }>).map(
      (item) => item.author.universityIdNumber,
    );
    expect(numbers).not.toContain('22K-4189');
    expect(numbers).not.toContain('22K-4190');
  });

  it('prevents a metro user reading a quadra post by id', async () => {
    const feed = await request(app)
      .get('/api/v1/feed')
      .set('Authorization', `Bearer ${quadra.accessToken}`);
    const postId = (feed.body.items as Array<{ id: string }>)[0]?.id;
    expect(postId).toBeTruthy();
    const response = await request(app)
      .get(`/api/v1/feed/${postId}`)
      .set('Authorization', `Bearer ${metro.accessToken}`);
    expect(response.status).toBe(404);
  });

  it('prevents a metro user joining a quadra group', async () => {
    const groups = await request(app)
      .get('/api/v1/groups/mine')
      .set('Authorization', `Bearer ${quadra.accessToken}`);
    const groupId = (groups.body.groups as Array<{ id: string }>)[0]?.id;
    expect(groupId).toBeTruthy();
    const response = await request(app)
      .post(`/api/v1/groups/${groupId}/join`)
      .set('Authorization', `Bearer ${metro.accessToken}`);
    expect(response.status).toBe(404);
  });

  it('rejects a registration using another university domain', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      universityIdNumber: 'MC-1001',
      email: 'usman@quadra.edu.pk',
      password: 'AnotherPass!2026',
    });
    expect(response.status).toBe(400);
  });

  it('rejects non .edu.pk registration', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      universityIdNumber: '22K-4189',
      email: 'student@gmail.com',
      password: 'AnotherPass!2026',
    });
    expect(response.status).toBe(400);
  });

  it('requires authentication for tenant data', async () => {
    const response = await request(app).get('/api/v1/feed');
    expect(response.status).toBe(401);
  });

  it('issues an anonymous, single-use vote receipt', async () => {
    const elections = await request(app)
      .get('/api/v1/elections')
      .set('Authorization', `Bearer ${quadra.accessToken}`);
    const election = (
      elections.body.items as Array<{ id: string; hasVoted: boolean; candidateCount: number }>
    ).find((item) => !item.hasVoted && item.candidateCount > 0);
    if (!election) return;
    const detail = await request(app)
      .get(`/api/v1/elections/${election.id}`)
      .set('Authorization', `Bearer ${quadra.accessToken}`);
    const candidateId = (detail.body.election.candidates as Array<{ id: string }>)[0]?.id;
    const vote = await request(app)
      .post(`/api/v1/elections/${election.id}/vote`)
      .set('Authorization', `Bearer ${quadra.accessToken}`)
      .send({ candidateId });
    expect(vote.status).toBe(201);
    expect(vote.body.receiptHash).toMatch(/^[a-f0-9]{64}$/);
    const second = await request(app)
      .post(`/api/v1/elections/${election.id}/vote`)
      .set('Authorization', `Bearer ${quadra.accessToken}`)
      .send({ candidateId });
    expect(second.status).toBe(409);
  });
});
