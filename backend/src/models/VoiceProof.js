const mongoose = require('mongoose');

/**
 * VoiceProof - a short clip of the customer saying "haan" to a credit sale.
 * Settles month-end disputes: the owner can play back the agreement.
 */
const voiceProofSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sale_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', required: true },
  customer_name: { type: String, trim: true, maxlength: 100 },
  amount: { type: Number, min: 0 },
  audio: { type: String, required: true } // data:audio/webm;base64,... (max ~450 KB)
}, { timestamps: true });

voiceProofSchema.index({ user_id: 1, createdAt: -1 });

module.exports = mongoose.model('VoiceProof', voiceProofSchema);
