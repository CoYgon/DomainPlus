// /core/auto-ssl.js - ZERO SSL
const https = require('https');
const http = require('http');
const fs = require('fs');
const logger = require('../utils/logger');

class AutoSSL {
  constructor() {
    this.sslPort = 443;
    this.certPath = process.env.SSL_CERT_PATH || './ssl/fullchain.pem';
    this.keyPath = process.env.SSL_KEY_PATH || './ssl/privkey.pem';
  }

  async startHTTPS(webServer) {
    if (fs.existsSync(this.certPath) && fs.existsSync(this.keyPath)) {
      try {
        const options = {
          key: fs.readFileSync(this.keyPath),
          cert: fs.readFileSync(this.certPath)
        };
        
        https.createServer(options, webServer).listen(this.sslPort, () => {
          logger.info(`🔒 HTTPS: https://localhost:${this.sslPort}`);
        });
      } catch (err) {
        logger.error({ event: 'ssl', action: 'load_error', error: err.message });
        logger.info('ℹ️ SSL yüklenemedi, sadece HTTP');
      }
    } else {
      logger.info('ℹ️ SSL sertifika yok, sadece HTTP');
    }
  }
}

module.exports = AutoSSL;