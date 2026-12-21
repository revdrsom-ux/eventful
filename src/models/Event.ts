/**
 * Event model: one record per event that a creator publishes.
 */
import { Schema, model } from 'mongoose';

const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    venue: { type: String, required: true, trim: true },

    // A label such as concert, theatre, sports or conference.
    category: { type: String, default: 'general' },

    // When the event starts (a real date and time).
    date: { type: Date, required: true },

    // Ticket price in naira. 0 means a free event, and min stops negative prices.
    price: { type: Number, default: 0, min: 0 },

    // The most tickets that can be sold. It must be at least 1.
    capacity: { type: Number, required: true, min: 1 },

    // How many hours before the event reminders go out, for example [24, 168]
    // means one day before and one week before.
    reminderHours: { type: [Number], default: [24] },

    // The user who created the event. ref links it to the User model.
    creator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const Event = model('Event', eventSchema);