/**
 * Analytics routes: numbers for creators about their events.
 *
 *  GET /analytics/overview   all-time totals across all my events (creator only)
 *  GET /analytics/events/:id numbers for one of my events (creator only)
 *
 * "Tickets sold" counts every ticket issued.
 * "Attendees" (or "scanned") counts only tickets whose QR code was scanned at the gate.
 * Revenue adds up only successful payments, in naira.
 */
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Event } from '../models/Event.js';
import { Ticket } from '../models/Ticket.js';
import { Payment } from '../models/Payment.js';
import { protect, onlyRole } from '../middleware/auth.js';

export const analyticsRouter = Router();

/**
 * All-time totals across every event the logged-in creator has made.
 * Returns { totalEvents, ticketsSold, attendees, revenue }.
 */
analyticsRouter.get('/overview', protect, onlyRole('creator'), async (req, res) => {
  // Collect the ids of all this creator's events into a list.
  const events = await Event.find({ creator: res.locals.user.id }).select('_id');
  const ids = events.map((e) => e._id);

  // Promise.all runs the three database questions at the same time, which is faster
  // than asking them one after another.
  const [ticketsSold, attendees, revenue] = await Promise.all([
    // Tickets issued for any of my events ($in means "is one of these").
    Ticket.countDocuments({ event: { $in: ids } }),

    // Tickets that were scanned at the gate ($ne means "not equal to", so scannedAt is set).
    Ticket.countDocuments({ event: { $in: ids }, scannedAt: { $ne: null } }),

    // Add up the amounts of successful payments: $match filters, $group with $sum adds.
    Payment.aggregate([
      { $match: { event: { $in: ids }, status: 'success' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);

  res.json({
    totalEvents: ids.length,
    ticketsSold,
    attendees,
    // If there are no payments yet, the list is empty, so use 0.
    revenue: revenue[0]?.total ?? 0,
  });
});

/**
 * Numbers for one event. The event must belong to the logged-in creator.
 */
analyticsRouter.get('/events/:id', protect, onlyRole('creator'), async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid event id' });
    return;
  }

  // Searching by id AND creator stops anyone from viewing another creator's numbers.
  const event = await Event.findOne({ _id: id, creator: res.locals.user.id });
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }

  const [ticketsSold, scanned, revenue] = await Promise.all([
    Ticket.countDocuments({ event: event._id }),
    Ticket.countDocuments({ event: event._id, scannedAt: { $ne: null } }),
    Payment.aggregate([
      { $match: { event: event._id, status: 'success' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);

  res.json({
    event: event.title,
    capacity: event.capacity,
    ticketsSold,
    // One person can hold only one ticket per event, so buyers equal tickets sold.
    eventeesWhoBought: ticketsSold,
    scanned,
    notScanned: ticketsSold - scanned,
    revenue: revenue[0]?.total ?? 0,
  });
});