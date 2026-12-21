# Eventful

Eventful is a ticketing API for concerts, theatre, sports and cultural events. Creators publish events. Eventees buy tickets with Paystack, receive a QR code, and get reminders. Creators see analytics and payments.

Live API: https://eventful-api-cosf.onrender.com
API documentation (Swagger): https://eventful-api-cosf.onrender.com/docs

## Features

- Authentication and roles: creators and eventees sign up and log in with JWT. Creators see their events and payments. Eventees browse events and buy tickets.
- Payments: Paystack (test mode). Payment is verified with Paystack before a ticket is issued. Free events issue a ticket at once.
- QR codes: each ticket has a unique secret code, shown as a QR image. A creator scans it at the gate. A ticket can only be used once.
- Sharing: share links for WhatsApp, X, Facebook and LinkedIn for every event.
- Reminders: creators set reminder times when creating an event (for example 24 and 168 hours before). Eventees can add their own. Emails are sent by a scheduler that runs every minute.
- Analytics: all-time and per-event tickets sold, buyers, scanned attendees, and revenue.
- Caching: an in-memory cache with 60-second expiry for event lists and single events. It is cleared when events change.
- Rate limiting: 300 requests per 15 minutes in general, and 30 per 15 minutes for login and sign-up.

## Tech stack

Node.js, TypeScript, Express, MongoDB (Mongoose), JWT, bcryptjs, Paystack, qrcode, nodemailer, express-rate-limit, Vitest and Supertest, Swagger UI.

## Run it locally

1. Install Node.js 22 or newer.
2. Clone the repository and open the folder.
3. Install packages: `npm install`
4. Copy `.env.example` to `.env` and fill in your values.
5. Start in development mode: `npm run dev`
6. Open `http://localhost:3000/docs` for the API documentation.

## Environment variables

- MONGO_URI: MongoDB Atlas connection string, ending with the database name `eventful`.
- JWT_SECRET: a long random text used to sign login tokens.
- PAYSTACK_SECRET_KEY: your Paystack test secret key (starts with sk_test_).
- BASE_URL: the public address of the app. Paystack sends buyers back to it after payment.
- Optional: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM for real emails. Without them the app uses a free test inbox and prints a preview link in the server log.

## Scripts

- `npm run dev`: run with automatic restart.
- `npm run build`: convert TypeScript to JavaScript in the `dist` folder.
- `npm start`: run the built app.
- `npm test`: run unit and integration tests.

## How to try it

1. Register a creator (`POST /auth/register` with role `creator`) and an eventee, then log in with each to get tokens.
2. As the creator, create an event (`POST /events`).
3. As the eventee, start a payment (`POST /payments/initialize`) and open the returned link. Pay with a Paystack test card.
4. After payment you are redirected to the verify route, and a ticket is issued.
5. Get the QR image at `GET /tickets/{id}/qr`.
6. As the creator, scan the ticket code at `POST /tickets/scan`. A second scan is refused.
7. View `GET /analytics/overview` and `GET /payments/creator` as the creator.

## Design notes

- The cache is in memory, which is simple and needs no extra service. For several servers, replace it with Redis.
- Paystack amounts are sent in kobo (naira multiplied by 100).
- The reminder scheduler runs inside the server, so reminders only run while the server is awake.
- The app is deployed on the free Render plan, which sleeps after 15 minutes without traffic. The first request after a pause can take up to a minute while the server wakes.