import { prisma } from '@config/database';
import { redisClient, CacheKeys } from '@config/redis';
import { logger } from '@config/logger';

const CACHE_TTL = 300;

// ─── Experience Search ────────────────────────────────────────────────────────

export interface ExperienceSearchParams {
  q?: string; category?: string; priceMin?: number; priceMax?: number;
  lat?: number; lng?: number; radiusKm?: number;
  dateStart?: string; dateEnd?: string;
  page?: number; limit?: number;
  sortBy?: 'price_asc' | 'price_desc' | 'rating' | 'newest';
}

export const searchExperiences = async (params: ExperienceSearchParams) => {
  const { q, category, priceMin, priceMax, lat, lng, radiusKm = 50, page = 1, limit = 20, sortBy = 'newest' } = params;

  const cacheKey = CacheKeys.searchResults(`exp:${JSON.stringify(params)}`);
  const cached = await redisClient.get(cacheKey).catch(() => null);
  if (cached) return JSON.parse(cached);

  const where: any = { status: 'LIVE' };
  if (category) where.category = category;
  if (priceMin !== undefined) where.basePrice = { gte: priceMin };
  if (priceMax !== undefined) where.basePrice = { ...where.basePrice, lte: priceMax };
  if (q) where.OR = [
    { title: { contains: q, mode: 'insensitive' } },
    { description: { contains: q, mode: 'insensitive' } },
    { category: { contains: q, mode: 'insensitive' } },
  ];

  // Spatial filter
  if (lat !== undefined && lng !== undefined) {
    try {
      const rows = await prisma.$queryRawUnsafe<Array<{ id: string }>>(
        `SELECT id FROM "experiences"
         WHERE status = 'LIVE'
           AND ST_DWithin(
             ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography,
             ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
             ${radiusKm * 1000}
           )`,
      );
      const ids = rows.map((r) => r.id);
      if (ids.length === 0) {
        const result = { items: [], total: 0, page, limit };
        await redisClient.set(cacheKey, JSON.stringify(result), 'EX', CACHE_TTL).catch(() => {});
        return result;
      }
      where.id = { in: ids };
    } catch (err) {
      logger.warn('PostGIS unavailable, falling back to bounding-box filter', err);
      where.latitude = { gte: lat - radiusKm / 111, lte: lat + radiusKm / 111 };
      where.longitude = { gte: lng - radiusKm / 111, lte: lng + radiusKm / 111 };
    }
  }

  const orderBy: any =
    sortBy === 'price_asc' ? { basePrice: 'asc' }
    : sortBy === 'price_desc' ? { basePrice: 'desc' }
    : sortBy === 'rating' ? { rating: 'desc' }
    : { createdAt: 'desc' };

  const [items, total] = await Promise.all([
    prisma.experience.findMany({
      where, skip: (page - 1) * limit, take: limit, orderBy,
      include: {
        guide: {
          select: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } },
        },
        _count: { select: { bookings: true } },
      },
    }),
    prisma.experience.count({ where }),
  ]);

  const result = { items, total, page, limit };
  await redisClient.set(cacheKey, JSON.stringify(result), 'EX', CACHE_TTL).catch(() => {});
  return result;
};

// ─── Nearby Accommodations ────────────────────────────────────────────────────

export const searchNearbyStays = async (params: {
  lat: number; lng: number; radiusKm?: number;
  checkIn?: string; checkOut?: string; minGuests?: number;
  page?: number; limit?: number;
}) => {
  const { lat, lng, radiusKm = 20, checkIn, checkOut, minGuests = 1, page = 1, limit = 20 } = params;

  const where: any = {
    isActive: true,
    availableInventory: { gte: 1 },
    capacity: { gte: minGuests },
    stayProvider: { verificationStatus: 'VERIFIED', isActive: true },
    // Bounding box on the stayProvider's coords
    stayProvider: {
      verificationStatus: 'VERIFIED',
      isActive: true,
      latitude: { gte: lat - radiusKm / 111, lte: lat + radiusKm / 111 },
      longitude: { gte: lng - radiusKm / 111, lte: lng + radiusKm / 111 },
    },
  };

  if (checkIn && checkOut) {
    where.NOT = {
      reservations: {
        some: {
          status: { notIn: ['CANCELLED', 'CHECKED_OUT'] },
          checkInDate: { lte: new Date(checkOut) },
          checkOutDate: { gte: new Date(checkIn) },
        },
      },
    };
  }

  const [items, total] = await Promise.all([
    prisma.room.findMany({
      where, skip: (page - 1) * limit, take: limit, orderBy: { pricePerNight: 'asc' },
      include: {
        stayProvider: {
          select: {
            propertyName: true, address: true, latitude: true, longitude: true,
          },
        },
      },
    }),
    prisma.room.count({ where }),
  ]);
  return { items, total, page, limit };
};

// ─── Nearby Drivers ───────────────────────────────────────────────────────────

export const searchNearbyDrivers = async (params: {
  lat: number; lng: number; radiusKm?: number; page?: number; limit?: number;
}) => {
  const { lat, lng, radiusKm = 10, page = 1, limit = 20 } = params;

  // Try Redis geo index first (real-time online drivers)
  const geoResults = await (redisClient as any)
    .georadius('drivers:geo', lng, lat, radiusKm, 'km', 'WITHCOORD', 'WITHDIST', 'ASC', 'COUNT', limit)
    .catch(() => [] as any[]);

  if (Array.isArray(geoResults) && geoResults.length > 0) {
    const driverUserIds = geoResults.map((r: any[]) => r[0] as string);
    const drivers = await prisma.driverProfile.findMany({
      where: { userId: { in: driverUserIds }, isOnline: true, verificationStatus: 'VERIFIED' },
      select: {
        id: true, userId: true, vehicleType: true, pricePerKm: true, vehiclePlate: true,
        vehicleCapacity: true, rating: true,
        user: { select: { firstName: true, lastName: true, avatarUrl: true } },
      },
    });
    const distMap: Record<string, string> = Object.fromEntries(geoResults.map((r: any[]) => [r[0], r[1]]));
    return {
      items: drivers.map((d) => ({ ...d, distanceKm: parseFloat(distMap[d.userId] ?? '0') })),
      total: drivers.length, page, limit, source: 'realtime',
    };
  }

  // Fallback: bounding-box DB query
  const where: any = {
    isOnline: true, verificationStatus: 'VERIFIED',
    homeLatitude: { gte: lat - radiusKm / 111, lte: lat + radiusKm / 111 },
    homeLongitude: { gte: lng - radiusKm / 111, lte: lng + radiusKm / 111 },
  };
  const [items, total] = await Promise.all([
    prisma.driverProfile.findMany({
      where, skip: (page - 1) * limit, take: limit,
      select: {
        id: true, userId: true, vehicleType: true, pricePerKm: true, vehiclePlate: true,
        vehicleCapacity: true, rating: true,
        user: { select: { firstName: true, lastName: true, avatarUrl: true } },
      },
    }),
    prisma.driverProfile.count({ where }),
  ]);
  return { items, total, page, limit, source: 'db' };
};
