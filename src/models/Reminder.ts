/**
 * Reminder model: one record per email reminder to be sent.
 * The scheduler in src/services/reminders.ts sends each one when its time comes.
 */
import { Schema, model } from 'mongoose';

const reminderSchema = new Schema(
  {
    // Who gets the reminder, and which event it is about.
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },

    // The exact moment to send it.
    remindAt: { type: Date, required: true },

    // Who set it: the creator (on the event) or the eventee (their own).
    source: { type: String, enum: ['creator', 'eventee'], required: true },

    // Becomes true once the email has been sent, so it is never sent twice.
    sent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// The same reminder (same person, event and time) can never be stored twice.
reminderSchema.index({ user: 1, event: 1, remindAt: 1 }, { unique: true });

export const Reminder = model('Reminder', reminderSchema);