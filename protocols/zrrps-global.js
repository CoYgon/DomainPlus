// 🌍 GLOBAL ZRRPS - 0.0.0.0:2601/udp
const dgram = require('dgram');
const logger = require('../utils/logger');
const validator = require('../utils/validator');
const security = require('../core/security-global');

class GlobalZRRPS {
  constructor() {
    this.port = 2601;
  }
  start() {
    const server = dgram.createSocket('udp4');

    server.on('error', (err) => {
      logger.error({ event: 'zrrps_global', action: 'server_error', error: err.message });
    });

    server.on('message', (msg, rinfo) => {
      try {
        const clientId = `${rinfo.address}:${rinfo.port}`;
        const msgStr = msg.toString().trim();
        
        const rateLimit = security.checkRateLimit(clientId);
        if (!rateLimit.allowed) {
          server.send('ZRRPS-PONG:RATE_LIMITED', rinfo.port, rinfo.address);
          return;
        }

        if (!validator.validateZRRPSMessage(msgStr).valid) {
          logger.warn({ event: 'zrrps_global', action: 'invalid_message', client: clientId });
          return;
        }

        if (msgStr.startsWith('ZRRPS-PING:')) {
          server.send('ZRRPS-GLOBAL-PONG', rinfo.port, rinfo.address);
          logger.info({ event: 'zrrps_global', action: 'pong', client: clientId });
        }
      } catch (err) {
        logger.error({ event: 'zrrps_global', action: 'process_error', error: err.message });
      }
    });

    server.bind(this.port, '0.0.0.0', () => {
      logger.info('🌍 GLOBAL ZRRPS: 0.0.0.0:2601/udp ✅');
    });
  }
}
module.exports = GlobalZRRPS;