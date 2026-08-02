const mongoose = require('mongoose');

const webhookSchema = new mongoose.Schema({
  url: { type: String, required: true },
  events: [{ type: String }],
  secret: { type: String },
  headers: { type: Map, of: String, default: {} },
  active: { type: Boolean, default: true },
  stats: {
    success: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    last_triggered: { type: Date }
  },
  created_at: { type: Date, default: Date.now }
}, { timestamps: true });

webhookSchema.index({ active: 1 });

const Webhook = mongoose.model('Webhook', webhookSchema);

module.exports = Webhook;
