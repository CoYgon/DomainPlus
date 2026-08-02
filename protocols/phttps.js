// /protocols/phttps.js - NODE.JS V24+ TAM UYUMLU - GELİŞMİŞ
const tls = require('tls');
const crypto = require('crypto');
const Parser = require('../core/parser.js');
const logger = require('../utils/logger');
const validator = require('../utils/validator');
const security = require('../core/security-global');

class LocalPHTTPS {
  constructor(dbPath) {
    this.parser = new Parser(dbPath);
    this.port = 2602;
    this.connections = new Map();
    this.sessionId = crypto.randomBytes(16).toString('hex');
    this.nodes = new Map();
    
    this.MESSAGE_TYPES = {
      QUERY: 1,
      RESPONSE: 2,
      REGISTER: 3,
      SECURE_HANDSHAKE: 4,
      ENCRYPTED_MSG: 5,
      ERROR: 6
    };
  }

  parseMessage(raw) {
    try {
      const parts = raw.split(':');
      if (parts.length < 4) return null;
      
      return {
        version: parseInt(parts[1]),
        type: parseInt(parts[2]),
        session: parts[3],
        payload: parts.slice(4).join(':')
      };
    } catch {
      return null;
    }
  }

  buildMessage(type, session, payload) {
    return `PHTTPS:260:${type}:${session}:${payload}`;
  }

  handleQuery(payload, socket, clientId) {
    const parts = payload.split('|');
    const path = parts[0];
    
    const node = this.parser.validateNode(this.parser.resolvePath(`${path}.domain.com`));
    
    if (node) {
      const info = {
        path: path,
        exists: true,
        owner: node.owner,
        ports: node.allowed_ports,
        type: 'subdomain',
        encrypted: true,
        responseTime: Date.now()
      };
      return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, 
        `OK:${JSON.stringify(info)}`);
    }
    
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `ERR:NOT_FOUND:${path}`);
  }

  handleSecureHandshake(payload, socket, clientId) {
    const [clientKey, timestamp] = payload.split('|');
    const handshakeToken = crypto.createHash('sha256')
      .update(`${clientKey}:${timestamp}:${this.sessionId}`)
      .digest('hex');
    
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, 
      `HANDSHAKE_OK:${handshakeToken}`);
  }

  processMessage(msg, socket, clientId) {
    const parsed = this.parseMessage(msg);
    if (!parsed) {
      socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'PARSE_ERROR'));
      return;
    }

    const rateLimit = security.checkRateLimit(clientId);
    if (!rateLimit.allowed) {
      socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'RATE_LIMITED'));
      return;
    }

    if (!validator.validatePHTTPSMessage(msg).valid) {
      socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'INVALID_FORMAT'));
      return;
    }

    let response;
    switch (parsed.type) {
      case this.MESSAGE_TYPES.QUERY:
        response = this.handleQuery(parsed.payload, socket, clientId);
        break;
      case this.MESSAGE_TYPES.SECURE_HANDSHAKE:
        response = this.handleSecureHandshake(parsed.payload, socket, clientId);
        break;
      default:
        response = this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'UNKNOWN_TYPE');
    }

    socket.write(response);
    logger.info({ event: 'phttps', action: 'processed', type: parsed.type, client: clientId });
  }

  start() {
    const server = tls.createServer({ rejectUnauthorized: false }, (socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      this.connections.set(clientId, { socket, connectedAt: Date.now() });
      
      logger.info({ event: 'phttps', action: 'connection', client: clientId });

      socket.on('error', (err) => {
        logger.error({ event: 'phttps', action: 'socket_error', client: clientId, error: err.message });
        this.connections.delete(clientId);
      });

      socket.on('data', (data) => {
        try {
          const messages = data.toString().trim().split('\n');
          messages.forEach(msg => {
            if (msg.trim()) {
              this.processMessage(msg.trim(), socket, clientId);
            }
          });
        } catch (err) {
          logger.error({ event: 'phttps', action: 'process_error', error: err.message });
          socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'INTERNAL_ERROR'));
        }
      });

      socket.on('close', () => {
        this.connections.delete(clientId);
      });

      socket.write(this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, 
        `WELCOME:LocalPHTTPS:2602:secure`));
    });

    server.on('error', (err) => {
      logger.error({ event: 'phttps', action: 'server_error', error: err.message });
    });

    server.listen(this.port, '127.0.0.1', () => {
      logger.info(`🔒 PHTTPS ✅ 127.0.0.1:2602 ✅ (TLS encrypted)`);
      logger.info(`   Test: echo "PHTTPS:260:1:${this.sessionId}:teknoloji" | nc 127.0.0.1 2602`);
    });
  }
}

module.exports = LocalPHTTPS;