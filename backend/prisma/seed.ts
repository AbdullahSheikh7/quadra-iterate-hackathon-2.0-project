import { PrismaClient, type Prisma } from '@prisma/client';
import { hashPassword } from '../src/lib/password.js';

const prisma = new PrismaClient();

const PASSWORD = process.env.SEED_PASSWORD ?? 'QuadraDev!2026';

const ROLE_PERMISSIONS: Record<string, { name: string; permissions: string[] }> = {
  PLATFORM_ADMIN: {
    name: 'Platform Administrator',
    permissions: [
      'admin:manage',
      'moderation:manage',
      'audit:read',
      'post:moderate',
      'marketplace:moderate',
      'society:manage',
      'election:manage',
      'hub:manage',
      'faculty:manage',
      'notice:manage',
    ],
  },
  ADMIN: {
    name: 'University Administrator',
    permissions: [
      'admin:manage',
      'moderation:manage',
      'audit:read',
      'post:moderate',
      'marketplace:moderate',
      'society:manage',
      'election:manage',
      'hub:manage',
      'notice:manage',
    ],
  },
  MODERATOR: {
    name: 'Moderator',
    permissions: ['moderation:manage', 'post:moderate', 'marketplace:moderate'],
  },
  FACULTY: {
    name: 'Faculty',
    permissions: ['faculty:manage', 'hub:manage', 'notice:manage', 'post:moderate'],
  },
  STUDENT: {
    name: 'Student',
    permissions: [],
  },
  ALUMNI: {
    name: 'Alumni',
    permissions: [],
  },
  SOCIETY_ADMIN: {
    name: 'Society Administrator',
    permissions: ['society:manage', 'election:manage', 'notice:manage'],
  },
};

const PERMISSIONS = [
  'admin:manage',
  'moderation:manage',
  'audit:read',
  'post:moderate',
  'marketplace:moderate',
  'society:manage',
  'election:manage',
  'hub:manage',
  'faculty:manage',
  'notice:manage',
];

const INTERESTS = [
  ['technology', 'Technology'],
  ['artificial-intelligence', 'Artificial Intelligence'],
  ['entrepreneurship', 'Entrepreneurship'],
  ['sports', 'Sports'],
  ['music', 'Music'],
  ['debate', 'Debate'],
  ['volunteering', 'Volunteering'],
  ['research', 'Research'],
  ['design', 'Design'],
  ['finance', 'Finance'],
];

interface DemoUserInput {
  universityId: string;
  universityIdNumber: string;
  email: string;
  displayName: string;
  headline: string;
  roleKey: string;
  registry: {
    fullName: string;
    batchYear: number;
    departmentCode: string;
    sectionName: string;
    isAlumni?: boolean;
    graduationYear?: number;
  };
  isPlatformAdmin?: boolean;
  city?: string;
  company?: string;
  currentRole?: string;
  interests?: string[];
}

async function ensureCohortGroups(
  tx: Prisma.TransactionClient,
  userId: string,
  universityId: string,
  registry: { batchYear: number; departmentCode: string; sectionName: string },
) {
  const department = await tx.department.upsert({
    where: { universityId_code: { universityId, code: registry.departmentCode } },
    create: { universityId, code: registry.departmentCode, name: registry.departmentCode },
    update: {},
  });
  const batch = await tx.batch.upsert({
    where: { universityId_year: { universityId, year: registry.batchYear } },
    create: { universityId, year: registry.batchYear, label: `Batch ${registry.batchYear}` },
    update: {},
  });
  const section = await tx.section.upsert({
    where: {
      universityId_departmentId_batchId_name: {
        universityId,
        departmentId: department.id,
        batchId: batch.id,
        name: registry.sectionName,
      },
    },
    create: {
      universityId,
      departmentId: department.id,
      batchId: batch.id,
      name: registry.sectionName,
    },
    update: {},
  });

  const definitions = [
    {
      type: 'BATCH' as const,
      name: `Batch ${registry.batchYear}`,
      batchId: batch.id,
      departmentId: null,
      sectionId: null,
    },
    {
      type: 'DEPARTMENT' as const,
      name: `${registry.departmentCode} Department`,
      batchId: null,
      departmentId: department.id,
      sectionId: null,
    },
    {
      type: 'SECTION' as const,
      name: `${registry.batchYear} ${registry.departmentCode} ${registry.sectionName}`,
      batchId: batch.id,
      departmentId: department.id,
      sectionId: section.id,
    },
  ];

  for (const definition of definitions) {
    let group = await tx.group.findFirst({
      where: {
        universityId,
        type: definition.type,
        batchId: definition.batchId,
        departmentId: definition.departmentId,
        sectionId: definition.sectionId,
      },
    });
    group ??= await tx.group.create({
      data: {
        universityId,
        type: definition.type,
        name: definition.name,
        batchId: definition.batchId,
        departmentId: definition.departmentId,
        sectionId: definition.sectionId,
      },
    });
    await tx.groupMembership.upsert({
      where: { groupId_userId: { groupId: group.id, userId } },
      create: { groupId: group.id, userId, role: 'MEMBER' },
      update: {},
    });
  }
}

