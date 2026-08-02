// /core/global-registry.js - OFFLINE/FALLBACK MOD
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const config = require('../utils/config');

class GlobalRegistry {
  constructor() {
    this.redis = null;
    this.mongo = null;
    this.hasRedis = false;
    this.fallbackDB = this.loadFallbackDB();
  }

  loadFallbackDB() {
    const dbPath = path.join(__dirname, '../db/global-nodes.json');
    try {
      if (fs.existsSync(dbPath)) {
        return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      }
    } catch (e) {
      logger.error('Fallback DB yüklenemedi: ' + e.message);
    }
    return {};
  }

  saveFallbackDB() {
    const dbPath = path.join(__dirname, '../db/global-nodes.json');
    try {
      fs.writeFileSync(dbPath, JSON.stringify(this.fallbackDB, null, 2));
    } catch (e) {
      logger.error('Fallback DB kaydedilemedi: ' + e.message);
    }
  }

  async initRedis() {
    try {
      const Redis = require('redis');
      const redisUrl = config.get('database.redis.url');
      this.redis = Redis.createClient({ url: redisUrl });
      
      this.redis.on('error', (err) => {
        if (!this.hasRedis) return;
        this.hasRedis = false;
        logger.warn('Redis bağlantısı kesildi, JSON fallback kullanılıyor');
      });

      await this.redis.connect();
      this.hasRedis = true;
      logger.info('✅ Redis bağlandı');
    } catch (e) {
      logger.info('⚠️ Redis yok, JSON fallback modunda çalışılıyor');
      this.hasRedis = false;
    }
  }

  async registerNode(path, owner, ports = []) {
    const nodeData = { path, owner, ports, timestamp: Date.now() };
    
    if (this.hasRedis && this.redis) {
      try {
        await this.redis.set(`node:${path}`, JSON.stringify(nodeData), { EX: 3600 });
      } catch (e) {
        this.fallbackDB[path] = nodeData;
        this.saveFallbackDB();
      }
    } else {
      this.fallbackDB[path] = nodeData;
      this.saveFallbackDB();
    }
    
    return nodeData;
  }

  async getNode(path) {
    if (this.hasRedis && this.redis) {
      try {
        const data = await this.redis.get(`node:${path}`);
        return data ? JSON.parse(data) : null;
      } catch (e) {
        return this.fallbackDB[path] || null;
      }
    }
    return this.fallbackDB[path] || null;
  }
}

const dbPath = path.join(__dirname, '../db/global-nodes.json');
if (!fs.existsSync(dbPath)) {
  fs.writeFileSync(dbPath, '{}');
}

const registry = new GlobalRegistry();
registry.initRedis().catch(() => {});

module.exports = registry;
module.exports.default = registry;