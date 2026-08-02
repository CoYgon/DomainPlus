const fs = require('fs');
const path = require('path');

class Config {
  constructor() {
    this.env = process.env.NODE_ENV || 'development';
    this.config = this.loadConfig();
  }

  loadConfig() {
    const defaults = {
      server: {
        host: process.env.HOST || '0.0.0.0',
        port: parseInt(process.env.PORT || '8080', 10),
        localHost: '127.0.0.1',
        localPort: parseInt(process.env.LOCAL_PORT || '8080', 10)
      },
      protocols: {
        pttp: { port: 2600 },
        zrrps: { port: 2601 },
        phttps: { port: 2602 }
      },
      security: {
        cors: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000', 'http://localhost:8080'],
        rateLimit: {
          windowMs: parseInt(process.env.RATE_WINDOW || '60000', 10),
          maxRequests: parseInt(process.env.RATE_MAX || '100', 10)
        },
        jwtSecret: process.env.JWT_SECRET || 'changeme-insecure-default',
        bcryptRounds: 10
      },
      database: {
        redis: {
          url: process.env.REDIS_URL || 'redis://localhost:6379'
        },
        mongodb: {
          uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/domainplus'
        }
      },
      logging: {
        level: process.env.LOG_LEVEL || 'info',
        file: process.env.LOG_FILE || path.join(__dirname, '../logs/app.log')
      },
      ssl: {
        enabled: process.env.SSL_ENABLED === 'true',
        autoSSL: process.env.AUTO_SSL === 'true'
      }
    };

    return defaults;
  }

  get(key) {
    const keys = key.split('.');
    let value = this.config;
    for (const k of keys) {
      value = value?.[k];
    }
    return value;
  }

  isProduction() {
    return this.env === 'production';
  }

  isDevelopment() {
    return this.env === 'development';
  }
}

const config = new Config();
module.exports = config;
module.exports.Config = Config;