async function ensureUser(input: DemoUserInput) {
  const passwordHash = await hashPassword(PASSWORD);
  const role = await prisma.role.findUniqueOrThrow({ where: { key: input.roleKey } });

  const existing = await prisma.user.findUnique({
    where: {
      universityId_universityIdNumber: {
        universityId: input.universityId,
        universityIdNumber: input.universityIdNumber,
      },
    },
  });

  const user =
    existing ??
    (await prisma.user.create({
      data: {
        universityId: input.universityId,
        universityIdNumber: input.universityIdNumber,
        passwordHash,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        universityVerifiedAt: new Date(),
        alumniAt: input.registry.isAlumni ? new Date() : null,
        isPlatformAdmin: input.isPlatformAdmin ?? false,
        profile: {
          create: {
            displayName: input.displayName,
            headline: input.headline,
            city: input.city,
            company: input.company,
            currentRole: input.currentRole,
            bio: `${input.displayName} is part of the QUADRA community at this university.`,
          },
        },
        privateProfile: { create: {} },
        privacy: { create: {} },
        recommendationPref: { create: {} },
        emails: {
          create: {
            email: input.email,
            type: 'UNIVERSITY',
            isPrimary: true,
            loginEnabled: true,
            verifiedAt: new Date(),
          },
        },
      },
    }));

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        passwordHash,
        status: 'ACTIVE',
        isPlatformAdmin: input.isPlatformAdmin ?? existing.isPlatformAdmin,
        alumniAt: input.registry.isAlumni ? (existing.alumniAt ?? new Date()) : existing.alumniAt,
      },
    });
    await prisma.userEmail.upsert({
      where: { email: input.email },
      create: {
        userId: existing.id,
        email: input.email,
        type: 'UNIVERSITY',
        isPrimary: true,
        loginEnabled: true,
        verifiedAt: new Date(),
      },
      update: { verifiedAt: new Date(), retiredAt: null, loginEnabled: true },
    });
  }

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    create: { userId: user.id, roleId: role.id, universityId: input.universityId },
    update: {},
  });

  for (const key of input.interests ?? []) {
    const interest = await prisma.interest.findUnique({ where: { key } });
    if (interest) {
      await prisma.userInterest.upsert({
        where: { userId_interestId: { userId: user.id, interestId: interest.id } },
        create: { userId: user.id, interestId: interest.id },
        update: {},
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    await ensureCohortGroups(tx, user.id, input.universityId, input.registry);
  });

  return user;
}

async function seedRbac() {
  for (const key of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      create: { key, description: key },
      update: {},
    });
  }
  for (const [key, definition] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { key },
      create: { key, name: definition.name, isSystem: true },
      update: { name: definition.name },
    });
    for (const permissionKey of definition.permissions) {
      const permission = await prisma.permission.findUniqueOrThrow({
        where: { key: permissionKey },
      });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        create: { roleId: role.id, permissionId: permission.id },
        update: {},
      });
    }
  }
}

async function seedInterests() {
  for (const [key, label] of INTERESTS) {
    await prisma.interest.upsert({ where: { key }, create: { key, label }, update: { label } });
  }
}

