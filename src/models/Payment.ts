import { Schema, model } from 'mongoose';

const paymentSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    eventee: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
    paidAt: { type: Date },
  },
  { timestamps: true }
);

export const Payment = model('Payment', paymentSchema);