/**
 * Reminder routes: eventees set their own reminders, creators change an event's reminder times.
 *
 *  POST   /reminders                  add my own reminder for an event (eventee only)
 *  GET    /reminders/mine             list my reminders (eventee only)
 *  DELETE /reminders/:id              remove one of my own reminders (eventee only)
 *  PATCH  /reminders/event/:eventId   change an event's reminder times (creator only)
 *
 * The emails themselves are sent by the scheduler in src/services/reminders.ts.
 */
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Event } from '../models/Event.js';
import { Ticket } from '../models/Ticket.js';
import { Reminder } from '../models/Reminder.js';
import { protect, onlyRole } from '../middleware/auth.js';
import { cacheClear } from '../services/cache.js';

export const remindersRouter = Router();

/**
 * Add a reminder for an event I hold a ticket for.
 * Body: { eventId, hoursBefore }  for example hoursBefore 48 = two days before.
 */
remindersRouter.post('/', protect, onlyRole('eventee'), async (req, res) => {
  const { eventId, hoursBefore } = req.body;
  const hours = Number(hoursBefore);

  // The event id must be genuine and the hours must be a number above zero.
  if (!isValidObjectId(eventId) || !Number.isFinite(hours) || hours <= 0) {
    res.status(400).json({ message: 'eventId and a positive hoursBefore are required' });
    return;
  }

  // Only ticket holders can set reminders.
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

  // The moment to send = the event's time minus the chosen hours (in milliseconds).
  const remindAt = new Date(event.date.getTime() - hours * 60 * 60 * 1000);
  if (remindAt.getTime() <= Date.now()) {
    res.status(400).json({ message: 'That reminder time has already passed' });
    return;
  }

  // upsert means "create it if it does not exist". $setOnInsert fills the extra
  // fields only on creation, so the same reminder can never be stored twice.
  const reminder = await Reminder.findOneAndUpdate(
    { user: res.locals.user.id, event: eventId, remindAt },
    { $setOnInsert: { source: 'eventee', sent: false } },
    { upsert: true, new: true }
  );
  res.status(201).json(reminder);
});

/**
 * List the logged-in eventee's reminders, soonest first.
 */
remindersRouter.get('/mine', protect, onlyRole('eventee'), async (req, res) => {
  const reminders = await Reminder.find({ user: res.locals.user.id })
    .populate('event', 'title date')
    .sort({ remindAt: 1 });
  res.json(reminders);
});

/**
 * Remove one of my own reminders.
 * Only reminders that I set myself and that have not been sent yet can be removed.
 */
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

/**
 * Change the reminder times of one of MY events.
 * Body: { reminderHours }  for example [24, 168] = 1 day and 1 week before.
 */
remindersRouter.patch('/event/:eventId', protect, onlyRole('creator'), async (req, res) => {
  const eventId = String(req.params.eventId);
  const { reminderHours } = req.body;

  // Valid means: a genuine id, and a list of at least one number, every number above zero.
  const valid =
    isValidObjectId(eventId) &&
    Array.isArray(reminderHours) &&
    reminderHours.length > 0 &&
    reminderHours.every((h: unknown) => typeof h === 'number' && h > 0);
  if (!valid) {
    res.status(400).json({ message: 'reminderHours must be a list of positive numbers' });
    return;
  }

  // Searching by id AND creator makes sure the event belongs to this creator.
  // { new: true } returns the updated event.
  const event = await Event.findOneAndUpdate(
    { _id: eventId, creator: res.locals.user.id },
    { reminderHours },
    { new: true }
  );
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }

  // Remove the creator's unsent reminders for this event. The scheduler rebuilds them
  // from the new times, so nobody receives a reminder at an old time.
  await Reminder.deleteMany({ event: event._id, source: 'creator', sent: false });

  // The saved copies of events still show the old times, so throw them away.
  cacheClear('event');

  res.json(event);
});