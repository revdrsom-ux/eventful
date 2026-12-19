/**
 * Event routes: create, list and view events, plus social share links.
 *
 *  POST /events            create an event (creator only)
 *  GET  /events/mine       events I created (creator only)
 *  GET  /events            upcoming events (any logged-in user, cached)
 *  GET  /events/:id/share  share links for WhatsApp, X, Facebook, LinkedIn (public)
 *  GET  /events/:id        one event (public, cached)
 *
 * Order matters in Express: "/mine" and "/:id/share" are written BEFORE "/:id",
 * otherwise Express would treat the word "mine" as an event id.
 */
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Event } from '../models/Event.js';
import { protect, onlyRole } from '../middleware/auth.js';
import { cacheGet, cacheSet, cacheClear } from '../services/cache.js';

export const eventsRouter = Router();

/**
 * Create an event. Only a logged-in creator may do this.
 * Body: { title, venue, date, capacity, description?, category?, price?, reminderHours? }
 * price is in naira (0 means a free event).
 * reminderHours is a list such as [24, 168] = reminders 1 day and 1 week before.
 */
eventsRouter.post('/', protect, onlyRole('creator'), async (req, res) => {
  const { title, description, venue, category, date, price, capacity, reminderHours } = req.body;

  // These four fields are compulsory.
  if (!title || !venue || !date || !capacity) {
    res.status(400).json({ message: 'title, venue, date and capacity are required' });
    return;
  }

  // Turn the text into a real date, and refuse nonsense or dates in the past.
  const when = new Date(date);
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now()) {
    res.status(400).json({ message: 'date must be a valid future date' });
    return;
  }

  const event = await Event.create({
    title,
    description,
    venue,
    category,
    date: when,
    price,
    capacity,
    // Use the creator's list if they sent one, otherwise remind 24 hours before.
    reminderHours: Array.isArray(reminderHours) ? reminderHours : [24],
    // The creator id comes from the token, so nobody can create events in someone else's name.
    creator: res.locals.user.id,
  });

  // The saved lists of events are now out of date, so throw them away.
  cacheClear('event');

  res.status(201).json(event);
});

/**
 * List only the events created by the logged-in creator, soonest first.
 */
eventsRouter.get('/mine', protect, onlyRole('creator'), async (req, res) => {
  const events = await Event.find({ creator: res.locals.user.id }).sort({ date: 1 });
  res.json(events);
});

/**
 * List upcoming events for any logged-in user.
 * Uses the cache: the answer is kept for 60 seconds so the database is not asked every time.
 * The header X-Cache says HIT (came from the cache) or MISS (came from the database).
 */
eventsRouter.get('/', protect, async (req, res) => {
  const cached = cacheGet<unknown[]>('events:upcoming');
  if (cached) {
    res.set('X-Cache', 'HIT').json(cached);
    return;
  }

  // $gte means "greater than or equal to", so this finds events from now onward.
  // lean() returns plain objects, which are lighter and safe to store in the cache.
  const events = await Event.find({ date: { $gte: new Date() } }).sort({ date: 1 }).lean();

  cacheSet('events:upcoming', events, 60);
  res.set('X-Cache', 'MISS').json(events);
});

/**
 * Build share links for one event. No login is needed, so anyone can share it.
 * Returns the event's link plus ready-made links for WhatsApp, X, Facebook and LinkedIn.
 */
eventsRouter.get('/:id/share', async (req, res) => {
  const id = String(req.params.id);

  // Refuse made-up ids before asking the database.
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid event id' });
    return;
  }

  const event = await Event.findById(id);
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }

  // BASE_URL is the public address of this app (set in the environment).
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const link = `${base}/events/${event.id}`;

  // encodeURIComponent makes text safe to place inside a web address (spaces become %20).
  const text = encodeURIComponent(`Join me at ${event.title}!`);
  const url = encodeURIComponent(link);

  res.json({
    link,
    whatsapp: `https://wa.me/?text=${text}%20${url}`,
    x: `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
  });
});

/**
 * Show one event. Public, so a shared link opens for anyone.
 * Cached for 60 seconds, one saved copy per event.
 */
eventsRouter.get('/:id', async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid event id' });
    return;
  }

  const cached = cacheGet<object>(`event:${id}`);
  if (cached) {
    res.set('X-Cache', 'HIT').json(cached);
    return;
  }

  const event = await Event.findById(id).lean();
  if (!event) {
    // A missing event is never cached, so a 404 is not remembered.
    res.status(404).json({ message: 'Event not found' });
    return;
  }

  cacheSet(`event:${id}`, event, 60);
  res.set('X-Cache', 'MISS').json(event);
});