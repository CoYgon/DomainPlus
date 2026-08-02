const crypto = require('crypto');
const config = require('../utils/config');
const validator = require('../utils/validator');
const logger = require('../utils/logger');

class SecurityMiddleware {
  constructor() {
    this.rateLimitStore = new Map();
    this.blacklist = new Set();
  }

  generateToken(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  checkRateLimit(identifier, maxRequests = 100, windowMs = 60000) {
    const now = Date.now();
    const key = this.hashToken(identifier);
    
    if (!this.rateLimitStore.has(key)) {
      this.rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, remaining: maxRequests - 1 };
    }

    const record = this.rateLimitStore.get(key);
    
    if (now > record.resetAt) {
      record.count = 1;
      record.resetAt = now + windowMs;
      return { allowed: true, remaining: maxRequests - 1 };
    }

    if (record.count >= maxRequests) {
      logger.warn({ event: 'rate_limit', identifier: identifier, action: 'blocked' });
      return { allowed: false, remaining: 0 };
    }

    record.count++;
    return { allowed: true, remaining: maxRequests - record.count };
  }

  validateOrigin(origin) {
    const allowedOrigins = config.get('security.cors');
    if (!origin) return false;
    return allowedOrigins.includes(origin) || allowedOrigins.includes('*');
  }

  corsMiddleware(req, res, next) {
    const origin = req.headers.origin;
    const allowedOrigins = config.get('security.cors');

    if (allowedOrigins.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin && this.validateOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.writeHead(204);
      res.end();
      return;
    }

    next();
  }

  securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=()');
    next();
  }

  sanitizeInput(data) {
    if (typeof data === 'string') {
      return validator.sanitizeString(data);
    }
    if (typeof data === 'object' && data !== null) {
      const sanitized = {};
      for (const [key, value] of Object.entries(data)) {
        sanitized[key] = this.sanitizeInput(value);
      }
      return sanitized;
    }
    return data;
  }

  addToBlacklist(token) {
    const hashed = this.hashToken(token);
    this.blacklist.add(hashed);
    logger.info({ event: 'security', action: 'blacklist_add', token: hashed.substring(0, 8) });
  }

  isBlacklisted(token) {
    const hashed = this.hashToken(token);
    return this.blacklist.has(hashed);
  }

  cleanupRateLimit() {
    const now = Date.now();
    for (const [key, record] of this.rateLimitStore.entries()) {
      if (now > record.resetAt) {
        this.rateLimitStore.delete(key);
      }
    }
  }
}

const security = new SecurityMiddleware();
setInterval(() => security.cleanupRateLimit(), 60000);

module.exports = security;
module.exports.SecurityMiddleware = SecurityMiddleware;
module.exports.default = security;