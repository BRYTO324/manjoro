import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';
import { env } from './env';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Manjaro Tourism Platform API',
      version: '1.0.0',
      description: `
## Manjaro Backend API

Multi-service tourism platform supporting:
- 🧭 **Guide Booking** — Experience discovery, private trips, group management
- 🚗 **Ride Booking** — Multi-driver, multi-leg, dynamic pricing
- 🏨 **Accommodation** — Room management, inventory, auto-checkout
- 💬 **Real-time Chat** — WebSocket-powered messaging
- 🛡️ **Safety** — Emergency panic protocol, SOS tracking
- 💳 **Escrow Finance** — Multi-party payment holding & release

### Authentication
All protected endpoints require a Bearer JWT in the \`Authorization\` header.

### Rate Limiting
- Auth endpoints: 10 req/15min
- Upload endpoints: 30 req/hour
- General API: 300 req/15min
      `,
      contact: {
        name: 'Manjaro Engineering',
        email: 'api@manjaro.travel',
      },
    },
    servers: [
      { url: `${(env as any).FRONTEND_URL ?? 'https://api.manjaro.travel'}/api/v1`, description: 'Production' },
      { url: 'http://localhost:5000/api/v1', description: 'Local Development' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            data: { type: 'object' },
          },
        },
        PaginatedResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                items: { type: 'array', items: {} },
                total: { type: 'integer' },
                page: { type: 'integer' },
                limit: { type: 'integer' },
              },
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' },
            errors: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            email: { type: 'string', format: 'email' },
            role: { type: 'string', enum: ['TRAVELER', 'GUIDE', 'DRIVER', 'STAY_PROVIDER', 'ADMIN', 'SUPER_ADMIN'] },
            status: { type: 'string', enum: ['ACTIVE', 'SUSPENDED', 'BANNED'] },
            avatar: { type: 'string', nullable: true },
          },
        },
        Experience: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            title: { type: 'string' },
            description: { type: 'string' },
            price: { type: 'number' },
            durationHours: { type: 'number' },
            category: { type: 'string' },
            maxParticipants: { type: 'integer' },
            locationLat: { type: 'number' },
            locationLng: { type: 'number' },
            locationAddress: { type: 'string' },
            itinerary: { type: 'array', items: { type: 'object' } },
            media: { type: 'array', items: { type: 'string' } },
            isActive: { type: 'boolean' },
          },
        },
        Booking: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            status: { type: 'string', enum: ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED'] },
            escrowStatus: { type: 'string', enum: ['HELD', 'RELEASED', 'REFUNDED', 'PARTIAL'] },
            totalPrice: { type: 'number' },
            platformFee: { type: 'number' },
            paymentRef: { type: 'string' },
          },
        },
        PanicAlert: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            type: { type: 'string' },
            locationLat: { type: 'number' },
            locationLng: { type: 'number' },
            status: { type: 'string', enum: ['ACTIVE', 'RESOLVED'] },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
    tags: [
      { name: 'Auth', description: 'Authentication & session management' },
      { name: 'Users', description: 'User profile & account' },
      { name: 'Experiences', description: 'Search & discover experiences' },
      { name: 'Guides', description: 'Guide profile & experience management' },
      { name: 'Drivers', description: 'Driver availability & ride management' },
      { name: 'Stays', description: 'Accommodation management' },
      { name: 'Bookings', description: 'Trip booking & escrow' },
      { name: 'Reviews', description: 'Reviews & ratings' },
      { name: 'Chat', description: 'Messaging system' },
      { name: 'Safety', description: 'Emergency & panic protocol' },
      { name: 'Payments', description: 'Payment webhooks & finance' },
      { name: 'Admin', description: 'Admin panel operations' },
    ],
    paths: {
      '/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Login with email/password or social provider',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    provider: { type: 'string', enum: ['email', 'google', 'apple'] },
                    token: { type: 'string', description: 'Firebase token for social login' },
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8 },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Login successful', content: { 'application/json': { schema: { allOf: [{ $ref: '#/components/schemas/ApiResponse' }] } } } },
            401: { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          },
        },
      },
      '/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register new user (Traveler, Guide, Driver, Stay Provider)',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['type', 'profileData'],
                  properties: {
                    type: { type: 'string', enum: ['TRAVELER', 'GUIDE', 'DRIVER', 'STAY_PROVIDER'] },
                    profileData: {
                      type: 'object',
                      required: ['name', 'email', 'password'],
                      properties: {
                        name: { type: 'string' },
                        email: { type: 'string', format: 'email' },
                        password: { type: 'string', minLength: 8 },
                        phone: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Registration successful' },
            409: { description: 'Email already in use' },
          },
        },
      },
      '/auth/logout': {
        post: {
          tags: ['Auth'],
          summary: 'Logout and invalidate session',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { refreshToken: { type: 'string' } } } } } },
          responses: { 200: { description: 'Logged out successfully' } },
        },
      },
      '/experiences/search': {
        get: {
          tags: ['Experiences'],
          summary: 'Search experiences with spatial and full-text filters',
          security: [],
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'lat', in: 'query', schema: { type: 'number' } },
            { name: 'lng', in: 'query', schema: { type: 'number' } },
            { name: 'radius', in: 'query', schema: { type: 'number', default: 50 }, description: 'Radius in km' },
            { name: 'priceMin', in: 'query', schema: { type: 'number' } },
            { name: 'priceMax', in: 'query', schema: { type: 'number' } },
            { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['price_asc', 'price_desc', 'rating', 'newest'] } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
          ],
          responses: { 200: { description: 'List of experiences', content: { 'application/json': { schema: { $ref: '#/components/schemas/PaginatedResponse' } } } } },
        },
      },
      '/bookings/bundle': {
        post: {
          tags: ['Bookings'],
          summary: 'Create a multi-service bundle booking',
          description: 'Atomic transaction: reserves experience + accommodation + rides in one checkout. All services must be available or the entire booking rolls back.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['tripId', 'paymentRef'],
                  properties: {
                    tripId: { type: 'string', format: 'uuid' },
                    paymentRef: { type: 'string' },
                    participants: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, email: { type: 'string' } } } },
                    stays: { type: 'array', items: { type: 'object', properties: { roomId: { type: 'string' }, checkIn: { type: 'string' }, checkOut: { type: 'string' }, quantity: { type: 'integer' } } } },
                    rides: { type: 'array', items: { type: 'object', properties: { driverId: { type: 'string' }, pickupLocation: { type: 'object' }, dropoffLocation: { type: 'object' }, roundTrip: { type: 'boolean' } } } },
                    isRoundTrip: { type: 'boolean' },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Booking created', content: { 'application/json': { schema: { $ref: '#/components/schemas/Booking' } } } },
            409: { description: 'Service unavailable / inventory conflict' },
          },
        },
      },
      '/safety/panic': {
        post: {
          tags: ['Safety'],
          summary: 'Trigger emergency SOS alert',
          description: 'Immediately broadcasts SMS to guide\'s emergency contacts, locks escrow, and emits WebSocket event to admin dashboard.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['bookingId', 'location'],
                  properties: {
                    bookingId: { type: 'string', format: 'uuid' },
                    location: { type: 'object', properties: { lat: { type: 'number' }, lng: { type: 'number' } } },
                    type: { type: 'string', enum: ['SOS', 'MEDICAL', 'SECURITY', 'FIRE', 'ACCIDENT'] },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Alert triggered', content: { 'application/json': { schema: { $ref: '#/components/schemas/PanicAlert' } } } },
          },
        },
      },
      '/admin/verify/{entity}/{id}': {
        post: {
          tags: ['Admin'],
          summary: 'Approve or reject a KYC document',
          parameters: [
            { name: 'entity', in: 'path', required: true, schema: { type: 'string', enum: ['guide', 'driver', 'stay'] } },
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    step: { type: 'string' },
                    status: { type: 'string', enum: ['VERIFIED', 'REJECTED'] },
                    rejectionReason: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: { 200: { description: 'KYC updated' } },
        },
      },
    },
  },
  apis: ['./src/**/*.routes.ts', './src/**/*.controller.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);

export const setupSwagger = (app: Express): void => {
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'Manjaro API Docs',
      swaggerOptions: {
        persistAuthorization: true,
        docExpansion: 'none',
        filter: true,
        tagsSorter: 'alpha',
      },
    }),
  );
  app.get('/api-docs.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
  });
};