async function seedUniversity(input: {
  slug: string;
  name: string;
  shortName: string;
  domain: string;
  campus: string;
  departments: string[];
}) {
  const university = await prisma.university.upsert({
    where: { slug: input.slug },
    create: {
      slug: input.slug,
      name: input.name,
      shortName: input.shortName,
      isActive: true,
      isPlatform: false,
    },
    update: { name: input.name, shortName: input.shortName },
  });

  await prisma.universityEmailDomain.upsert({
    where: { domain: input.domain },
    create: { universityId: university.id, domain: input.domain, verifiedAt: new Date() },
    update: { verifiedAt: new Date(), universityId: university.id },
  });

  await prisma.universityIdFormat.upsert({
    where: { universityId_key: { universityId: university.id, key: 'ROLL_YEAR_LETTER' } },
    create: {
      universityId: university.id,
      key: 'ROLL_YEAR_LETTER',
      description: 'Two-digit roll year, campus letter, hyphen, roll number',
      example: '22K-4189',
    },
    update: {},
  });
  await prisma.universityIdFormat.upsert({
    where: { universityId_key: { universityId: university.id, key: 'PROGRAM_YEAR_CODE' } },
    create: {
      universityId: university.id,
      key: 'PROGRAM_YEAR_CODE',
      description: 'Program, batch year, department code, roll number',
      example: 'FA26-BCS-019',
    },
    update: {},
  });

  await prisma.campus.upsert({
    where: { universityId_name: { universityId: university.id, name: input.campus } },
    create: { universityId: university.id, name: input.campus, city: 'Karachi' },
    update: {},
  });

  for (const code of input.departments) {
    await prisma.department.upsert({
      where: { universityId_code: { universityId: university.id, code } },
      create: { universityId: university.id, code, name: `${code} Department` },
      update: {},
    });
  }

  for (const year of [2022, 2023, 2024, 2025]) {
    await prisma.batch.upsert({
      where: { universityId_year: { universityId: university.id, year } },
      create: { universityId: university.id, year, label: `Batch ${year}` },
      update: {},
    });
  }

  return university;
}

async function seedRegistry(input: {
  universityId: string;
  entries: Array<{
    universityIdNumber: string;
    fullName: string;
    universityEmail: string;
    batchYear: number;
    departmentCode: string;
    sectionName: string;
    isAlumni?: boolean;
    graduationYear?: number;
  }>;
}) {
  for (const entry of input.entries) {
    await prisma.studentRegistryEntry.upsert({
      where: {
        universityId_universityIdNumber: {
          universityId: input.universityId,
          universityIdNumber: entry.universityIdNumber,
        },
      },
      create: {
        universityId: input.universityId,
        ...entry,
      },
      update: {
        fullName: entry.fullName,
        universityEmail: entry.universityEmail,
        batchYear: entry.batchYear,
        departmentCode: entry.departmentCode,
        sectionName: entry.sectionName,
        isAlumni: entry.isAlumni ?? false,
        graduationYear: entry.graduationYear,
      },
    });
  }
}

