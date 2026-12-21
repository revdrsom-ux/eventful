/**
 * User model: one record per person who has signed up.
 *
 * A user is either a "creator" (publishes events and scans tickets) or an
 * "eventee" (buys tickets and attends events).
 */
import { Schema, model } from 'mongoose';

// A schema describes the shape of the data, like a form with fixed boxes.
const userSchema = new Schema(
  {
    // The person's name. trim removes extra spaces at the start and end.
    name: { type: String, required: true, trim: true },

    // The login email. unique means no two users can share one,
    // and lowercase stores it in small letters so "A@x.com" and "a@x.com" match.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },

    // The password, stored only in scrambled (hashed) form, never as plain text.
    password: { type: String, required: true },

    // Only these two roles exist. New users are eventees unless they choose creator.
    role: { type: String, enum: ['creator', 'eventee'], default: 'eventee' },
  },
  // timestamps adds createdAt and updatedAt automatically.
  { timestamps: true }
);

// model() turns the schema into a tool for saving and finding users.
export const User = model('User', userSchema);