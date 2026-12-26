import { Client } from 'pg';
import 'dotenv/config';

const candidates = [
  process.env.POSTGRES_ADMIN_URL,
  'postgresql://postgres:postgres@localhost:5432/postgres',
  'postgresql://postgres@localhost:5432/postgres',
].filter((value): value is string => Boolean(value));

const DB_USER = process.env.QUADRA_DB_USER ?? 'quadra';
const DB_PASSWORD = process.env.QUADRA_DB_PASSWORD ?? 'quadra';
const DATABASES = ['quadra', 'quadra_test'];

function quoteIdent(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

async function tryAdminUrl(url: string) {
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    return client;
  } catch (error) {
    await client.end().catch(() => undefined);
    console.warn(
      `Could not connect with ${url.replace(/:[^:@/]+@/, ':****@')}: ${(error as Error).message}`,
    );
    return undefined;
  }
}

async function main() {
  let client: Client | undefined;
  for (const url of candidates) {
    client = await tryAdminUrl(url);
    if (client) {
      console.log(
        `Connected as PostgreSQL administrator using ${url.replace(/:[^:@/]+@/, ':****@')}`,
      );
      break;
    }
  }
  if (!client) {
    console.error(
      [
        'Unable to connect to PostgreSQL as an administrator.',
        'Install PostgreSQL 17, make sure the service is running, then set POSTGRES_ADMIN_URL in .env.',
        'Example: POSTGRES_ADMIN_URL=postgresql://postgres:YOURPASSWORD@localhost:5432/postgres',
        'Then rerun: npm run db:setup:local',
      ].join('\n'),
    );
    process.exitCode = 1;
    return;
  }

  try {
    const role = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [DB_USER]);
    if (role.rowCount === 0) {
      await client.query(
        `CREATE ROLE ${quoteIdent(DB_USER)} LOGIN CREATEDB PASSWORD '${DB_PASSWORD.replace(/'/g, "''")}'`,
      );
      console.log(`Created role ${DB_USER}`);
    } else {
      await client.query(
        `ALTER ROLE ${quoteIdent(DB_USER)} WITH LOGIN CREATEDB PASSWORD '${DB_PASSWORD.replace(/'/g, "''")}'`,
      );
      console.log(`Role ${DB_USER} already exists; password aligned with local defaults`);
    }

    for (const database of DATABASES) {
      const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
      if (exists.rowCount === 0) {
        await client.query(`CREATE DATABASE ${quoteIdent(database)} OWNER ${quoteIdent(DB_USER)}`);
        console.log(`Created database ${database}`);
      } else {
        console.log(`Database ${database} already exists`);
      }
      await client.query(
        `GRANT ALL PRIVILEGES ON DATABASE ${quoteIdent(database)} TO ${quoteIdent(DB_USER)}`,
      );
    }

    for (const database of DATABASES) {
      const databaseClient = new Client({
        connectionString: `postgresql://${DB_USER}:${DB_PASSWORD}@localhost:5432/${database}`,
        connectionTimeoutMillis: 5000,
      });
      await databaseClient.connect();
      await databaseClient.query(`GRANT ALL ON SCHEMA public TO ${quoteIdent(DB_USER)}`);
      await databaseClient.query(`ALTER SCHEMA public OWNER TO ${quoteIdent(DB_USER)}`);
      await databaseClient.end();
    }
    console.log(
      'Local PostgreSQL is ready. Next: npm run db:generate && npm run db:deploy && npm run db:seed',
    );
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