async function seedContent(input: {
  universityId: string;
  users: {
    admin: { id: string };
    faculty: { id: string };
    students: Array<{ id: string }>;
    alumni: { id: string };
  };
}) {
  const { universityId, users } = input;

  const existingPosts = await prisma.post.count({ where: { universityId } });
  if (existingPosts === 0) {
    const posts = [
      {
        authorId: users.faculty.id,
        kind: 'FACULTY' as const,
        title: 'Research assistantships open in the AI lab',
        body: 'We are looking for two final-year students to join a computer-vision project. Expect 8 hours per week, a stipend, and a co-authorship opportunity.',
        visibility: 'UNIVERSITY' as const,
      },
      {
        authorId: users.students[0]!.id,
        kind: 'ACHIEVEMENT' as const,
        title: 'Won the national hackathon',
        body: 'Our team built a campus lost-and-found app in 36 hours and took first place. Thank you to everyone who tested it.',
        visibility: 'UNIVERSITY' as const,
      },
      {
        authorId: users.alumni.id,
        kind: 'INTERNSHIP' as const,
        title: 'Referral: summer internship at a fintech',
        body: 'My company is opening software engineering internships. I can refer current students. Drop a comment with your stack.',
        visibility: 'UNIVERSITY' as const,
      },
      {
        authorId: users.students[1]!.id,
        kind: 'REEL' as const,
        title: 'A day in the life of a final-year student',
        body: 'From 8am labs to the rooftop chai break.',
        visibility: 'UNIVERSITY' as const,
      },
    ];
    for (const post of posts) {
      await prisma.post.create({
        data: {
          universityId,
          ...post,
          moderationStatus: 'APPROVED',
          media:
            post.kind === 'REEL'
              ? {
                  create: [
                    {
                      url: 'https://cdn.quadra.local/demo/reel-1.mp4',
                      type: 'video',
                      width: 1080,
                      height: 1920,
                      alt: 'Campus day reel',
                    },
                  ],
                }
              : undefined,
        },
      });
    }
    const firstPost = await prisma.post.findFirstOrThrow({
      where: { universityId, kind: 'ACHIEVEMENT' },
      orderBy: { createdAt: 'desc' },
    });
    await prisma.comment.create({
      data: {
        postId: firstPost.id,
        authorId: users.students[1]!.id,
        body: 'Congratulations! This is huge.',
      },
    });
    await prisma.post.update({
      where: { id: firstPost.id },
      data: { commentCount: { increment: 1 }, likeCount: 3 },
    });
    await prisma.reaction.create({
      data: { postId: firstPost.id, userId: users.students[1]!.id, type: 'CELEBRATE' },
    });
  }

  const existingGroups = await prisma.group.count({ where: { universityId } });
  if (existingGroups > 0) {
    const group = await prisma.group.findFirst({
      where: { universityId, type: 'SECTION' },
      orderBy: { createdAt: 'asc' },
    });
    if (group) {
      const messages = await prisma.chatMessage.count({ where: { groupId: group.id } });
      if (messages === 0) {
        await prisma.chatMessage.create({
          data: {
            groupId: group.id,
            authorId: users.students[0]!.id,
            body: 'Welcome to the section chat. Use this space for class notes and deadlines.',
          },
        });
        await prisma.chatMessage.create({
          data: {
            groupId: group.id,
            authorId: users.students[1]!.id,
            body: 'Has anyone got the OS lab manual for tomorrow?',
          },
        });
      }
    }
  }

  const society = await prisma.society.upsert({
    where: { universityId_slug: { universityId, slug: 'computing-society' } },
    create: {
      universityId,
      name: 'Computing Society',
      slug: 'computing-society',
      description: 'Student-led tech talks, hackathons, and workshops.',
      adminUserId: users.students[0]!.id,
    },
    update: {},
  });
  for (const user of [users.students[0]!, users.students[1]!, users.alumni]) {
    await prisma.societyMembership.upsert({
      where: { societyId_userId: { societyId: society.id, userId: user.id } },
      create: {
        societyId: society.id,
        userId: user.id,
        role: user.id === users.students[0]!.id ? 'ADMIN' : 'MEMBER',
      },
      update: {},
    });
  }
  const announcementCount = await prisma.announcement.count({ where: { societyId: society.id } });
  if (announcementCount === 0) {
    await prisma.announcement.create({
      data: {
        societyId: society.id,
        authorId: users.students[0]!.id,
        title: 'Hackathon registrations open',
        body: 'Form a team of up to four and register by Friday. Beginners are welcome and mentors will be available.',
      },
    });
  }
  const eventCount = await prisma.societyEvent.count({ where: { societyId: society.id } });
  if (eventCount === 0) {
    await prisma.societyEvent.create({
      data: {
        societyId: society.id,
        title: 'Intro to cloud workshop',
        description: 'Hands-on workshop. Bring a laptop.',
        startsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        location: 'CS Lab 2',
      },
    });
  }

  const existingSocieties = await prisma.society.count({ where: { universityId } });
  if (existingSocieties > 0) {
    const electionCount = await prisma.election.count({ where: { universityId } });
    if (electionCount === 0) {
      const election = await prisma.election.create({
        data: {
          universityId,
          societyId: society.id,
          title: 'Computing Society President 2026',
          description: 'One member, one vote. Results are published after the ballot closes.',
          startsAt: new Date(Date.now() - 60 * 60 * 1000),
          endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          status: 'OPEN',
        },
      });
      await prisma.candidate.createMany({
        data: [
          {
            electionId: election.id,
            userId: users.students[0]!.id,
            manifesto: 'More labs, more mentors, more shipping.',
          },
          {
            electionId: election.id,
            userId: users.students[1]!.id,
            manifesto: 'A society that listens and publishes its budget.',
          },
        ],
      });
    }
  }

  const noticeCount = await prisma.notice.count({ where: { universityId } });
  if (noticeCount === 0) {
    await prisma.notice.createMany({
      data: [
        {
          universityId,
          authorId: users.admin.id,
          title: 'Mid-term examination schedule published',
          body: 'The provisional schedule is available on the student portal. Report clashes to the registrar within three working days.',
          category: 'EXAM',
          pinned: true,
        },
        {
          universityId,
          authorId: users.admin.id,
          title: 'Merit scholarship applications open',
          body: 'Applications close on the 30th. Submit transcripts and a one-page statement through the portal.',
          category: 'SCHOLARSHIP',
        },
        {
          universityId,
          authorId: users.admin.id,
          title: '48-hour campus hackathon',
          body: 'Register a team of up to four. Themes: campus life, sustainability, and accessible education.',
          category: 'HACKATHON',
        },
      ],
    });
  }

  const labCount = await prisma.facultyLab.count({ where: { universityId } });
  if (labCount === 0) {
    await prisma.facultyLab.create({
      data: {
        universityId,
        facultyId: users.faculty.id,
        title: 'Human-centred AI lab',
        description:
          'Work on accessible interfaces and responsible model evaluation. Two positions for final-year students.',
        positions: 2,
      },
    });
    await prisma.facultyLab.create({
      data: {
        universityId,
        facultyId: users.faculty.id,
        title: 'Embedded systems lab',
        description: 'Prototype low-power sensors for campus sustainability projects.',
        positions: 1,
      },
    });
  }

  const rideCount = await prisma.carpoolRide.count({ where: { universityId } });
  if (rideCount === 0) {
    const departureAt = new Date(Date.now() + 8 * 60 * 60 * 1000);
    await prisma.carpoolRide.create({
      data: {
        universityId,
        driverId: users.students[0]!.id,
        departure: 'Main Campus Gate',
        destination: 'Clifton',
        departureAt,
        lifespanType: 'DAILY',
        seatsTotal: 3,
        seatsAvailable: 2,
        fuelSplitCents: 25000,
        notes: 'Leaving after the 5pm class. One seat already taken.',
      },
    });
  }

  const listingCount = await prisma.listing.count({ where: { universityId } });
  if (listingCount === 0) {
    await prisma.listing.create({
      data: {
        universityId,
        sellerId: users.students[1]!.id,
        title: 'Scientific calculator (like new)',
        description: 'Casio fx-991. Used for one semester, all functions working.',
        priceCents: 450000,
        category: 'Electronics',
        condition: 'LIKE_NEW',
      },
    });
    await prisma.listing.create({
      data: {
        universityId,
        sellerId: users.alumni.id,
        title: 'Data structures and algorithms textbook',
        description: 'Cormen CLRS, third edition. Some highlighting in early chapters.',
        priceCents: 180000,
        category: 'Books',
        condition: 'GOOD',
      },
    });
  }

  const startupCount = await prisma.startup.count({ where: { universityId } });
  if (startupCount === 0) {
    await prisma.startup.create({
      data: {
        universityId,
        founderId: users.students[0]!.id,
        name: 'CampusCart',
        tagline: 'Group buying for hostel essentials',
        problem: 'Students overpay for small everyday items because they buy alone.',
        solution: 'A weekly pooled order per hostel block with one delivery and shared savings.',
        skillsNeeded: ['React Native', 'Operations', 'Growth'],
        supportGoalCents: 5000000,
      },
    });
  }

  const boostCount = await prisma.boostCampaign.count({ where: { universityId } });
  if (boostCount === 0) {
    const listing = await prisma.listing.findFirst({ where: { universityId } });
    if (listing) {
      await prisma.boostCampaign.create({
        data: {
          universityId,
          ownerId: listing.sellerId,
          targetType: 'LISTING',
          targetId: listing.id,
          plan: 'SPARK',
          audience: 'Entire university',
          startsAt: new Date(),
          endsAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          priceCents: 15000,
          status: 'ACTIVE',
          simulatedImpressions: 320,
          simulatedClicks: 18,
        },
      });
    }
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error('Refusing to seed production. Set ALLOW_PROD_SEED=true to override.');
  }
  console.log('Seeding QUADRA demo data...');
  await seedRbac();
  await seedInterests();

  const quadra = await seedUniversity({
    slug: 'quadra',
    name: 'QUADRA Demo University',
    shortName: 'QDU',
    domain: 'quadra.edu.pk',
    campus: 'Main Campus',
    departments: ['BCS', 'BEE', 'BBA'],
  });
  const metro = await seedUniversity({
    slug: 'metro',
    name: 'Metro City University',
    shortName: 'MCU',
    domain: 'metro.edu.pk',
    campus: 'City Campus',
    departments: ['BCS', 'BBA'],
  });

  const quadraRegistry = [
    {
      universityIdNumber: '22K-4189',
      fullName: 'Ayesha Khan',
      universityEmail: 'ayesha@quadra.edu.pk',
      batchYear: 2022,
      departmentCode: 'BCS',
      sectionName: 'A',
    },
    {
      universityIdNumber: '22K-4190',
      fullName: 'Bilal Ahmed',
      universityEmail: 'bilal@quadra.edu.pk',
      batchYear: 2022,
      departmentCode: 'BCS',
      sectionName: 'A',
    },
    {
      universityIdNumber: '23K-2201',
      fullName: 'Sana Malik',
      universityEmail: 'sana@quadra.edu.pk',
      batchYear: 2023,
      departmentCode: 'BEE',
      sectionName: 'B',
    },
    {
      universityIdNumber: '21K-1001',
      fullName: 'Hamza Raza',
      universityEmail: 'hamza@quadra.edu.pk',
      batchYear: 2021,
      departmentCode: 'BCS',
      sectionName: 'A',
      isAlumni: true,
      graduationYear: 2025,
    },
    {
      universityIdNumber: 'FA26-BCS-019',
      fullName: 'Dr. Fatima Noor',
      universityEmail: 'fatima@quadra.edu.pk',
      batchYear: 2026,
      departmentCode: 'BCS',
      sectionName: 'Faculty',
    },
    {
      universityIdNumber: 'ADM-0001',
      fullName: 'Quadra Administrator',
      universityEmail: 'admin@quadra.edu.pk',
      batchYear: 2026,
      departmentCode: 'BCS',
      sectionName: 'Admin',
    },
  ];
  const metroRegistry = [
    {
      universityIdNumber: 'MC-1001',
      fullName: 'Usman Tariq',
      universityEmail: 'usman@metro.edu.pk',
      batchYear: 2023,
      departmentCode: 'BCS',
      sectionName: 'A',
    },
    {
      universityIdNumber: 'MC-1002',
      fullName: 'Hira Sheikh',
      universityEmail: 'hira@metro.edu.pk',
      batchYear: 2022,
      departmentCode: 'BBA',
      sectionName: 'B',
    },
    {
      universityIdNumber: 'MC-ADM-1',
      fullName: 'Metro Administrator',
      universityEmail: 'admin@metro.edu.pk',
      batchYear: 2026,
      departmentCode: 'BCS',
      sectionName: 'Admin',
    },
  ];

  await seedRegistry({ universityId: quadra.id, entries: quadraRegistry });
  await seedRegistry({ universityId: metro.id, entries: metroRegistry });

  const ayesha = await ensureUser({
    universityId: quadra.id,
    universityIdNumber: '22K-4189',
    email: 'ayesha@quadra.edu.pk',
    displayName: 'Ayesha Khan',
    headline: 'CS senior · product and AI',
    roleKey: 'STUDENT',
    registry: { fullName: 'Ayesha Khan', batchYear: 2022, departmentCode: 'BCS', sectionName: 'A' },
    interests: ['technology', 'artificial-intelligence', 'entrepreneurship'],
    city: 'Karachi',
  });
  const bilal = await ensureUser({
    universityId: quadra.id,
    universityIdNumber: '22K-4190',
    email: 'bilal@quadra.edu.pk',
    displayName: 'Bilal Ahmed',
    headline: 'Backend developer · open source',
    roleKey: 'STUDENT',
    registry: { fullName: 'Bilal Ahmed', batchYear: 2022, departmentCode: 'BCS', sectionName: 'A' },
    interests: ['technology', 'sports'],
  });
  const sana = await ensureUser({
    universityId: quadra.id,
    universityIdNumber: '23K-2201',
    email: 'sana@quadra.edu.pk',
    displayName: 'Sana Malik',
    headline: 'Electrical engineering · robotics',
    roleKey: 'STUDENT',
    registry: { fullName: 'Sana Malik', batchYear: 2023, departmentCode: 'BEE', sectionName: 'B' },
    interests: ['research', 'technology', 'volunteering'],
  });
  const hamza = await ensureUser({
    universityId: quadra.id,
    universityIdNumber: '21K-1001',
    email: 'hamza@quadra.edu.pk',
    displayName: 'Hamza Raza',
    headline: 'Software engineer · QUADRA alumni',
    roleKey: 'ALUMNI',
    registry: {
      fullName: 'Hamza Raza',
      batchYear: 2021,
      departmentCode: 'BCS',
      sectionName: 'A',
      isAlumni: true,
      graduationYear: 2025,
    },
    interests: ['entrepreneurship', 'finance'],
    currentRole: 'Software Engineer',
    company: 'Systems Ltd',
  });
  const fatima = await ensureUser({
    universityId: quadra.id,
    universityIdNumber: 'FA26-BCS-019',
    email: 'fatima@quadra.edu.pk',
    displayName: 'Dr. Fatima Noor',
    headline: 'Faculty · human-centred AI',
    roleKey: 'FACULTY',
    registry: {
      fullName: 'Dr. Fatima Noor',
      batchYear: 2026,
      departmentCode: 'BCS',
      sectionName: 'Faculty',
    },
    interests: ['research', 'artificial-intelligence'],
  });
  const quadraAdmin = await ensureUser({
    universityId: quadra.id,
    universityIdNumber: 'ADM-0001',
    email: 'admin@quadra.edu.pk',
    displayName: 'Quadra Administrator',
    headline: 'Platform administrator',
    roleKey: 'ADMIN',
    registry: {
      fullName: 'Quadra Administrator',
      batchYear: 2026,
      departmentCode: 'BCS',
      sectionName: 'Admin',
    },
    isPlatformAdmin: true,
  });

  const usman = await ensureUser({
    universityId: metro.id,
    universityIdNumber: 'MC-1001',
    email: 'usman@metro.edu.pk',
    displayName: 'Usman Tariq',
    headline: 'CS student at Metro',
    roleKey: 'STUDENT',
    registry: { fullName: 'Usman Tariq', batchYear: 2023, departmentCode: 'BCS', sectionName: 'A' },
    interests: ['sports', 'music'],
  });
  const hira = await ensureUser({
    universityId: metro.id,
    universityIdNumber: 'MC-1002',
    email: 'hira@metro.edu.pk',
    displayName: 'Hira Sheikh',
    headline: 'Business student · marketing',
    roleKey: 'STUDENT',
    registry: { fullName: 'Hira Sheikh', batchYear: 2022, departmentCode: 'BBA', sectionName: 'B' },
    interests: ['design', 'entrepreneurship'],
  });
  const metroAdmin = await ensureUser({
    universityId: metro.id,
    universityIdNumber: 'MC-ADM-1',
    email: 'admin@metro.edu.pk',
    displayName: 'Metro Administrator',
    headline: 'University administrator',
    roleKey: 'ADMIN',
    registry: {
      fullName: 'Metro Administrator',
      batchYear: 2026,
      departmentCode: 'BCS',
      sectionName: 'Admin',
    },
  });

  await seedContent({
    universityId: quadra.id,
    users: {
      admin: quadraAdmin,
      faculty: fatima,
      students: [ayesha, bilal, sana],
      alumni: hamza,
    },
  });
  await seedContent({
    universityId: metro.id,
    users: {
      admin: metroAdmin,
      faculty: metroAdmin,
      students: [usman, hira],
      alumni: usman,
    },
  });

  console.log('Seed complete.');
  console.log('Demo accounts (password: ' + PASSWORD + '):');
  console.log('  Platform admin : admin@quadra.edu.pk');
  console.log('  University admin: admin@metro.edu.pk');
  console.log('  Student        : ayesha@quadra.edu.pk');
  console.log('  Alumni         : hamza@quadra.edu.pk');
  console.log('  Faculty        : fatima@quadra.edu.pk');
  console.log('  Metro student  : usman@metro.edu.pk');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
