import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import QRCode from 'qrcode';
import { Ticket } from '../models/Ticket.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { protect, onlyRole } from '../middleware/auth.js';

export const ticketsRouter = Router();

ticketsRouter.get('/mine', protect, onlyRole('eventee'), async (req, res) => {
  const tickets = await Ticket.find({ eventee: res.locals.user.id })
    .populate('event', 'title venue date')
    .sort({ createdAt: -1 });
  res.json(tickets);
});

ticketsRouter.get('/:id/qr', protect, onlyRole('eventee'), async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid ticket id' });
    return;
  }
  const ticket = await Ticket.findOne({ _id: id, eventee: res.locals.user.id });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }
  if (req.query.format === 'json') {
    const dataUrl = await QRCode.toDataURL(ticket.code);
    res.json({ code: ticket.code, qr: dataUrl });
    return;
  }
  const png = await QRCode.toBuffer(ticket.code, { width: 400 });
  res.type('png').send(png);
});

ticketsRouter.post('/scan', protect, onlyRole('creator'), async (req, res) => {
  const code = String(req.body.code ?? '');
  if (!code) {
    res.status(400).json({ message: 'code is required' });
    return;
  }
  const ticket = await Ticket.findOne({ code });
  if (!ticket) {
    res.status(404).json({ message: 'Invalid ticket' });
    return;
  }
  const event = await Event.findById(ticket.event);
  if (!event || event.creator.toString() !== res.locals.user.id) {
    res.status(403).json({ message: 'This ticket is not for one of your events' });
    return;
  }
  const marked = await Ticket.findOneAndUpdate(
    { code, scannedAt: null },
    { scannedAt: new Date() },
    { new: true }
  );
  if (!marked) {
    res.status(409).json({ message: 'Ticket already used', scannedAt: ticket.scannedAt });
    return;
  }
  const eventee = await User.findById(ticket.eventee).select('name email');
  res.json({ message: 'Valid ticket, entry allowed', event: event.title, eventee: eventee?.name });
});