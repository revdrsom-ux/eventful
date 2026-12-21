/**
 * Payment model: one record per Paystack payment attempt.
 * It starts as "pending" and becomes "success" once Paystack confirms it.
 */
import { Schema, model } from 'mongoose';

const paymentSchema = new Schema(
  {
    // A unique code for this payment, shared with Paystack.
    reference: { type: String, required: true, unique: true },

    // What was bought, and who bought it.
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    eventee: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    // The amount in naira.
    amount: { type: Number, required: true },

    // Where the payment stands. Only these three values are allowed.
    status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },

    // When the payment was confirmed.
    paidAt: { type: Date },
  },
  { timestamps: true }
);

export const Payment = model('Payment', paymentSchema);