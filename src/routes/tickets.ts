/**
 * Ticket routes: list my tickets, get a ticket's QR code, and scan tickets at the gate.
 *
 *  GET  /tickets/mine    my tickets (eventee only)
 *  GET  /tickets/:id/qr  QR code for one of my tickets (eventee only)
 *  POST /tickets/scan    scan a ticket code at the gate (creator only)
 *
 * The QR code holds only the ticket's secret "code", a random text nobody can guess.
 * A ticket can be scanned once: the second scan is refused.
 */
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import QRCode from 'qrcode';
import { Ticket } from '../models/Ticket.js';
import { Event } from '../models/Event.js';
import { User } from '../models/User.js';
import { protect, onlyRole } from '../middleware/auth.js';

export const ticketsRouter = Router();

/**
 * List the logged-in eventee's tickets, newest first.
 * populate() swaps the event id for the event's title, venue and date.
 */
ticketsRouter.get('/mine', protect, onlyRole('eventee'), async (req, res) => {
  const tickets = await Ticket.find({ eventee: res.locals.user.id })
    .populate('event', 'title venue date')
    .sort({ createdAt: -1 });
  res.json(tickets);
});

/**
 * Return the QR code of one ticket.
 * By default the reply is a PNG picture. Add ?format=json to get the code and
 * the QR as a data URL instead (handy for websites and apps).
 */
ticketsRouter.get('/:id/qr', protect, onlyRole('eventee'), async (req, res) => {
  const id = String(req.params.id);
  if (!isValidObjectId(id)) {
    res.status(400).json({ message: 'Invalid ticket id' });
    return;
  }

  // Search by ticket id AND owner, so nobody can fetch someone else's QR code.
  const ticket = await Ticket.findOne({ _id: id, eventee: res.locals.user.id });
  if (!ticket) {
    res.status(404).json({ message: 'Ticket not found' });
    return;
  }

  // ?format=json: send the QR as text that can sit inside a web page.
  if (req.query.format === 'json') {
    const dataUrl = await QRCode.toDataURL(ticket.code);
    res.json({ code: ticket.code, qr: dataUrl });
    return;
  }

  // Default: send a 400-pixel-wide PNG picture.
  const png = await QRCode.toBuffer(ticket.code, { width: 400 });
  res.type('png').send(png);
});

/**
 * Scan a ticket at the gate. Only a creator may do this, and only for their own events.
 * Body: { code }  (the text inside the QR code)
 */
ticketsRouter.post('/scan', protect, onlyRole('creator'), async (req, res) => {
  // "?? ''" gives an empty text if code is missing, so String() never fails.
  const code = String(req.body.code ?? '');
  if (!code) {
    res.status(400).json({ message: 'code is required' });
    return;
  }

  // Find the ticket that owns this code.
  const ticket = await Ticket.findOne({ code });
  if (!ticket) {
    res.status(404).json({ message: 'Invalid ticket' });
    return;
  }

  // The ticket must belong to an event created by THIS creator.
  // toString() turns the database id into plain text so it can be compared.
  const event = await Event.findById(ticket.event);
  if (!event || event.creator.toString() !== res.locals.user.id) {
    res.status(403).json({ message: 'This ticket is not for one of your events' });
    return;
  }

  // Mark the ticket as used, but ONLY if it has not been scanned yet.
  // Finding and updating happen in one step, so two scans at the same moment
  // cannot both succeed. { new: true } returns the updated ticket.
  const marked = await Ticket.findOneAndUpdate(
    { code, scannedAt: null },
    { scannedAt: new Date() },
    { new: true }
  );

  // Nothing matched: the ticket was already used. 409 means "conflict".
  if (!marked) {
    res.status(409).json({ message: 'Ticket already used', scannedAt: ticket.scannedAt });
    return;
  }

  // Show the gate staff who the ticket belongs to.
  const eventee = await User.findById(ticket.eventee).select('name email');
  res.json({ message: 'Valid ticket, entry allowed', event: event.title, eventee: eventee?.name });
});