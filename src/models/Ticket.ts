import { Schema, model } from 'mongoose';

const ticketSchema = new Schema(
  {
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    eventee: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reference: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    scannedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ticketSchema.index({ event: 1, eventee: 1 }, { unique: true });

export const Ticket = model('Ticket', ticketSchema);