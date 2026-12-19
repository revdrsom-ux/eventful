import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Event } from '../models/Event.js';
import { protect, onlyRole } from '../middleware/auth.js';
import { cacheGet, cacheSet, cacheClear } from '../services/cache.js';

export const eventsRouter = Router();

eventsRouter.post('/', protect, onlyRole('creator'), async (req, res) => {
  const { title, description, venue, category, date, price, capacity, reminderHours } = req.body;
  if (!title || !venue || !date || !capacity) {
    res.status(400).json({ message: 'title, venue, date and capacity are required' });
    return;
  }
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
    reminderHours: Array.isArray(reminderHours) ? reminderHours : [24],
    creator: res.locals.user.id,
  });
  cacheClear('event');
  res.status(201).json(event);
});

eventsRouter.get('/mine', protect, onlyRole('creator'), async (req, res) => {
  const events = await Event.find({ creator: res.locals.user.id }).sort({ date: 1 });
  res.json(events);
});

eventsRouter.get('/', protect, async (req, res) => {
  const cached = cacheGet<unknown[]>('events:upcoming');
  if (cached) {
    res.set('X-Cache', 'HIT').json(cached);
    return;
  }
  const events = await Event.find({ date: { $gte: new Date() } }).sort({ date: 1 }).lean();
  cacheSet('events:upcoming', events, 60);
  res.set('X-Cache', 'MISS').json(events);
});

eventsRouter.get('/:id/share', async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid event id' });
    return;
  }
  const event = await Event.findById(id);
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const link = `${base}/events/${event.id}`;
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
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  cacheSet(`event:${id}`, event, 60);
  res.set('X-Cache', 'MISS').json(event);
});