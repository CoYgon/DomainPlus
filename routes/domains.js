const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const { Subdomain, Webhook, Node } = require('../models');
const webhookSystem = require('../core/webhook-system');
const logger = require('../utils/logger');
const subdomainRouter = require('../core/subdomain-router');
const fs = require('fs');
const path = require('path');

const isMongoConnected = () => mongoose.connection.readyState === 1;

const DB_PATH = path.join(__dirname, '../db/subdomains.json');

function loadJSONDB() {
  try {
    if (fs.existsSync(DB_PATH)) {
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    }
  } catch (e) {}
  return { 'domain.com': { owner: 'root', allowed_ports: [8080], children: {} } };
}

function saveJSONDB(db) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
  } catch (e) {
    logger.error('Failed to save JSON DB:', e.message);
  }
}

router.post('/create', async (req, res) => {
  try {
    const { path, owner, ports = [8080], metadata = {} } = req.body;
    
    if (!path || !owner) {
      return res.status(400).json({ success: false, error: 'path and owner required' });
    }

    const parts = path.split('.');
    if (parts.length > 6) {
      return res.status(400).json({ success: false, error: 'Max depth (6) exceeded' });
    }

    if (isMongoConnected()) {
      const [name, ...parentParts] = parts.reverse();
      const parentPath = parentParts.reverse().join('.');

      const subdomain = await Subdomain.createNested(name, parentPath || null, owner, ports, metadata);

      await syncJSONFromMongoDB();

      webhookSystem.trigger(webhookSystem.EVENTS.SUBDOMAIN_CREATED, {
        id: subdomain._id,
        path: subdomain.path,
        owner: subdomain.owner
      });

      logger.info({ action: 'create', path: subdomain.path, owner });
      return res.json({ success: true, data: subdomain, source: 'mongodb' });
    }

    const jsonDb = loadJSONDB();
    const result = createSubdomainInJSON(jsonDb, parts, owner, ports, metadata);
    
    if (!result.success) {
      return res.status(400).json({ success: false, error: result.error });
    }

    saveJSONDB(jsonDb);
    subdomainRouter.refreshDB(jsonDb);

    logger.info({ action: 'create_json', path, owner });
    res.json({ 
      success: true, 
      data: { path, owner, ports, depth: parts.length },
      source: 'json' 
    });

  } catch (err) {
    logger.error({ action: 'create_error', error: err.message });
    res.status(400).json({ success: false, error: err.message });
  }
});

function createSubdomainInJSON(db, pathParts, owner, ports, metadata) {
  if (pathParts.length === 0) {
    return { success: false, error: 'Path is empty' };
  }

  let current = db['domain.com'];
  
  for (let i = 0; i < pathParts.length; i++) {
    const part = pathParts[i];
    const isLast = i === pathParts.length - 1;
    
    if (isLast) {
      if (!current.children) {
        current.children = {};
      }
      
      if (current.children[part]) {
        return { success: false, error: `Subdomain '${part}' already exists` };
      }
      
      current.children[part] = {
        owner,
        allowed_ports: ports,
        metadata: metadata || {},
        created_at: new Date().toISOString()
      };
      
      return { success: true };
    } else {
      if (!current.children) {
        current.children = {};
      }
      
      if (!current.children[part]) {
        current.children[part] = {
          owner: 'parent',
          allowed_ports: [8080],
          children: {}
        };
      }
      
      current = current.children[part];
    }
  }
}

