const mongoose = require('mongoose');

const nodeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  type: { type: String, enum: ['root', 'subdomain', 'leaf'], required: true },
  host: { type: String, required: true },
  port: { type: Number, required: true },
  owner: { type: String },
  status: { type: String, enum: ['online', 'offline', 'degraded'], default: 'online' },
  last_seen: { type: Date, default: Date.now },
  metadata: { type: Map, of: String, default: {} }
}, { timestamps: true });

nodeSchema.index({ name: 1 });
nodeSchema.index({ type: 1 });
nodeSchema.index({ status: 1 });

const Node = mongoose.model('Node', nodeSchema);

module.exports = Node;
