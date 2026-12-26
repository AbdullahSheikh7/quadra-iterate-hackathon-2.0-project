import { execFileSync } from 'node:child_process';
import { Client } from 'pg';
import 'dotenv/config';

async function main() {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    console.error('TEST_DATABASE_URL is not set in .env');
    process.exitCode = 1;
    return;
  }

  const client = new Client({ connectionString: testUrl, connectionTimeoutMillis: 5000 });
  await client.connect();
  console.log('Resetting test database schema...');
  await client.query('DROP SCHEMA IF EXISTS public CASCADE');
  await client.query('CREATE SCHEMA public');
  await client.end();

  console.log('Applying migrations to the test database...');
  execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testUrl },
  });
  console.log('Test database is ready. Run: set DATABASE_URL=%TEST_DATABASE_URL% && npm test');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
