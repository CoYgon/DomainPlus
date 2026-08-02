require('dotenv').config();
const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const logger = require('./utils/logger');
const config = require('./utils/config');
const { Subdomain, Webhook, Node } = require('./models');
const DNSZoneManager = require('./core/dns-zone-manager');
const Parser = require('./core/parser-ultimate');
const webhookSystem = require('./core/webhook-system');
const subdomainRouter = require('./core/subdomain-router');
const pageGenerator = require('./core/page-generator');
const dnsManager = new DNSZoneManager(new Parser());

const app = express();
const PORT = process.env.PORT || 8080;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/domainplus';

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(subdomainRouter.middleware());

app.use(express.static('public'));
app.use(express.static('static'));

app.use((req, res, next) => {
  logger.info({ method: req.method, path: req.path, ip: req.ip, host: req.headers.host });
  next();
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date() });
});

app.get('/ready', async (req, res) => {
  const mongoStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.json({ status: mongoStatus, version: '26.1.3' });
});

app.get('/', (req, res, next) => {
  if (req.subdomain) {
    return pageGenerator.handleSubdomainRequest(req, res);
  }
  next();
});

app.get('/:path(*)', (req, res, next) => {
  if (req.subdomain) {
    return pageGenerator.handleSubdomainRequest(req, res);
  }
  next();
});

app.use('/api/domains', require('./routes/domains'));
app.use('/api/webhooks', require('./routes/webhooks'));
app.use('/api/dns', require('./routes/dns'));
app.use('/api/nodes', require('./routes/nodes'));

app.use((err, req, res, next) => {
  logger.error({ error: err.message, stack: err.stack });
  res.status(500).json({ success: false, error: err.message });
});

async function connectDB() {
  try {
    await mongoose.connect(MONGO_URI);
    logger.info('MongoDB connected: ' + MONGO_URI);
  } catch (err) {
    logger.warn('MongoDB connection failed, using JSON DB only:', err.message);
    logger.info('JSON DB mode: ENABLED');
  }
}

async function startServer() {
  await connectDB();
  
  await syncMongoDBToJSON();
  await syncDNSZone();
  
  const server = http.createServer(app);
  
  require('./protocols/pttp');
  require('./protocols/zrrps');
  
  startDNSWatcher();
  
  server.listen(PORT, '0.0.0.0', () => {
    logger.info(`🚀 Domain+ Server: 0.0.0.0:${PORT}`);
    logger.info(`   MongoDB: ${MONGO_URI}`);
    logger.info(`   Max Depth: 6`);
    logger.info(`   Subdomain Routing: ENABLED`);
    logger.info(`   Real-time DNS: ENABLED`);
  });
}

async function syncDNSZone() {
  try {
    const DB_PATH = path.join(__dirname, 'db/subdomains.json');
    if (fs.existsSync(DB_PATH)) {
      const data = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      const results = dnsManager.exportAllZones(data);
      logger.info(`DNS zones exported: ${results.length}`);
    }
  } catch (err) {
    logger.warn('DNS sync failed:', err.message);
  }
}

function startDNSWatcher() {
  const DB_PATH = path.join(__dirname, 'db/subdomains.json');
  
  fs.watch(DB_PATH, (eventType) => {
    if (eventType === 'change') {
      logger.info('Subdomains changed, updating DNS zones...');
      
      setTimeout(async () => {
        try {
          const data = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
          const results = dnsManager.exportAllZones(data);
          logger.info(`DNS zones updated: ${results.length} zones`);
          
          webhookSystem.trigger(webhookSystem.EVENTS.DNS_EXPORTED, {
            zones: results.length,
            timestamp: new Date().toISOString()
          });
        } catch (err) {
          logger.error('DNS watch update failed:', err.message);
        }
      }, 1000);
    }
  });
  
  logger.info('DNS watcher started');
}

async function syncMongoDBToJSON() {
  try {
    const mongoSubdomains = await Subdomain.find({});
    if (mongoSubdomains.length > 0) {
      subdomainRouter.syncFromMongoDB(mongoSubdomains);
      logger.info(`Synced ${mongoSubdomains.length} subdomains from MongoDB to JSON`);
    } else {
      logger.info('No MongoDB subdomains to sync');
    }
  } catch (err) {
    logger.warn('MongoDB sync failed, using JSON DB only:', err.message);
  }
}

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down...');
  await mongoose.connection.close();
  process.exit(0);
});

if (require.main === module) {
  startServer();
}

module.exports = app;