router.get('/list', async (req, res) => {
  try {
    const { path, depth = 1 } = req.query;

    if (isMongoConnected()) {
      let query = {};
      if (path) {
        query.path = { $regex: `^${path}` };
      }
      if (depth) {
        query.depth = { $lte: parseInt(depth) };
      }
      const subdomains = await Subdomain.find(query).select('-__v');
      return res.json({ success: true, total: subdomains.length, data: subdomains, source: 'mongodb' });
    }

    const jsonDb = loadJSONDB();
    const results = [];
    
    function traverse(node, currentPath = '') {
      if (currentPath) {
        results.push({
          path: currentPath,
          owner: node.owner,
          allowed_ports: node.allowed_ports,
          depth: currentPath.split('.').length
        });
      }
      if (node.children) {
        for (const [key, child] of Object.entries(node.children)) {
          const newPath = currentPath ? `${key}.${currentPath}` : key;
          traverse(child, newPath);
        }
      }
    }

    traverse(jsonDb['domain.com']);
    res.json({ success: true, total: results.length, data: results, source: 'json' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/info/:path(*)', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const subdomain = await Subdomain.findOne({ path: req.params.path });
      
      if (!subdomain) {
        return res.status(404).json({ success: false, error: 'Not found' });
      }

      const children = await Subdomain.find({ parent: subdomain._id });

      return res.json({
        success: true,
        data: {
          ...subdomain.toObject(),
          children: children.map(c => c.path)
        }
      });
    }

    const jsonDb = loadJSONDB();
    const targetPath = req.params.path;
    const parts = targetPath.split('.');
    
    let current = jsonDb['domain.com'];
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!current || !current.children || !current.children[parts[i]]) {
        return res.status(404).json({ success: false, error: 'Not found' });
      }
      current = current.children[parts[i]];
    }

    const children = current.children ? Object.keys(current.children) : [];

    res.json({
      success: true,
      data: {
        path: targetPath,
        owner: current.owner,
        allowed_ports: current.allowed_ports,
        children: children,
        source: 'json'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/update/:path(*)', async (req, res) => {
  try {
    const { owner, ports, status, metadata } = req.body;
    
    if (isMongoConnected()) {
      const subdomain = await Subdomain.findOneAndUpdate(
        { path: req.params.path },
        { 
          ...(owner && { owner }),
          ...(ports && { allowed_ports: ports }),
          ...(status && { status }),
          ...(metadata && { metadata })
        },
        { new: true }
      );

      if (!subdomain) {
        return res.status(404).json({ success: false, error: 'Not found' });
      }

      await syncJSONFromMongoDB();

      webhookSystem.trigger(webhookSystem.EVENTS.SUBDOMAIN_UPDATED, {
        path: subdomain.path,
        changes: req.body
      });

      return res.json({ success: true, data: subdomain, source: 'mongodb' });
    }

    const jsonDb = loadJSONDB();
    const targetPath = req.params.path;
    const parts = targetPath.split('.');
    
    let current = jsonDb['domain.com'];
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!current || !current.children || !current.children[parts[i]]) {
        return res.status(404).json({ success: false, error: 'Not found' });
      }
      current = current.children[parts[i]];
    }

    if (owner) current.owner = owner;
    if (ports) current.allowed_ports = ports;
    if (status) current.status = status;
    if (metadata) current.metadata = metadata;

    saveJSONDB(jsonDb);
    subdomainRouter.refreshDB(jsonDb);

    logger.info({ action: 'update_json', path: targetPath });
    res.json({ success: true, data: { path: targetPath, owner: current.owner, ports: current.allowed_ports }, source: 'json' });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/delete/:path(*)', async (req, res) => {
  try {
    const { force = false } = req.query;
    
    if (isMongoConnected()) {
      const subdomain = await Subdomain.findOne({ path: req.params.path });

      if (!subdomain) {
        return res.status(404).json({ success: false, error: 'Not found' });
      }

      const children = await Subdomain.find({ parent: subdomain._id });
      if (children.length > 0 && !force) {
        return res.status(400).json({ 
          success: false, 
          error: 'Has children. Use ?force=true to delete recursively' 
        });
      }

      if (force) {
        await Subdomain.deleteMany({ path: { $regex: `^${req.params.path}` } });
      } else {
        await Subdomain.findByIdAndDelete(subdomain._id);
      }

      await syncJSONFromMongoDB();

      webhookSystem.trigger(webhookSystem.EVENTS.SUBDOMAIN_DELETED, {
        path: req.params.path,
        force
      });

      logger.info({ action: 'delete', path: req.params.path, force });
      return res.json({ success: true, message: 'Deleted', source: 'mongodb' });
    }

    const jsonDb = loadJSONDB();
    const targetPath = req.params.path;
    const parts = targetPath.split('.');
    
    if (parts.length === 1) {
      return res.status(400).json({ success: false, error: 'Cannot delete root domain' });
    }

    let current = jsonDb['domain.com'];
    const parentParts = parts.slice(0, -1);
    const lastPart = parts[parts.length - 1];

    for (let i = 0; i < parentParts.length; i++) {
      if (!current || !current.children || !current.children[parentParts[i]]) {
        return res.status(404).json({ success: false, error: 'Not found' });
      }
      current = current.children[parentParts[i]];
    }

    if (!current.children || !current.children[lastPart]) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }

    const targetNode = current.children[lastPart];
    
    if (targetNode.children && Object.keys(targetNode.children).length > 0 && !force) {
      return res.status(400).json({ 
        success: false, 
        error: 'Has children. Use ?force=true to delete recursively' 
      });
    }

    if (force) {
      deleteRecursive(current.children, lastPart);
    } else {
      delete current.children[lastPart];
    }

    saveJSONDB(jsonDb);
    subdomainRouter.refreshDB(jsonDb);

    logger.info({ action: 'delete_json', path: targetPath, force });
    res.json({ success: true, message: 'Deleted', source: 'json' });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

function deleteRecursive(parent, key) {
  if (parent[key] && parent[key].children) {
    for (const childKey of Object.keys(parent[key].children)) {
      deleteRecursive(parent[key].children, childKey);
    }
  }
  delete parent[key];
}

router.get('/stats', async (req, res) => {
  try {
    if (isMongoConnected()) {
      const total = await Subdomain.countDocuments();
      const byDepth = await Subdomain.aggregate([
        { $group: { _id: '$depth', count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]);
      const byOwner = await Subdomain.aggregate([
        { $group: { _id: '$owner', count: { $sum: 1 } } }
      ]);

      return res.json({
        success: true,
        data: { total, maxDepth: 6, byDepth, byOwner, source: 'mongodb' }
      });
    }

    const jsonDb = loadJSONDB();
    let total = 0;
    const byDepth = {};
    const byOwner = {};

    function traverse(node) {
      total++;
      const depth = node.depth || 0;
      byDepth[depth] = (byDepth[depth] || 0) + 1;
      if (node.owner) {
        byOwner[node.owner] = (byOwner[node.owner] || 0) + 1;
      }
      if (node.children) {
        for (const child of Object.values(node.children)) {
          child.depth = (node.depth || 0) + 1;
          traverse(child);
        }
      }
    }

    traverse(jsonDb['domain.com']);

    res.json({
      success: true,
      data: {
        total,
        maxDepth: 6,
        byDepth: Object.entries(byDepth).map(([k, v]) => ({ _id: parseInt(k), count: v })),
        byOwner: Object.entries(byOwner).map(([k, v]) => ({ _id: k, count: v })),
        source: 'json'
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

async function syncJSONFromMongoDB() {
  if (!isMongoConnected()) {
    return;
  }
  try {
    const allSubdomains = await Subdomain.find({});
    subdomainRouter.syncFromMongoDB(allSubdomains);
    logger.info('JSON DB synced from MongoDB');
  } catch (err) {
    logger.error('JSON DB sync failed:', err.message);
  }
}

module.exports = router;
