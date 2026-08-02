const express = require('express');
const router = express.Router();
const { Webhook } = require('../models');
const webhookSystem = require('../core/webhook-system');
const crypto = require('crypto');

router.post('/', async (req, res) => {
  try {
    const { url, events = ['*'], headers = {}, secret } = req.body;

    if (!url) {
      return res.status(400).json({ success: false, error: 'url required' });
    }

    const webhook = await Webhook.create({
      url,
      events,
      headers,
      secret: secret || crypto.randomBytes(32).toString('hex')
    });

    res.json({ success: true, data: webhook });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const webhooks = await Webhook.find().select('-__v');
    res.json({ success: true, data: webhooks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const webhook = await Webhook.findById(req.params.id);
    if (!webhook) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }
    res.json({ success: true, data: webhook });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/:id/test', async (req, res) => {
  try {
    const webhook = await Webhook.findById(req.params.id);
    if (!webhook) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }

    const result = await webhookSystem.test(req.params.id);
    res.json({ success: result.success, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const webhook = await Webhook.findByIdAndDelete(req.params.id);
    if (!webhook) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }
    res.json({ success: true, message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { url, events, active, headers } = req.body;

    const webhook = await Webhook.findByIdAndUpdate(
      req.params.id,
      {
        ...(url && { url }),
        ...(events && { events }),
        ...(typeof active === 'boolean' && { active }),
        ...(headers && { headers })
      },
      { new: true }
    );

    if (!webhook) {
      return res.status(404).json({ success: false, error: 'Not found' });
    }

    res.json({ success: true, data: webhook });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
