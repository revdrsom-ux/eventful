import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { Event } from '../models/Event.js';
import { Payment } from '../models/Payment.js';
import { Ticket } from '../models/Ticket.js';
import { User } from '../models/User.js';
import { protect, onlyRole } from '../middleware/auth.js';

export const paymentsRouter = Router();

type PaystackReply = { status: boolean; message: string; data: any };

async function paystack(path: string, options: RequestInit = {}): Promise<PaystackReply> {
  const response = await fetch(`https://api.paystack.co${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  return (await response.json()) as PaystackReply;
}

paymentsRouter.post('/initialize', protect, onlyRole('eventee'), async (req, res) => {
  const { eventId } = req.body;
  if (!isValidObjectId(eventId)) {
    res.status(400).json({ message: 'A valid eventId is required' });
    return;
  }
  const event = await Event.findById(eventId);
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }
  if (event.date.getTime() < Date.now()) {
    res.status(400).json({ message: 'This event has already happened' });
    return;
  }
  const already = await Ticket.findOne({ event: event._id, eventee: res.locals.user.id });
  if (already) {
    res.status(409).json({ message: 'You already have a ticket for this event' });
    return;
  }
  const sold = await Ticket.countDocuments({ event: event._id });
  if (sold >= event.capacity) {
    res.status(409).json({ message: 'This event is sold out' });
    return;
  }
  const user = await User.findById(res.locals.user.id);
  if (!user) {
    res.status(401).json({ message: 'User not found' });
    return;
  }
  if (event.price === 0) {
    const ticket = await Ticket.create({
      event: event._id,
      eventee: user._id,
      reference: `FREE-${randomUUID()}`,
      code: randomUUID(),
    });
    res.status(201).json({ message: 'Free ticket issued', ticket });
    return;
  }
  const reference = `EVT-${randomUUID()}`;
  const base = process.env.BASE_URL || 'http://localhost:3000';
  const reply = await paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: user.email,
      amount: event.price * 100,
      reference,
      callback_url: `${base}/payments/verify/${reference}`,
    }),
  });
  if (!reply.status) {
    res.status(502).json({ message: `Paystack error: ${reply.message}` });
    return;
  }
  await Payment.create({
    reference,
    event: event._id,
    eventee: user._id,
    amount: event.price,
  });
  res.json({ authorization_url: reply.data.authorization_url, reference });
});

paymentsRouter.get('/verify/:reference', async (req, res) => {
  const reference = String(req.params.reference);
  const payment = await Payment.findOne({ reference });
  if (!payment) {
    res.status(404).json({ message: 'Payment not found' });
    return;
  }
  if (payment.status === 'success') {
    const ticket = await Ticket.findOne({ reference });
    res.json({ message: 'Already verified', ticket });
    return;
  }
  const reply = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
  if (!reply.status || reply.data.status !== 'success' || reply.data.amount !== payment.amount * 100) {
    res.status(402).json({ message: 'Payment not successful yet' });
    return;
  }
  payment.status = 'success';
  payment.paidAt = new Date();
  await payment.save();
  const ticket = await Ticket.create({
    event: payment.event,
    eventee: payment.eventee,
    reference,
    code: randomUUID(),
  });
  res.json({ message: 'Payment verified, ticket issued', ticket });
});

paymentsRouter.get('/creator', protect, onlyRole('creator'), async (req, res) => {
  const myEvents = await Event.find({ creator: res.locals.user.id }).select('_id');
  const payments = await Payment.find({ event: { $in: myEvents.map((e) => e._id) } })
    .populate('event', 'title')
    .populate('eventee', 'name email')
    .sort({ createdAt: -1 });
  res.json(payments);
});