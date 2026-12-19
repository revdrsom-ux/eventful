import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Event } from '../models/Event.js';
import { Ticket } from '../models/Ticket.js';
import { Reminder } from '../models/Reminder.js';
import { protect, onlyRole } from '../middleware/auth.js';
import { cacheClear } from '../services/cache.js';

export const remindersRouter = Router();

remindersRouter.post('/', protect, onlyRole('eventee'), async (req, res) => {
  const { eventId, hoursBefore } = req.body;
  const hours = Number(hoursBefore);
  if (!isValidObjectId(eventId) || !Number.isFinite(hours) || hours <= 0) {
    res.status(400).json({ message: 'eventId and a positive hoursBefore are required' });
    return;
  }
  const ticket = await Ticket.findOne({ event: eventId, eventee: res.locals.user.id });
  if (!ticket) {
    res.status(403).json({ message: 'Buy a ticket for this event first' });
    return;
  }
  const event = await Event.findById(eventId);
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  const remindAt = new Date(event.date.getTime() - hours * 60 * 60 * 1000);
  if (remindAt.getTime() <= Date.now()) {
    res.status(400).json({ message: 'That reminder time has already passed' });
    return;
  }
  const reminder = await Reminder.findOneAndUpdate(
    { user: res.locals.user.id, event: eventId, remindAt },
    { $setOnInsert: { source: 'eventee', sent: false } },
    { upsert: true, new: true }
  );
  res.status(201).json(reminder);
});

remindersRouter.get('/mine', protect, onlyRole('eventee'), async (req, res) => {
  const reminders = await Reminder.find({ user: res.locals.user.id })
    .populate('event', 'title date')
    .sort({ remindAt: 1 });
  res.json(reminders);
});

remindersRouter.delete('/:id', protect, onlyRole('eventee'), async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid reminder id' });
    return;
  }
  const removed = await Reminder.findOneAndDelete({
    _id: id,
    user: res.locals.user.id,
    source: 'eventee',
    sent: false,
  });
  if (!removed) {
    res.status(404).json({ message: 'Reminder not found' });
    return;
  }
  res.json({ message: 'Reminder removed' });
});

remindersRouter.patch('/event/:eventId', protect, onlyRole('creator'), async (req, res) => {
  const eventId = String(req.params.eventId);
  const { reminderHours } = req.body;
  const valid =
    isValidObjectId(eventId) &&
    Array.isArray(reminderHours) &&
    reminderHours.length > 0 &&
    reminderHours.every((h: unknown) => typeof h === 'number' && h > 0);
  if (!valid) {
    res.status(400).json({ message: 'reminderHours must be a list of positive numbers' });
    return;
  }
  const event = await Event.findOneAndUpdate(
    { _id: eventId, creator: res.locals.user.id },
    { reminderHours },
    { new: true }
  );
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  await Reminder.deleteMany({ event: event._id, source: 'creator', sent: false });
  cacheClear('event');
  res.json(event);
});