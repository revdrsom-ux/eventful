/**
 * The API description in OpenAPI 3 format.
 * It lists every route with its method, who may use it and what it expects.
 * Swagger UI reads it to draw the clickable page at /docs, and it is also served as
 * plain JSON at /openapi.json. Routes marked "security: bearer" need a login token.
 */

const bearer = [{ bearerAuth: [] }];

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Eventful API',
    version: '1.0.0',
    description: 'Event ticketing: auth, events, Paystack payments, QR tickets, reminders and analytics.',
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Create an account (creator or eventee)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string' },
                  password: { type: 'string' },
                  role: { type: 'string', enum: ['creator', 'eventee'] },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Created' }, '409': { description: 'Email already registered' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in and receive a JWT token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: { email: { type: 'string' }, password: { type: 'string' } },
              },
            },
          },
        },
        responses: { '200': { description: 'Token returned' }, '401': { description: 'Wrong email or password' } },
      },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: 'Who am I', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/events': {
      post: {
        tags: ['Events'],
        summary: 'Create an event (creator)',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title', 'venue', 'date', 'capacity'],
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  venue: { type: 'string' },
                  category: { type: 'string' },
                  date: { type: 'string', example: '2027-02-15T16:00:00.000Z' },
                  price: { type: 'number', description: 'Naira, 0 means free' },
                  capacity: { type: 'number' },
                  reminderHours: { type: 'array', items: { type: 'number' }, example: [24, 168] },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Created' } },
      },
      get: { tags: ['Events'], summary: 'List upcoming events (cached)', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/events/mine': {
      get: { tags: ['Events'], summary: 'Events I created (creator)', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/events/{id}': {
      get: {
        tags: ['Events'],
        summary: 'One event (cached, public)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' }, '404': { description: 'Not found' } },
      },
    },
    '/events/{id}/share': {
      get: {
        tags: ['Events'],
        summary: 'Share links for WhatsApp, X, Facebook and LinkedIn',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' } },
      },
    },
    '/payments/initialize': {
      post: {
        tags: ['Payments'],
        summary: 'Start a Paystack payment (eventee). Free events issue a ticket at once.',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['eventId'], properties: { eventId: { type: 'string' } } },
            },
          },
        },
        responses: { '200': { description: 'Paystack link returned' }, '201': { description: 'Free ticket issued' } },
      },
    },
    '/payments/verify/{reference}': {
      get: {
        tags: ['Payments'],
        summary: 'Verify a payment and issue the ticket (Paystack redirects here)',
        parameters: [{ name: 'reference', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Verified' }, '402': { description: 'Not paid yet' } },
      },
    },
    '/payments/creator': {
      get: { tags: ['Payments'], summary: 'Payments for my events (creator)', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/tickets/mine': {
      get: { tags: ['Tickets'], summary: 'My tickets (eventee)', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/tickets/{id}/qr': {
      get: {
        tags: ['Tickets'],
        summary: 'QR code image for a ticket (eventee). Add ?format=json for a data URL.',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'PNG image' } },
      },
    },
    '/tickets/scan': {
      post: {
        tags: ['Tickets'],
        summary: 'Scan a ticket at the gate (creator). A ticket works once.',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['code'], properties: { code: { type: 'string' } } },
            },
          },
        },
        responses: { '200': { description: 'Valid, entry allowed' }, '409': { description: 'Already used' } },
      },
    },
    '/reminders': {
      post: {
        tags: ['Reminders'],
        summary: 'Set my own reminder (eventee)',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['eventId', 'hoursBefore'],
                properties: { eventId: { type: 'string' }, hoursBefore: { type: 'number', example: 48 } },
              },
            },
          },
        },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/reminders/mine': {
      get: { tags: ['Reminders'], summary: 'My reminders (eventee)', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/reminders/{id}': {
      delete: {
        tags: ['Reminders'],
        summary: 'Remove one of my own reminders (eventee)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Removed' } },
      },
    },
    '/reminders/event/{eventId}': {
      patch: {
        tags: ['Reminders'],
        summary: 'Change the reminder times of my event (creator)',
        security: bearer,
        parameters: [{ name: 'eventId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reminderHours'],
                properties: { reminderHours: { type: 'array', items: { type: 'number' }, example: [24, 168] } },
              },
            },
          },
        },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/analytics/overview': {
      get: { tags: ['Analytics'], summary: 'All-time totals (creator)', security: bearer, responses: { '200': { description: 'OK' } } },
    },
    '/analytics/events/{id}': {
      get: {
        tags: ['Analytics'],
        summary: 'Tickets sold, attendees scanned and revenue for one event (creator)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' } },
      },
    },
  },
};