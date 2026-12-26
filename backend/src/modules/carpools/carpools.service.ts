import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import type { AuthContext } from '../../types/auth.js';
import { createNotification } from '../notifications/notifications.service.js';

export interface CarpoolFilters extends PageQuery {
  femaleOnly?: boolean;
  sameBatch?: boolean;
  daily?: boolean;
  todayOnly?: boolean;
  q?: string;
}

async function userGender(userId: string) {
  const profile = await prisma.userPrivateProfile.findUnique({ where: { userId } });
  return profile?.gender ?? 'UNDISCLOSED';
}

async function batchYearFor(auth: AuthContext) {
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { universityIdNumber: true, universityId: true },
  });
  if (!user?.universityIdNumber) return null;
  const registry = await prisma.studentRegistryEntry.findUnique({
    where: {
      universityId_universityIdNumber: {
        universityId: user.universityId,
        universityIdNumber: user.universityIdNumber,
      },
    },
  });
  return registry?.batchYear ?? null;
}

function rideInclude() {
  return {
    driver: {
      include: {
        profile: true,
        privateProfile: true,
        emails: { where: { type: 'UNIVERSITY', retiredAt: null }, take: 1 },
      },
    },
    bookings: {
      where: { status: 'CONFIRMED' },
      select: { id: true, passengerId: true, seats: true, status: true, createdAt: true },
    },
  } satisfies Prisma.CarpoolRideInclude;
}

function mapRide(ride: Prisma.CarpoolRideGetPayload<{ include: ReturnType<typeof rideInclude> }>) {
  return {
    id: ride.id,
    departure: ride.departure,
    destination: ride.destination,
    departureAt: ride.departureAt,
    lifespanType: ride.lifespanType,
    customUntil: ride.customUntil,
    seatsTotal: ride.seatsTotal,
    seatsAvailable: ride.seatsAvailable,
    fuelSplitCents: ride.fuelSplitCents,
    femaleOnly: ride.femaleOnly,
    sameBatchOnly: ride.sameBatchOnly,
    status: ride.status,
    notes: ride.notes,
    createdAt: ride.createdAt,
    driver: {
      id: ride.driver.id,
      displayName: ride.driver.profile?.displayName ?? 'QUADRA member',
      universityIdNumber: ride.driver.universityIdNumber,
      avatarUrl: ride.driver.profile?.avatarUrl ?? null,
      genderVerified: Boolean(ride.driver.privateProfile?.genderVerifiedAt),
    },
    bookings: ride.bookings,
  };
}

