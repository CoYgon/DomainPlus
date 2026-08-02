const dgram = require('dgram');
const logger = require('../utils/logger');
const security = require('../core/security-global');

class ZRRPSProtocol {
  constructor() {
    this.port = 2601;
    this.server = dgram.createSocket('udp4');
    this.setup();
  }

  setup() {
    this.server.on('message', (msg, rinfo) => {
      const clientId = `${rinfo.address}:${rinfo.port}`;
      const msgStr = msg.toString().trim();

      if (!security.checkRateLimit(clientId).allowed) {
        this.server.send('ZRRPS-PONG:RATE_LIMITED', rinfo.port, rinfo.address);
        return;
      }

      if (msgStr.startsWith('ZRRPS-PING:')) {
        this.server.send('ZRRPS-PONG:OK', rinfo.port, rinfo.address);
        logger.info({ event: 'zrrps', action: 'pong', client: clientId });
      }
    });

    this.server.on('error', (err) => {
      logger.error({ event: 'zrrps', action: 'error', error: err.message });
    });
  }

  start() {
    this.server.bind(this.port, '0.0.0.0', () => {
      logger.info(`ZRRPS: 0.0.0.0:${this.port}/udp`);
    });
  }
}

const zrrps = new ZRRPSProtocol();
zrrps.start();
module.exports = zrrps;
