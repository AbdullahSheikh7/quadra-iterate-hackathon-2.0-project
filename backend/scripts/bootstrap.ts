import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(args: string[], label: string, env: NodeJS.ProcessEnv = process.env) {
  console.log(`\n▶ ${label}`);
  execFileSync(npx, args, { stdio: 'inherit', cwd: root, env });
}

async function main() {
  if (!existsSync(path.join(root, '.env'))) {
    if (!existsSync(path.join(root, '.env.example'))) {
      throw new Error('.env.example is missing');
    }
    copyFileSync(path.join(root, '.env.example'), path.join(root, '.env'));
    console.log('Created .env from .env.example. Review DATABASE_URL and POSTGRES_ADMIN_URL.');
    run(['tsx', 'scripts/gen-secrets.ts', '--force'], 'Generating secrets');
  } else {
    console.log('.env already exists; leaving secrets untouched.');
  }

  run(['prisma', 'generate'], 'Generating Prisma client');

  try {
    run(['tsx', 'scripts/db-local-setup.ts'], 'Preparing local PostgreSQL role and databases');
  } catch {
    console.warn(
      '\nDatabase setup did not complete. Fix PostgreSQL access, then run: npm run db:setup:local',
    );
    process.exitCode = 1;
    return;
  }

  run(['prisma', 'migrate', 'deploy'], 'Applying database migrations');
  run(['tsx', 'prisma/seed.ts'], 'Seeding demo data');

  console.log(
    [
      '\nQUADRA bootstrap complete.',
      'Start the API:   npm run dev',
      'Health check:    http://localhost:3000/health',
      'API docs:        http://localhost:3000/api/v1/docs',
      'Smoke test:      npm run smoke',
    ].join('\n'),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
