/**
 * Payment routes: buy a ticket with Paystack and view payments.
 *
 *  POST /payments/initialize        start a payment for an event (eventee only)
 *  GET  /payments/verify/:reference confirm the payment and issue the ticket
 *  GET  /payments/creator           all payments for my events (creator only)
 *
 * The flow:
 *  1. The eventee calls /initialize and receives a Paystack payment link.
 *  2. The eventee pays on Paystack's page.
 *  3. Paystack sends the browser to /verify/:reference.
 *  4. We ask Paystack "did this payment really succeed?" and only then issue the ticket.
 * Free events skip Paystack and issue the ticket straight away.
 */
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { Event } from '../models/Event.js';
import { Payment } from '../models/Payment.js';
import { Ticket } from '../models/Ticket.js';
import { User } from '../models/User.js';
import { protect, onlyRole } from '../middleware/auth.js';

export const paymentsRouter = Router();

// The shape of the answers Paystack sends back. "any" means the data can be anything.
type PaystackReply = { status: boolean; message: string; data: any };

/**
 * Helper that talks to Paystack, so the same code is not repeated in every route.
 * path    is the part after https://api.paystack.co, for example /transaction/initialize
 * options are extra fetch settings, such as the method and body.
 * The secret key is sent in the Authorization header to prove the request is ours.
 */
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

/**
 * Start a payment. Only an eventee may buy tickets.
 * Body: { eventId }
 * Returns { authorization_url, reference }: open the link to pay on Paystack.
 */
paymentsRouter.post('/initialize', protect, onlyRole('eventee'), async (req, res) => {
  const { eventId } = req.body;

  // Check the event id is genuine before using it.
  if (!isValidObjectId(eventId)) {
    res.status(400).json({ message: 'A valid eventId is required' });
    return;
  }

  const event = await Event.findById(eventId);
  if (!event) {
    res.status(404).json({ message: 'Event not found' });
    return;
  }

  // No tickets for events that have already happened.
  if (event.date.getTime() < Date.now()) {
    res.status(400).json({ message: 'This event has already happened' });
    return;
  }

  // One ticket per person per event.
  const already = await Ticket.findOne({ event: event._id, eventee: res.locals.user.id });
  if (already) {
    res.status(409).json({ message: 'You already have a ticket for this event' });
    return;
  }

  // Do not sell more tickets than the event's capacity.
  const sold = await Ticket.countDocuments({ event: event._id });
  if (sold >= event.capacity) {
    res.status(409).json({ message: 'This event is sold out' });
    return;
  }

  // Paystack needs the buyer's email, so load the user.
  const user = await User.findById(res.locals.user.id);
  if (!user) {
    res.status(401).json({ message: 'User not found' });
    return;
  }

  // Free event: issue the ticket at once, with no payment.
  if (event.price === 0) {
    const ticket = await Ticket.create({
      event: event._id,
      eventee: user._id,
      reference: `FREE-${randomUUID()}`,
      // The secret text that will go inside the QR code.
      code: randomUUID(),
    });
    res.status(201).json({ message: 'Free ticket issued', ticket });
    return;
  }

  // A unique code that identifies this payment.
  const reference = `EVT-${randomUUID()}`;
  const base = process.env.BASE_URL || 'http://localhost:3000';

  // Ask Paystack to create the payment.
  const reply = await paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: user.email,
      // Paystack counts in kobo: 100 kobo = 1 naira, so we multiply by 100.
      amount: event.price * 100,
      reference,
      // After paying, Paystack sends the buyer's browser here.
      callback_url: `${base}/payments/verify/${reference}`,
    }),
  });

  // Paystack refused (for example a wrong key): 502 means "bad gateway".
  if (!reply.status) {
    res.status(502).json({ message: `Paystack error: ${reply.message}` });
    return;
  }

  // Record the payment as "pending" until we have confirmed it.
  await Payment.create({
    reference,
    event: event._id,
    eventee: user._id,
    amount: event.price,
  });

  // The client opens this link to pay on Paystack's page.
  res.json({ authorization_url: reply.data.authorization_url, reference });
});

/**
 * Confirm a payment and issue the ticket.
 * Paystack's redirect carries no login token, so this route is not protected.
 * The reference is a long random code, so it cannot be guessed.
 */
paymentsRouter.get('/verify/:reference', async (req, res) => {
  const reference = String(req.params.reference);

  const payment = await Payment.findOne({ reference });
  if (!payment) {
    res.status(404).json({ message: 'Payment not found' });
    return;
  }

  // Already confirmed earlier (for example the page was refreshed): return the same ticket,
  // so a second ticket is never created.
  if (payment.status === 'success') {
    const ticket = await Ticket.findOne({ reference });
    res.json({ message: 'Already verified', ticket });
    return;
  }

  // Ask Paystack whether this payment really succeeded.
  const reply = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);

  // It must have succeeded AND for the right amount, otherwise refuse (402 = payment required).
  if (!reply.status || reply.data.status !== 'success' || reply.data.amount !== payment.amount * 100) {
    res.status(402).json({ message: 'Payment not successful yet' });
    return;
  }

  // Mark the payment as paid and record when.
  payment.status = 'success';
  payment.paidAt = new Date();
  await payment.save();

  // Only now issue the ticket, with a fresh secret code for the QR.
  const ticket = await Ticket.create({
    event: payment.event,
    eventee: payment.eventee,
    reference,
    code: randomUUID(),
  });

  res.json({ message: 'Payment verified, ticket issued', ticket });
});

/**
 * Show all payments made for the logged-in creator's events, newest first.
 */
paymentsRouter.get('/creator', protect, onlyRole('creator'), async (req, res) => {
  // Collect the ids of this creator's events.
  const myEvents = await Event.find({ creator: res.locals.user.id }).select('_id');

  // $in means "is one of these". populate() swaps ids for readable details.
  const payments = await Payment.find({ event: { $in: myEvents.map((e) => e._id) } })
    .populate('event', 'title')
    .populate('eventee', 'name email')
    .sort({ createdAt: -1 });

  res.json(payments);
});