/**
 * The Express application: middleware, rate limits and all routes.
 * It is kept separate from server.ts so tests and Vercel can use it without
 * starting a server.
 */
import express from 'express';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';
import { rateLimit } from 'express-rate-limit';
import { connectDB } from './config/db.js';
import { authRouter } from './routes/auth.js';
import { eventsRouter } from './routes/events.js';
import { paymentsRouter } from './routes/payments.js';
import { ticketsRouter } from './routes/tickets.js';
import { remindersRouter } from './routes/reminders.js';
import { analyticsRouter } from './routes/analytics.js';
import { openapi } from './docs/openapi.js';

export const app = express();

// The app sits behind a hosting proxy, so trust it to report each visitor's real address.
app.set('trust proxy', 1);

// Read JSON bodies.
app.use(express.json());

// On Vercel the app runs as short-lived functions, so the database is connected
// on demand. readyState 0 means "not connected yet". Everywhere else, server.ts connects.
if (process.env.VERCEL) {
  app.use(async (req, res, next) => {
    try {
      if (mongoose.connection.readyState === 0) await connectDB();
      next();
    } catch (error) {
      next(error);
    }
  });
}

// Rate limits: 300 requests per 15 minutes in general, 30 for login and sign-up.
const generalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });

app.use(generalLimiter);

// Home route, used to check that the API is alive.
app.get('/', (req, res) => {
  res.send('Eventful API is running');
});

// The API description as JSON, and as a clickable Swagger page.
app.get('/openapi.json', (req, res) => {
  res.json(openapi);
});
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));

// Each router handles one part of the API.
app.use('/auth', authLimiter, authRouter);
app.use('/events', eventsRouter);
app.use('/payments', paymentsRouter);
app.use('/tickets', ticketsRouter);
app.use('/reminders', remindersRouter);
app.use('/analytics', analyticsRouter);

// Vercel looks for the app as the default export of this file.
export default app;
