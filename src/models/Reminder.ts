import { Schema, model } from 'mongoose';

const reminderSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    remindAt: { type: Date, required: true },
    source: { type: String, enum: ['creator', 'eventee'], required: true },
    sent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

reminderSchema.index({ user: 1, event: 1, remindAt: 1 }, { unique: true });

export const Reminder = model('Reminder', reminderSchema);