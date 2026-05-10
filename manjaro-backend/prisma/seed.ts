/**
 * Manjaro — Database Seed (Rich Demo Data)
 * Run with: npm run db:seed
 *
 * Includes: users, experiences (correct currencies per region), rooms,
 * bookings, chat rooms + messages, support tickets, disputes, reviews,
 * notifications, panic alerts (SOS).
 */

import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱  Starting database seed...\n');

  // ─── Super Admin ───────────────────────────────────────────────────────────
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@manjaro.travel';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword) {
    throw new Error('SEED_ADMIN_PASSWORD env variable is required. Set it before running the seed.');
  }

  const hashedPw = await argon2.hash(adminPassword, { type: argon2.argon2id });

  const superAdmin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      firstName: 'Super',
      lastName: 'Admin',
      passwordHash: hashedPw,
      role: UserRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      wallet: {
        create: {
          availableBalance: 0,
          pendingBalance: 0,
          escrowBalance: 0,
          currency: 'USD',
        },
      },
      staffProfile: {
        create: {
          region: 'Global',
          jurisdiction: 'ALL',
        },
      },
    },
    select: { id: true, email: true, role: true },
  });

  console.log(`✓  Super Admin: ${superAdmin.email} (${superAdmin.id})`);

  // ─── Platform Settings ─────────────────────────────────────────────────────
  const defaultSettings = [
    { key: 'commission_rate', value: { rate: 10, unit: 'percent' }, description: 'Platform commission charged on each booking (%)' },
    { key: 'service_fee', value: { amount: 2, unit: 'percent' }, description: 'Service fee added to traveler total (%)' },
    { key: 'escrow_release_hours', value: { hours: 24 }, description: 'Hours after trip completion before escrow auto-releases' },
    { key: 'dispute_window_hours', value: { hours: 24 }, description: 'Hours traveler has to raise a dispute after completion' },
    { key: 'ride_base_price_per_km', value: { amount: 150, currency: 'KES' }, description: 'Default base price per km for rides' },
    { key: 'max_file_size_mb', value: { images: 5, documents: 10, videos: 200 }, description: 'Maximum file upload sizes in megabytes' },
    {
      key: 'allowed_experience_categories',
      value: { categories: ['Safari', 'Beach', 'Mountain', 'Cultural', 'Adventure', 'Wildlife', 'Historical', 'Culinary', 'Water Sports', 'Hiking', 'Photography', 'City Tour'] },
      description: 'List of allowed experience/trip categories',
    },
    { key: 'supported_currencies', value: { currencies: ['USD', 'TZS', 'KES', 'GHS', 'ZAR', 'EUR', 'GBP', 'AED'] }, description: 'Currencies supported on the platform' },
    {
      key: 'kyc_required_documents',
      value: {
        guide: ['government_id', 'selfie', 'guide_license'],
        driver: ['government_id', 'selfie', 'drivers_license', 'vehicle_registration', 'insurance'],
        stay_provider: ['government_id', 'property_proof', 'business_registration'],
      },
      description: 'Required KYC documents per partner type',
    },
    { key: 'private_booking_offer_expiry_hours', value: { hours: 48 }, description: 'Hours before a guide offer on a private booking request expires' },
  ];

  for (const setting of defaultSettings) {
    await prisma.platformSettings.upsert({
      where: { key: setting.key },
      update: { value: setting.value, description: setting.description, updatedBy: superAdmin.id },
      create: { key: setting.key, value: setting.value, description: setting.description, updatedBy: superAdmin.id },
    });
    console.log(`  ✓  Setting: ${setting.key}`);
  }
  console.log('\n✅  Platform settings seeded');

  // ─── Demo Users (dev only) ─────────────────────────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    console.log('\n📦  Seeding demo users (non-production)...');

    const demoUsers = [
      { email: 'traveler@demo.com',  firstName: 'Alice',    lastName: 'Traveler',     role: UserRole.TRAVELER },
      { email: 'fatima@demo.com',    firstName: 'Fatima',   lastName: 'Al-Rashid',    role: UserRole.TRAVELER },
      { email: 'alex@demo.com',      firstName: 'Alex',     lastName: 'Wong',         role: UserRole.TRAVELER },
      { email: 'sarah@demo.com',     firstName: 'Sarah',    lastName: 'Green',        role: UserRole.TRAVELER },
      { email: 'guide@demo.com',     firstName: 'Benjamin', lastName: 'Guide',        role: UserRole.GUIDE },
      { email: 'guide2@demo.com',    firstName: 'Amara',    lastName: 'Osei',         role: UserRole.GUIDE },
      { email: 'guide3@demo.com',    firstName: 'Kofi',     lastName: 'Mensah',       role: UserRole.GUIDE },
      { email: 'driver@demo.com',    firstName: 'Charles',  lastName: 'Driver',       role: UserRole.DRIVER },
      { email: 'driver2@demo.com',   firstName: 'Zuberi',   lastName: 'Bakari',       role: UserRole.DRIVER },
      { email: 'stay@demo.com',      firstName: 'Diana',    lastName: 'StayProvider', role: UserRole.STAY_PROVIDER },
      { email: 'stay2@demo.com',     firstName: 'Fatima',   lastName: 'Lodge',        role: UserRole.STAY_PROVIDER },
    ];

    const demoPassword = await argon2.hash('Demo@1234!', { type: argon2.argon2id });

    for (const u of demoUsers) {
      const walletCurrency =
        u.role === UserRole.TRAVELER ? 'USD' :
        u.email.includes('guide') ? 'TZS' :
        u.email.includes('driver') ? 'KES' :
        'USD';

      const walletBalance =
        u.role === UserRole.TRAVELER ? 5400 :
        u.role === UserRole.GUIDE ? 1200000 :
        u.role === UserRole.DRIVER ? 85000 :
        250000;

      const user = await prisma.user.upsert({
        where: { email: u.email },
        update: {},
        create: {
          email: u.email,
          firstName: u.firstName,
          lastName: u.lastName,
          passwordHash: demoPassword,
          role: u.role,
          status: UserStatus.ACTIVE,
          emailVerified: true,
          wallet: {
            create: {
              availableBalance: walletBalance,
              pendingBalance: 0,
              escrowBalance: 0,
              currency: walletCurrency,
            },
          },
          ...(u.role === UserRole.GUIDE && {
            guideProfile: {
              create: {
                bio: u.email === 'guide2@demo.com'
                  ? 'Cultural heritage specialist with deep knowledge of West African traditions, art, and history. Fluent in 4 languages.'
                  : u.email === 'guide3@demo.com'
                  ? 'Marine biologist turned eco-guide. Expert in coastal ecosystems, diving, and sustainable tourism.'
                  : 'Experienced safari guide with 10 years in the field. Expert in East African wildlife and culture.',
                languages: u.email === 'guide2@demo.com' ? ['English', 'French', 'Twi', 'Hausa']
                  : u.email === 'guide3@demo.com' ? ['English', 'Swahili', 'Portuguese']
                  : ['English', 'Swahili'],
                specializations: u.email === 'guide2@demo.com' ? ['Cultural', 'Historical', 'City Tour']
                  : u.email === 'guide3@demo.com' ? ['Beach', 'Diving', 'Water Sports', 'Wildlife']
                  : ['Safari', 'Wildlife'],
                baseLocation: u.email === 'guide2@demo.com'
                  ? { lat: 5.6037, lng: -0.1870, address: 'Accra, Ghana' }
                  : u.email === 'guide3@demo.com'
                  ? { lat: -6.1659, lng: 39.2026, address: 'Stone Town, Zanzibar' }
                  : { lat: 1.2921, lng: 36.8219, address: 'Nairobi, Kenya' },
                verificationStatus: 'VERIFIED',
                rating: u.email === 'guide2@demo.com' ? 4.8 : u.email === 'guide3@demo.com' ? 4.9 : 4.7,
                totalReviews: u.email === 'guide2@demo.com' ? 34 : u.email === 'guide3@demo.com' ? 52 : 28,
                isActive: true,
              },
            },
          }),
          ...(u.role === UserRole.DRIVER && {
            driverProfile: {
              create: {
                vehicleType: u.email === 'driver2@demo.com' ? 'Minivan' : 'SUV',
                vehicleMake: 'Toyota',
                vehicleModel: u.email === 'driver2@demo.com' ? 'HiAce' : 'Land Cruiser',
                vehicleYear: u.email === 'driver2@demo.com' ? 2021 : 2020,
                vehiclePlate: u.email === 'driver2@demo.com' ? 'T 234 BCD' : 'KAA 123A',
                vehicleColor: u.email === 'driver2@demo.com' ? 'Silver' : 'White',
                pricePerKm: u.email === 'driver2@demo.com' ? 120 : 150,
                vehicleCapacity: u.email === 'driver2@demo.com' ? 12 : 7,
                homeLatitude: u.email === 'driver2@demo.com' ? -6.4408 : 1.2921,
                homeLongitude: u.email === 'driver2@demo.com' ? 38.9008 : 36.8219,
                verificationStatus: 'VERIFIED',
                isOnline: true,
                isActive: true,
                rating: u.email === 'driver2@demo.com' ? 4.9 : 4.6,
                totalReviews: u.email === 'driver2@demo.com' ? 87 : 43,
              },
            },
          }),
          ...(u.role === UserRole.STAY_PROVIDER && {
            stayProviderProfile: {
              create: {
                propertyName: u.email === 'stay2@demo.com' ? 'Zanzibar Beach House' : 'Serengeti Lodge',
                propertyType: u.email === 'stay2@demo.com' ? 'GUESTHOUSE' : 'LODGE',
                description: u.email === 'stay2@demo.com'
                  ? 'Charming beachfront guesthouse in Stone Town with ocean views, rooftop terrace, and authentic Swahili architecture.'
                  : 'A beautiful lodge near the Serengeti national park with stunning views and world-class safari experiences.',
                latitude: u.email === 'stay2@demo.com' ? -6.1659 : -2.333,
                longitude: u.email === 'stay2@demo.com' ? 39.2026 : 34.833,
                address: u.email === 'stay2@demo.com' ? 'Stone Town, Zanzibar' : 'Serengeti, Tanzania',
                amenities: u.email === 'stay2@demo.com'
                  ? ['WiFi', 'Ocean View', 'Rooftop Terrace', 'Air Conditioning', 'Breakfast Included']
                  : ['WiFi', 'Pool', 'Safari Deck', 'Restaurant', 'Game Drives'],
                verificationStatus: 'VERIFIED',
                isActive: true,
                rating: u.email === 'stay2@demo.com' ? 4.7 : 4.5,
                totalReviews: u.email === 'stay2@demo.com' ? 62 : 38,
              },
            },
          }),
        },
        select: { id: true, email: true, role: true },
      });
      console.log(`  ✓  ${user.role}: ${user.email}`);
    }
  }

  // ─── Demo Experiences & Bookings (dev only) ───────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    console.log('\n🗺️  Seeding demo experiences & bookings...');

    // Get guide and traveler profiles
    const guideUser = await prisma.user.findUnique({
      where: { email: 'guide@demo.com' },
      include: { guideProfile: true },
    });
    const travelerUser = await prisma.user.findUnique({
      where: { email: 'traveler@demo.com' },
      include: { wallet: true },
    });

    if (guideUser?.guideProfile && travelerUser) {
      const guideProfileId = guideUser.guideProfile.id;

      // Get other guides
      const guide2User = await prisma.user.findUnique({ where: { email: 'guide2@demo.com' }, include: { guideProfile: true } });
      const guide3User = await prisma.user.findUnique({ where: { email: 'guide3@demo.com' }, include: { guideProfile: true } });
      const stayUser = await prisma.user.findUnique({ where: { email: 'stay@demo.com' }, include: { stayProviderProfile: true } });
      const stay2User = await prisma.user.findUnique({ where: { email: 'stay2@demo.com' }, include: { stayProviderProfile: true } });

      // Create demo experiences
      const experienceData = [
        {
          title: 'Bagamoyo History & Culture',
          slug: 'bagamoyo-history-culture',
          description: 'Explore the rich history of Bagamoyo, one of East Africa\'s most historically significant towns. Walk through ancient ruins, visit the slave trade memorial, and experience authentic coastal culture.',
          category: 'Cultural',
          basePrice: 150000,
          currency: 'TZS',
          durationHours: 8,
          maxParticipants: 10,
          latitude: -6.4408,
          longitude: 38.9008,
          locationName: 'Bagamoyo',
          locationAddress: 'Bagamoyo, Tanzania',
          coverImageUrl: 'https://picsum.photos/seed/bagamoyo/800/600',
          mediaUrls: ['https://picsum.photos/seed/bagamoyo1/800/600', 'https://picsum.photos/seed/bagamoyo2/800/600'],
          itinerary: [
            { time: '08:00', activity: 'Meet at town square', location: 'Bagamoyo Town Square' },
            { time: '09:00', activity: 'Visit the Old Fort', location: 'Old Fort Bagamoyo' },
            { time: '11:00', activity: 'Slave trade memorial tour', location: 'Memorial Site' },
            { time: '13:00', activity: 'Lunch at local restaurant', location: 'Bagamoyo Beach' },
            { time: '15:00', activity: 'Coastal village walk', location: 'Fishing Village' },
            { time: '17:00', activity: 'Sunset at the beach', location: 'Bagamoyo Beach' },
          ],
          emergencyProviders: [{ name: 'Bagamoyo Hospital', phone: '+255123456789', relationship: 'Medical' }],
          inclusions: ['Guide', 'Lunch', 'Transport'],
          exclusions: ['Personal expenses', 'Souvenirs'],
          status: 'LIVE' as const,
          publishedAt: new Date(),
          rating: 4.8,
          totalReviews: 24,
          guideId: guideProfileId,
        },
        {
          title: 'Kilimanjaro Foothills Trek',
          slug: 'kilimanjaro-foothills-trek',
          description: 'A breathtaking day trek through the lush foothills of Mount Kilimanjaro. Experience diverse ecosystems from rainforest to moorland with stunning views of Africa\'s highest peak.',
          category: 'Adventure',
          basePrice: 250000,
          currency: 'TZS',
          durationHours: 10,
          maxParticipants: 8,
          latitude: -3.0674,
          longitude: 37.3556,
          locationName: 'Moshi',
          locationAddress: 'Moshi, Tanzania',
          coverImageUrl: 'https://picsum.photos/seed/kili/800/600',
          mediaUrls: ['https://picsum.photos/seed/kili1/800/600', 'https://picsum.photos/seed/kili2/800/600'],
          itinerary: [
            { time: '06:00', activity: 'Departure from Moshi', location: 'Moshi Town' },
            { time: '07:30', activity: 'Trek begins at Marangu Gate', location: 'Marangu Gate' },
            { time: '12:00', activity: 'Lunch at Mandara Hut', location: 'Mandara Hut' },
            { time: '15:00', activity: 'Return trek', location: 'Marangu Gate' },
            { time: '17:00', activity: 'Return to Moshi', location: 'Moshi Town' },
          ],
          emergencyProviders: [{ name: 'Kilimanjaro Rescue', phone: '+255987654321', relationship: 'Mountain Rescue' }],
          inclusions: ['Guide', 'Lunch', 'Park fees', 'Transport'],
          exclusions: ['Personal gear', 'Tips'],
          status: 'LIVE' as const,
          publishedAt: new Date(),
          rating: 4.9,
          totalReviews: 41,
          guideId: guideProfileId,
        },
        {
          title: 'Zanzibar Spice Farm Tour',
          slug: 'zanzibar-spice-farm-tour',
          description: 'Discover the aromatic world of Zanzibar\'s famous spice farms. Taste fresh spices, learn about their history, and enjoy a traditional Swahili lunch prepared with local ingredients.',
          category: 'Cultural',
          basePrice: 80000,
          currency: 'TZS',
          durationHours: 5,
          maxParticipants: 12,
          latitude: -6.1659,
          longitude: 39.2026,
          locationName: 'Stone Town',
          locationAddress: 'Stone Town, Zanzibar',
          coverImageUrl: 'https://picsum.photos/seed/zanzibar/800/600',
          mediaUrls: ['https://picsum.photos/seed/zanzibar1/800/600'],
          itinerary: [
            { time: '09:00', activity: 'Pick up from hotel', location: 'Stone Town' },
            { time: '10:00', activity: 'Spice farm tour', location: 'Kizimbani Spice Farm' },
            { time: '12:30', activity: 'Traditional Swahili lunch', location: 'Farm Restaurant' },
            { time: '14:00', activity: 'Return to Stone Town', location: 'Stone Town' },
          ],
          emergencyProviders: [{ name: 'Zanzibar Medical Centre', phone: '+255111222333', relationship: 'Medical' }],
          inclusions: ['Guide', 'Lunch', 'Transport', 'Spice samples'],
          exclusions: ['Hotel pickup outside Stone Town'],
          status: 'LIVE' as const,
          publishedAt: new Date(),
          rating: 4.7,
          totalReviews: 33,
          guideId: guide3User?.guideProfile?.id ?? guideProfileId,
        },
        {
          title: 'Accra Street Art & Culture Walk',
          slug: 'accra-street-art-culture-walk',
          description: 'Immerse yourself in Accra\'s vibrant creative scene. Explore the colourful murals of Jamestown, meet local artists, visit the National Museum, and end with a sunset at Labadi Beach.',
          category: 'Cultural',
          basePrice: 60000,
          currency: 'GHS',
          durationHours: 6,
          maxParticipants: 15,
          latitude: 5.6037,
          longitude: -0.1870,
          locationName: 'Accra',
          locationAddress: 'Accra, Ghana',
          coverImageUrl: 'https://picsum.photos/seed/accra/800/600',
          mediaUrls: ['https://picsum.photos/seed/accra1/800/600', 'https://picsum.photos/seed/accra2/800/600'],
          itinerary: [
            { time: '09:00', activity: 'Meet at Jamestown Lighthouse', location: 'Jamestown, Accra' },
            { time: '10:00', activity: 'Street art walking tour', location: 'Jamestown District' },
            { time: '12:00', activity: 'National Museum visit', location: 'National Museum of Ghana' },
            { time: '14:00', activity: 'Makola Market experience', location: 'Makola Market' },
            { time: '16:00', activity: 'Sunset at Labadi Beach', location: 'Labadi Beach' },
          ],
          emergencyProviders: [{ name: 'Korle Bu Hospital', phone: '+233302665401', relationship: 'Medical' }],
          inclusions: ['Guide', 'Museum entry', 'Refreshments'],
          exclusions: ['Personal shopping', 'Transport to start point'],
          status: 'LIVE' as const,
          publishedAt: new Date(),
          rating: 4.8,
          totalReviews: 29,
          guideId: guide2User?.guideProfile?.id ?? guideProfileId,
        },
        {
          title: 'Serengeti Wildlife Safari',
          slug: 'serengeti-wildlife-safari',
          description: 'Witness the raw beauty of the Serengeti on a full-day game drive. Spot the Big Five, observe the Great Migration, and enjoy sundowners on the plains with your expert guide.',
          category: 'Safari',
          basePrice: 450000,
          currency: 'TZS',
          durationHours: 12,
          maxParticipants: 6,
          latitude: -2.333,
          longitude: 34.833,
          locationName: 'Serengeti',
          locationAddress: 'Serengeti National Park, Tanzania',
          coverImageUrl: 'https://picsum.photos/seed/serengeti/800/600',
          mediaUrls: ['https://picsum.photos/seed/serengeti1/800/600', 'https://picsum.photos/seed/serengeti2/800/600'],
          itinerary: [
            { time: '05:30', activity: 'Pre-dawn departure from lodge', location: 'Serengeti Lodge' },
            { time: '06:00', activity: 'Morning game drive', location: 'Serengeti Plains' },
            { time: '10:00', activity: 'Bush breakfast', location: 'Acacia Grove' },
            { time: '11:00', activity: 'Continue game drive', location: 'Mara River Area' },
            { time: '13:00', activity: 'Picnic lunch', location: 'Kopje Viewpoint' },
            { time: '15:00', activity: 'Afternoon game drive', location: 'Central Serengeti' },
            { time: '18:00', activity: 'Sundowners on the plains', location: 'Serengeti Plains' },
          ],
          emergencyProviders: [{ name: 'Flying Doctors Tanzania', phone: '+255222116610', relationship: 'Emergency Medical' }],
          inclusions: ['Guide', 'Game drive vehicle', 'All meals', 'Park fees', 'Sundowners'],
          exclusions: ['Accommodation', 'Flights', 'Tips'],
          status: 'LIVE' as const,
          publishedAt: new Date(),
          rating: 5.0,
          totalReviews: 67,
          guideId: guideProfileId,
        },
        {
          title: 'Zanzibar Snorkelling & Dolphin Tour',
          slug: 'zanzibar-snorkelling-dolphin-tour',
          description: 'Dive into the crystal-clear waters of the Indian Ocean. Snorkel over vibrant coral reefs, swim with wild dolphins at Kizimkazi, and explore a traditional fishing village.',
          category: 'Water Sports',
          basePrice: 120000,
          currency: 'TZS',
          durationHours: 7,
          maxParticipants: 10,
          latitude: -6.4667,
          longitude: 39.4833,
          locationName: 'Kizimkazi',
          locationAddress: 'Kizimkazi, Zanzibar',
          coverImageUrl: 'https://picsum.photos/seed/dolphin/800/600',
          mediaUrls: ['https://picsum.photos/seed/dolphin1/800/600'],
          itinerary: [
            { time: '07:00', activity: 'Boat departure', location: 'Kizimkazi Harbour' },
            { time: '08:00', activity: 'Dolphin swimming', location: 'Open Ocean' },
            { time: '10:00', activity: 'Snorkelling at coral reef', location: 'Chumbe Island Reef' },
            { time: '13:00', activity: 'Seafood lunch on beach', location: 'Kizimkazi Beach' },
            { time: '14:30', activity: 'Return to harbour', location: 'Kizimkazi Harbour' },
          ],
          emergencyProviders: [{ name: 'Zanzibar Coast Guard', phone: '+255777123456', relationship: 'Maritime Safety' }],
          inclusions: ['Boat', 'Snorkel gear', 'Guide', 'Seafood lunch'],
          exclusions: ['Hotel transfer', 'Underwater camera'],
          status: 'LIVE' as const,
          publishedAt: new Date(),
          rating: 4.9,
          totalReviews: 48,
          guideId: guide3User?.guideProfile?.id ?? guideProfileId,
        },
      ];

      const createdExperiences = [];
      for (const exp of experienceData) {
        const existing = await prisma.experience.findUnique({ where: { slug: exp.slug } });
        if (!existing) {
          const created = await prisma.experience.create({
            data: { ...exp, guideId: guideProfileId },
          });
          createdExperiences.push(created);
          console.log(`  ✓  Experience: ${created.title} (${created.id})`);
        } else {
          createdExperiences.push(existing);
          console.log(`  ↩  Experience exists: ${existing.title}`);
        }
      }

      // Create a demo CONFIRMED booking for the traveler
      const firstExp = createdExperiences[0];
      const existingBooking = await prisma.booking.findFirst({
        where: { travelerId: travelerUser.id, bookingRef: 'MNJ-DEMO-001' },
      });

      if (!existingBooking && firstExp) {
        const scheduledDate = new Date(Date.now() + 7 * 86400000); // 7 days from now
        const booking = await prisma.booking.create({
          data: {
            travelerId: travelerUser.id,
            bookingRef: 'MNJ-DEMO-001',
            status: 'CONFIRMED',
            escrowStatus: 'HELD',
            experiencePrice: firstExp.basePrice,
            accommodationTotal: 0,
            ridesTotal: 0,
            subtotal: firstExp.basePrice,
            platformFee: 15000,
            totalAmount: new (await import('@prisma/client/runtime/library')).Decimal(firstExp.basePrice).add(15000).toNumber(),
            currency: firstExp.currency || 'TZS',
            paymentRef: `PAY-DEMO-${Date.now()}`,
            startDate: scheduledDate,
            escrowLockedAt: new Date(),
            experienceItems: {
              create: {
                experienceId: firstExp.id,
                participants: [{ name: 'Alice Traveler' }],
                participantCount: 1,
                unitPrice: firstExp.basePrice,
                totalPrice: firstExp.basePrice,
                scheduledDate: scheduledDate,
              },
            },
          },
        });
        console.log(`  ✓  Demo booking: ${booking.bookingRef} (${booking.id})`);
      } else {
        console.log('  ↩  Demo booking exists');
      }
    }
  }

  console.log('\n🎉  Seed complete!\n');
  if (process.env.NODE_ENV !== 'production') {
    console.log('Demo credentials (all use password: Demo@1234!):');
    console.log('  Traveler    : traveler@demo.com');
    console.log('  Guide       : guide@demo.com');
    console.log('  Driver      : driver@demo.com');
    console.log('  Stay        : stay@demo.com');
    console.log(`  Super Admin : ${adminEmail}  /  ${adminPassword}`);
  }
}

main()
  .catch((err) => {
    console.error('❌  Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
