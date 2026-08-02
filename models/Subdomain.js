const mongoose = require('mongoose');

const subdomainSchema = new mongoose.Schema({
  name: { type: String, required: true },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Subdomain', default: null },
  path: { type: String, required: true, unique: true },
  depth: { type: Number, required: true, min: 0, max: 6 },
  owner: { type: String, required: true },
  allowed_ports: [{ type: Number }],
  metadata: { type: Map, of: String, default: {} },
  protocol: {
    pttp: { type: Boolean, default: true },
    zrrps: { type: Boolean, default: true },
    phttps: { type: Boolean, default: false }
  },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
}, { timestamps: true });

subdomainSchema.index({ owner: 1 });
subdomainSchema.index({ depth: 1 });
subdomainSchema.index({ parent: 1 });

subdomainSchema.methods.getChildren = function() {
  return mongoose.model('Subdomain').find({ parent: this._id });
};

subdomainSchema.methods.getFullDomain = function(rootDomain = 'domain.com') {
  return `${this.path}.${rootDomain}`;
};

subdomainSchema.methods.getAncestors = async function() {
  const ancestors = [];
  let current = this;
  while (current.parent) {
    current = await mongoose.model('Subdomain').findById(current.parent);
    if (current) ancestors.unshift(current);
  }
  return ancestors;
};

subdomainSchema.statics.findByPath = function(path) {
  return this.findOne({ path });
};

subdomainSchema.statics.createNested = async function(name, parentPath, owner, ports = [8080], metadata = {}) {
  const parent = parentPath ? await this.findByPath(parentPath) : null;
  const depth = parent ? parent.depth + 1 : 1;

  if (depth > 6) throw new Error('Max depth (6) exceeded');

  const fullPath = parentPath ? `${name}.${parentPath}` : name;

  const existing = await this.findByPath(fullPath);
  if (existing) throw new Error('Subdomain already exists');

  return this.create({
    name,
    parent: parent?._id || null,
    path: fullPath,
    depth,
    owner,
    allowed_ports: ports,
    metadata
  });
};

const Subdomain = mongoose.model('Subdomain', subdomainSchema);

module.exports = Subdomain;
