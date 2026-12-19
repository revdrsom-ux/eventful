import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { Event } from '../models/Event.js';
import { Ticket } from '../models/Ticket.js';
import { Payment } from '../models/Payment.js';
import { protect, onlyRole } from '../middleware/auth.js';

export const analyticsRouter = Router();

analyticsRouter.get('/overview', protect, onlyRole('creator'), async (req, res) => {
  const events = await Event.find({ creator: res.locals.user.id }).select('_id');
  const ids = events.map((e) => e._id);
  const [ticketsSold, attendees, revenue] = await Promise.all([
    Ticket.countDocuments({ event: { $in: ids } }),
    Ticket.countDocuments({ event: { $in: ids }, scannedAt: { $ne: null } }),
    Payment.aggregate([
      { $match: { event: { $in: ids }, status: 'success' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);
  res.json({
    totalEvents: ids.length,
    ticketsSold,
    attendees,
    revenue: revenue[0]?.total ?? 0,
  });
});

analyticsRouter.get('/events/:id', protect, onlyRole('creator'), async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid event id' });
    return;
  }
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
    eventeesWhoBought: ticketsSold,
    scanned,
    notScanned: ticketsSold - scanned,
    revenue: revenue[0]?.total ?? 0,
  });
});