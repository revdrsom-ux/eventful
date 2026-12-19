import { Schema, model } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['creator', 'eventee'], default: 'eventee' },
  },
  { timestamps: true }
);

export const User = model('User', userSchema);