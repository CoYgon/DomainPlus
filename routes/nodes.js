const express = require('express');
const router = express.Router();
const { Node } = require('../models');

router.post('/register', async (req, res) => {
  try {
    const { name, type, host, port, owner, metadata = {} } = req.body;

    if (!name || !type || !host || !port) {
      return res.status(400).json({ success: false, error: 'name, type, host, port required' });
    }

    const node = await Node.findOneAndUpdate(
      { name, host, port },
      { 
        name, type, host, port, owner, metadata,
        last_seen: new Date(),
        status: 'online'
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, data: node });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/list', async (req, res) => {
  try {
    const { type, status } = req.query;
    
    let query = {};
    if (type) query.type = type;
    if (status) query.status = status;

    const nodes = await Node.find(query);
    res.json({ success: true, total: nodes.length, data: nodes });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const total = await Node.countDocuments();
    const byType = await Node.aggregate([
      { $group: { _id: '$type', count: { $sum: 1 } } }
    ]);
    const byStatus = await Node.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);

    res.json({ success: true, data: { total, byType, byStatus } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const node = await Node.findByIdAndDelete(req.params.id);
    if (!node) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }
    res.json({ success: true, message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
