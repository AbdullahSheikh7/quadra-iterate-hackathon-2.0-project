import { Client } from 'pg';
import 'dotenv/config';

async function inspect(label: string, url: string | undefined) {
  if (!url) {
    console.log(`${label}: not configured`);
    return;
  }
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    const version = await client.query<{ version: string }>('SELECT version()');
    const tables = await client.query<{ count: string }>(
      "SELECT count(*)::text AS count FROM information_schema.tables WHERE table_schema = 'public'",
    );
    const migrations = await client
      .query<{ count: string }>(
        "SELECT count(*)::text AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '_prisma_migrations'",
      )
      .catch(() => ({ rows: [{ count: '0' }] }));
    console.log(`${label}: connected`);
    console.log(`  ${version.rows[0]?.version?.split(',')[0] ?? 'unknown version'}`);
    console.log(`  public tables: ${tables.rows[0]?.count ?? 'unknown'}`);
    console.log(
      `  prisma migrations table: ${migrations.rows[0]?.count === '0' ? 'missing' : 'present'}`,
    );
  } catch (error) {
    console.log(`${label}: cannot connect — ${(error as Error).message}`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function main() {
  await inspect('DATABASE_URL', process.env.DATABASE_URL);
  await inspect('TEST_DATABASE_URL', process.env.TEST_DATABASE_URL);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
