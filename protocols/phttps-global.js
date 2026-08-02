// 🌍 GLOBAL PHTTPS - 0.0.0.0:2602 TLS
const tls = require('tls');
const crypto = require('crypto');
const logger = require('../utils/logger');
const validator = require('../utils/validator');
const security = require('../core/security-global');

class GlobalPHTTPS {
  constructor() {
    this.port = 2602;
  }
  start() {
    const server = tls.createServer({ rejectUnauthorized: false }, (socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      logger.info({ event: 'phttps_global', action: 'connection', client: clientId });

      socket.on('error', (err) => {
        logger.error({ event: 'phttps_global', action: 'socket_error', client: clientId, error: err.message });
      });

      socket.on('data', (data) => {
        try {
          const msg = data.toString().trim();
          const rateLimit = security.checkRateLimit(clientId);
          
          if (!rateLimit.allowed) {
            socket.write('GLOBAL_PHTTPS:RATE_LIMITED');
            return;
          }

          if (!validator.validatePHTTPSMessage(msg).valid) {
            socket.write('GLOBAL_PHTTPS:INVALID_FORMAT');
            logger.warn({ event: 'phttps_global', action: 'invalid_message', client: clientId });
            return;
          }

          socket.write('GLOBAL_PHTTPS:SECURE');
        } catch (err) {
          logger.error({ event: 'phttps_global', action: 'process_error', error: err.message });
          socket.write('GLOBAL_PHTTPS:ERROR');
        }
      });
    });

    server.on('error', (err) => {
      logger.error({ event: 'phttps_global', action: 'server_error', error: err.message });
    });

    server.listen(this.port, '0.0.0.0', () => {
      logger.info('🔒 GLOBAL PHTTPS: 0.0.0.0:2602 TLS ✅');
    });
  }
}
module.exports = GlobalPHTTPS;