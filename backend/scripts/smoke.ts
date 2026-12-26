import 'dotenv/config';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';

const app = createApp();
const password = process.env.SEED_PASSWORD ?? 'QuadraDev!2026';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name}`, detail ?? '');
  }
}

async function login(email: string) {
  const response = await request(app).post('/api/v1/auth/login').send({ email, password });
  return response;
}

async function main() {
  console.log('QUADRA smoke test\n');

  const health = await request(app).get('/health');
  check('health endpoint returns 200', health.status === 200, health.body);
  check('database is reported up', health.body?.database === 'up', health.body);

  const universities = await request(app).get('/api/v1/metadata/universities');
  check('universities metadata returns 200', universities.status === 200, universities.body);
  check(
    'at least two demo universities exist',
    Array.isArray(universities.body?.universities) && universities.body.universities.length >= 2,
    universities.body,
  );

  const docs = await request(app).get('/api/v1/docs');
  check('OpenAPI document is available', docs.status === 200 && docs.body?.openapi === '3.1.0');

  const quadraLogin = await login('ayesha@quadra.edu.pk');
  check('demo student can sign in', quadraLogin.status === 200, quadraLogin.body);
  const token = quadraLogin.body?.accessToken as string | undefined;
  check('login returns an access token', Boolean(token));
  check('login sets a CSRF cookie', Boolean(quadraLogin.body?.csrfToken));
  check(
    'login does not leak the refresh token in JSON',
    !('refreshToken' in (quadraLogin.body ?? {})),
  );

  if (token) {
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    check('authenticated /auth/me works', me.status === 200 && me.body?.user?.id, me.body);

    const feed = await request(app).get('/api/v1/feed').set('Authorization', `Bearer ${token}`);
    check(
      'feed returns tenant content',
      feed.status === 200 && Array.isArray(feed.body?.items),
      feed.body,
    );

    const recs = await request(app)
      .get('/api/v1/recommendations?refresh=true')
      .set('Authorization', `Bearer ${token}`);
    check(
      'recommendations return items',
      recs.status === 200 && Array.isArray(recs.body?.items),
      recs.body,
    );

    const groups = await request(app)
      .get('/api/v1/groups/mine')
      .set('Authorization', `Bearer ${token}`);
    check(
      'cohort groups are auto-created',
      groups.status === 200 && groups.body?.groups?.length >= 2,
      groups.body,
    );

    const notices = await request(app)
      .get('/api/v1/hub/notices')
      .set('Authorization', `Bearer ${token}`);
    check(
      'hub notices are visible',
      notices.status === 200 && notices.body?.items?.length >= 1,
      notices.body,
    );

    const newPost = await request(app)
      .post('/api/v1/feed')
      .set('Authorization', `Bearer ${token}`)
      .send({
        body: 'Smoke test post from the QUADRA verification script.',
        visibility: 'UNIVERSITY',
      });
    check('a student can publish a post', newPost.status === 201, newPost.body);

    const ai = await request(app)
      .post('/api/v1/ai/ask')
      .set('Authorization', `Bearer ${token}`)
      .send({ question: 'What events are coming up?' });
    check('AI campus assistant responds', ai.status === 200 && ai.body?.result?.output, ai.body);

    const metroLogin = await login('usman@metro.edu.pk');
    check('metro student can sign in', metroLogin.status === 200, metroLogin.body);
    const metroToken = metroLogin.body?.accessToken as string | undefined;

    if (metroToken) {
      const quadraUser = await request(app)
        .get(`/api/v1/users/${me.body.user.id}`)
        .set('Authorization', `Bearer ${metroToken}`);
      check(
        'cross-university profile access is hidden with 404',
        quadraUser.status === 404,
        quadraUser.body,
      );

      const metroFeed = await request(app)
        .get('/api/v1/feed')
        .set('Authorization', `Bearer ${metroToken}`);
      const authors = new Set(
        (metroFeed.body?.items ?? []).map(
          (item: { author?: { universityIdNumber?: string } }) => item.author?.universityIdNumber,
        ),
      );
      check(
        'metro feed does not contain quadra authors',
        !authors.has('22K-4189') && !authors.has('22K-4190'),
        [...authors],
      );
    }
  }

  const badDomain = await request(app).post('/api/v1/auth/register').send({
    universityIdNumber: '22K-4189',
    email: 'someone@gmail.com',
    password: 'AnotherPass!2026',
  });
  check('non .edu.pk registration is rejected', badDomain.status >= 400, badDomain.body);

  const unauthed = await request(app).get('/api/v1/feed');
  check('unauthenticated feed access is rejected', unauthed.status === 401, unauthed.body);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
