/**
 * Ticket model: one record per ticket issued, after a successful payment
 * (or immediately for a free event).
 */
import { Schema, model } from 'mongoose';

const ticketSchema = new Schema(
  {
    // The event this ticket is for, and the person who holds it.
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    eventee: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    // The payment reference that produced this ticket (FREE-... for free events).
    reference: { type: String, required: true },

    // The secret text inside the QR code. unique means no two tickets share a code.
    code: { type: String, required: true, unique: true },

    // null until the ticket is scanned at the gate. This is how a second scan is refused.
    scannedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One person can hold only one ticket per event.
ticketSchema.index({ event: 1, eventee: 1 }, { unique: true });

export const Ticket = model('Ticket', ticketSchema);