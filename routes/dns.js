const express = require('express');
const router = express.Router();
const { Subdomain } = require('../models');
const DNSZoneManager = require('../core/dns-zone-manager');
const Parser = require('../core/parser-ultimate');
const subdomainRouter = require('../core/subdomain-router');
const logger = require('../utils/logger');

const parser = new Parser();
const dnsManager = new DNSZoneManager(parser);

router.get('/export', async (req, res) => {
  try {
    const { format = 'bind', domain } = req.query;

    if (format === 'json') {
      const data = dnsManager.exportJSON(domain);
      return res.json({ success: true, data: JSON.parse(data) });
    }

    const zone = dnsManager.exportZone(domain);
    res.type('text/plain');
    res.send(zone);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/zone/:domain(*)', async (req, res) => {
  try {
    const { domain } = req.params;
    const zone = dnsManager.exportZone(domain);
    res.type('text/plain');
    res.send(zone);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/reverse', async (req, res) => {
  try {
    const { subnet = '10.0.0' } = req.query;
    const ptrRecords = dnsManager.generateReverseZone(subnet);
    res.json({ success: true, data: ptrRecords });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/import', async (req, res) => {
  try {
    const { zone_content } = req.body;

    if (!zone_content) {
      return res.status(400).json({ success: false, error: 'zone_content required' });
    }

    const records = dnsManager.importZone(zone_content);
    res.json({ success: true, records_imported: records.length, data: records });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/sync', async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    
    const DB_PATH = path.join(__dirname, '../db/subdomains.json');
    const data = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    
    const result = dnsManager.exportAllZones(data);
    
    logger.info({ event: 'dns_sync', zones: result.length });
    res.json({ success: true, zones_exported: result.length, details: result });
  } catch (err) {
    logger.error({ event: 'dns_sync_error', error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/zones', async (req, res) => {
  try {
    const zones = dnsManager.getZoneFiles();
    res.json({ success: true, zones });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/zone-file/:domain(*)', async (req, res) => {
  try {
    const { domain } = req.params;
    const zones = dnsManager.getZoneFiles();
    const zoneFile = zones.find(z => z.name === `${domain}.zone`);
    
    if (!zoneFile) {
      return res.status(404).json({ success: false, error: 'Zone file not found' });
    }

    const fs = require('fs');
    const content = fs.readFileSync(zoneFile.path, 'utf8');
    
    res.json({ success: true, zone: { ...zoneFile, content } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
