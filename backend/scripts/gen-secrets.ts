import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envPath = path.join(root, '.env');
const examplePath = path.join(root, '.env.example');

function secret(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

function buildSecrets(): Record<string, string> {
  return {
    JWT_ACCESS_SECRET: secret(),
    JWT_REFRESH_SECRET: secret(),
    CSRF_SECRET: secret(),
    MFA_ENCRYPTION_KEY: secret(32),
    VOTE_RECEIPT_SECRET: secret(),
  };
}

const force = process.argv.includes('--force');
if (existsSync(envPath) && !force) {
  console.log('.env already exists. Use --force to overwrite (this rotates all secrets).');
  process.exit(0);
}

if (!existsSync(examplePath)) {
  console.error('.env.example is missing; cannot generate .env');
  process.exit(1);
}

const secrets = buildSecrets();
let content = readFileSync(examplePath, 'utf8');
for (const [key, value] of Object.entries(secrets)) {
  content = content.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`);
}
writeFileSync(envPath, content, 'utf8');
console.log('Wrote .env with freshly generated secrets.');
for (const [key, value] of Object.entries(secrets)) {
  console.log(`${key}=${value.slice(0, 8)}...`);
}
