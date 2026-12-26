import { PrismaClient } from '@prisma/client';
import 'dotenv/config';

const prisma = new PrismaClient();

function usage() {
  console.log(
    [
      'Usage:',
      '  npm run university:domain:add -- <domain> <university-slug> [--subdomains] [--verify]',
      '  npm run university:domain:verify -- <domain>',
      '  npm run university:domain:list --',
      '',
      'Examples:',
      '  npm run university:domain:add -- cs.quadra.edu.pk quadra --subdomains --verify',
      '  npm run university:domain:verify -- quadra.edu.pk',
    ].join('\n'),
  );
}

async function main() {
  const [, , command, ...args] = process.argv;
  if (!command || command === 'help') {
    usage();
    return;
  }

  if (command === 'list') {
    const domains = await prisma.universityEmailDomain.findMany({
      include: { university: { select: { name: true, slug: true } } },
      orderBy: { domain: 'asc' },
    });
    console.table(
      domains.map((domain) => ({
        domain: domain.domain,
        university: domain.university.slug,
        subdomains: domain.allowSubdomains,
        verified: Boolean(domain.verifiedAt),
      })),
    );
    return;
  }

  if (command === 'add') {
    const [domain, universitySlug, ...flags] = args;
    if (!domain || !universitySlug) {
      usage();
      process.exitCode = 1;
      return;
    }
    if (!domain.endsWith('.edu.pk')) {
      console.error('Only .edu.pk domains can be registered.');
      process.exitCode = 1;
      return;
    }
    const university = await prisma.university.findUnique({ where: { slug: universitySlug } });
    if (!university) {
      console.error(`University not found: ${universitySlug}`);
      process.exitCode = 1;
      return;
    }
    const allowSubdomains = flags.includes('--subdomains');
    const verify = flags.includes('--verify');
    const record = await prisma.universityEmailDomain.upsert({
      where: { domain: domain.toLowerCase() },
      create: {
        universityId: university.id,
        domain: domain.toLowerCase(),
        allowSubdomains,
        verifiedAt: verify ? new Date() : null,
        verificationToken: verify ? null : `quadra-verify-${Math.random().toString(36).slice(2)}`,
      },
      update: {
        universityId: university.id,
        allowSubdomains,
        ...(verify ? { verifiedAt: new Date(), verificationToken: null } : {}),
      },
    });
    console.log(
      `Registered ${record.domain} for ${university.name} (${record.allowSubdomains ? 'with' : 'without'} subdomains, ${record.verifiedAt ? 'verified' : 'pending verification'}).`,
    );
    return;
  }

  if (command === 'verify') {
    const [domain] = args;
    if (!domain) {
      usage();
      process.exitCode = 1;
      return;
    }
    const record = await prisma.universityEmailDomain.update({
      where: { domain: domain.toLowerCase() },
      data: { verifiedAt: new Date(), verificationToken: null },
    });
    console.log(`Verified ${record.domain}`);
    return;
  }

  usage();
  process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