export async function listRides(auth: AuthContext, filters: CarpoolFilters) {
  const where: Prisma.CarpoolRideWhereInput = {
    universityId: auth.universityId,
    status: 'OPEN',
    departureAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
  };
  if (filters.femaleOnly) where.femaleOnly = true;
  if (filters.daily) where.lifespanType = 'DAILY';
  if (filters.todayOnly) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    where.departureAt = { gte: start, lt: end };
  }
  if (filters.q) {
    where.OR = [
      { departure: { contains: filters.q, mode: 'insensitive' } },
      { destination: { contains: filters.q, mode: 'insensitive' } },
    ];
  }
  const gender = await userGender(auth.userId);
  if (!filters.femaleOnly && gender !== 'FEMALE') {
    where.NOT = { femaleOnly: true };
  }
  if (filters.sameBatch) {
    const year = await batchYearFor(auth);
    if (!year) throw badRequest('Your batch is not set');
    const registries = await prisma.studentRegistryEntry.findMany({
      where: { universityId: auth.universityId, batchYear: year },
      select: { universityIdNumber: true },
    });
    const users = await prisma.user.findMany({
      where: {
        universityId: auth.universityId,
        universityIdNumber: { in: registries.map((entry) => entry.universityIdNumber) },
      },
      select: { id: true },
    });
    where.driverId = { in: users.map((user) => user.id) };
  }

  const rides = await prisma.carpoolRide.findMany({
    where,
    orderBy: [{ departureAt: 'asc' }, { id: 'asc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: rideInclude(),
  });
  return { ...pageResult(rides, filters.limit), items: rides.map(mapRide) };
}

export async function createRide(
  auth: AuthContext,
  input: {
    departure: string;
    destination: string;
    departureAt: string;
    lifespanType: 'TODAY' | 'CUSTOM_DATE' | 'DAILY';
    customUntil?: string;
    seatsTotal: number;
    fuelSplitCents: number;
    femaleOnly?: boolean;
    sameBatchOnly?: boolean;
    notes?: string;
  },
) {
  const departureAt = new Date(input.departureAt);
  if (Number.isNaN(departureAt.getTime()) || departureAt <= new Date()) {
    throw badRequest('Departure time must be in the future');
  }
  if (input.seatsTotal < 1 || input.seatsTotal > 8)
    throw badRequest('Seats must be between 1 and 8');
  if (input.fuelSplitCents < 0 || input.fuelSplitCents > 100_000)
    throw badRequest('Invalid fuel split');
  if (input.femaleOnly) {
    const profile = await prisma.userPrivateProfile.findUnique({ where: { userId: auth.userId } });
    if (profile?.gender !== 'FEMALE' || !profile.genderVerifiedAt) {
      throw forbidden('Female-only rides require a verified female profile');
    }
  }
  let customUntil: Date | undefined;
  if (input.lifespanType === 'CUSTOM_DATE') {
    if (!input.customUntil) throw badRequest('customUntil is required for CUSTOM_DATE rides');
    customUntil = new Date(input.customUntil);
    if (Number.isNaN(customUntil.getTime()) || customUntil <= departureAt) {
      throw badRequest('customUntil must be after departure time');
    }
  }
  const ride = await prisma.carpoolRide.create({
    data: {
      universityId: auth.universityId,
      driverId: auth.userId,
      departure: input.departure.trim(),
      destination: input.destination.trim(),
      departureAt,
      lifespanType: input.lifespanType,
      customUntil,
      seatsTotal: input.seatsTotal,
      seatsAvailable: input.seatsTotal,
      fuelSplitCents: input.fuelSplitCents,
      femaleOnly: input.femaleOnly ?? false,
      sameBatchOnly: input.sameBatchOnly ?? false,
      notes: input.notes?.trim(),
    },
    include: rideInclude(),
  });
  writeAudit({
    actorId: auth.userId,
    action: 'CARPOOL_CREATED',
    entityType: 'CarpoolRide',
    entityId: ride.id,
  });
  return mapRide(ride);
}

export async function getRide(auth: AuthContext, rideId: string) {
  const ride = await prisma.carpoolRide.findFirst({
    where: { id: rideId, universityId: auth.universityId },
    include: rideInclude(),
  });
  if (!ride) throw notFound('Ride not found');
  return mapRide(ride);
}

export async function bookRide(auth: AuthContext, rideId: string, seats: number) {
  if (seats < 1 || seats > 4) throw badRequest('You can book between 1 and 4 seats');
  const ride = await prisma.carpoolRide.findFirst({
    where: { id: rideId, universityId: auth.universityId },
  });
  if (!ride) throw notFound('Ride not found');
  if (ride.driverId === auth.userId) throw badRequest('You cannot book your own ride');
  if (ride.status !== 'OPEN') throw conflict('Ride is not open');
  if (ride.departureAt <= new Date()) throw badRequest('Ride has already departed');

  if (ride.femaleOnly) {
    const profile = await prisma.userPrivateProfile.findUnique({ where: { userId: auth.userId } });
    if (profile?.gender !== 'FEMALE' || !profile.genderVerifiedAt) {
      throw forbidden('This ride is restricted to verified female students');
    }
  }
  if (ride.sameBatchOnly) {
    const [passengerYear, driverYear] = await Promise.all([
      batchYearFor(auth),
      (async () => {
        const driver = await prisma.user.findUnique({
          where: { id: ride.driverId },
          select: { universityIdNumber: true, universityId: true },
        });
        if (!driver?.universityIdNumber) return null;
        const registry = await prisma.studentRegistryEntry.findUnique({
          where: {
            universityId_universityIdNumber: {
              universityId: driver.universityId,
              universityIdNumber: driver.universityIdNumber,
            },
          },
        });
        return registry?.batchYear ?? null;
      })(),
    ]);
    if (!passengerYear || !driverYear || passengerYear !== driverYear) {
      throw forbidden('This ride is restricted to the same batch');
    }
  }

  const booking = await prisma.$transaction(async (tx) => {
    const updated = await tx.carpoolRide.updateMany({
      where: {
        id: rideId,
        status: 'OPEN',
        seatsAvailable: { gte: seats },
      },
      data: { seatsAvailable: { decrement: seats } },
    });
    if (updated.count === 0) throw conflict('Not enough seats available');
    const created = await tx.carpoolBooking.create({
      data: { rideId, passengerId: auth.userId, seats },
    });
    const remaining = await tx.carpoolRide.findUniqueOrThrow({
      where: { id: rideId },
      select: { seatsAvailable: true },
    });
    if (remaining.seatsAvailable === 0) {
      await tx.carpoolRide.update({ where: { id: rideId }, data: { status: 'FULL' } });
    }
    return created;
  });

  await createNotification({
    universityId: auth.universityId,
    userId: ride.driverId,
    type: 'CARPOOL',
    title: 'New carpool booking',
    body: `A verified student booked ${seats} seat(s) on your ride to ${ride.destination}.`,
    data: { rideId, bookingId: booking.id },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'CARPOOL_BOOKED',
    entityType: 'CarpoolBooking',
    entityId: booking.id,
    metadata: { rideId, seats },
  });
  return { bookingId: booking.id, seats, rideId };
}

export async function cancelBooking(auth: AuthContext, rideId: string, bookingId: string) {
  const booking = await prisma.carpoolBooking.findFirst({
    where: { id: bookingId, rideId, passengerId: auth.userId, status: 'CONFIRMED' },
  });
  if (!booking) throw notFound('Booking not found');
  await prisma.$transaction(async (tx) => {
    await tx.carpoolBooking.update({
      where: { id: booking.id },
      data: { status: 'CANCELLED' },
    });
    await tx.carpoolRide.update({
      where: { id: rideId },
      data: { seatsAvailable: { increment: booking.seats }, status: 'OPEN' },
    });
  });
  writeAudit({
    actorId: auth.userId,
    action: 'CARPOOL_BOOKING_CANCELLED',
    entityType: 'CarpoolBooking',
    entityId: booking.id,
  });
  return { cancelled: true, bookingId };
}

export async function myCarpools(auth: AuthContext) {
  const [driving, bookings] = await Promise.all([
    prisma.carpoolRide.findMany({
      where: { driverId: auth.userId, universityId: auth.universityId },
      orderBy: { departureAt: 'desc' },
      take: 50,
      include: rideInclude(),
    }),
    prisma.carpoolBooking.findMany({
      where: { passengerId: auth.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { ride: { include: rideInclude() } },
    }),
  ]);
  return {
    driving: driving.map(mapRide),
    booked: bookings.map((booking) => ({
      ...booking,
      ride: mapRide(booking.ride),
    })),
  };
}
