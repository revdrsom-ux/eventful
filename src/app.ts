import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { rateLimit } from 'express-rate-limit';
import { authRouter } from './routes/auth.js';
import { eventsRouter } from './routes/events.js';
import { paymentsRouter } from './routes/payments.js';
import { ticketsRouter } from './routes/tickets.js';
import { remindersRouter } from './routes/reminders.js';
import { analyticsRouter } from './routes/analytics.js';
import { openapi } from './docs/openapi.js';

export const app = express();

app.set('trust proxy', 1);
app.use(express.json());

const generalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });

app.use(generalLimiter);

app.get('/', (req, res) => {
  res.send('Eventful API is running');
});

app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.use('/auth', authLimiter, authRouter);
app.use('/events', eventsRouter);
app.use('/payments', paymentsRouter);
app.use('/tickets', ticketsRouter);
app.use('/reminders', remindersRouter);
app.use('/analytics', analyticsRouter);