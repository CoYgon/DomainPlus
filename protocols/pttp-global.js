// 🌍 GLOBAL PTTP - 0.0.0.0:2600 - GERÇEK ÇALIŞAN PROTOKOL
const net = require('net');
const crypto = require('crypto');
const GlobalRegistry = require('../core/global-registry');
const logger = require('../utils/logger');
const validator = require('../utils/validator');
const security = require('../core/security-global');

class GlobalPTTP {
  constructor() {
    this.registry = GlobalRegistry;
    this.port = 2600;
    this.connections = new Map();
    this.sessionId = crypto.randomBytes(16).toString('hex');
    this.startTime = Date.now();
    this.knownNodes = new Map();
    
    this.MESSAGE_TYPES = {
      QUERY: 1,
      RESPONSE: 2,
      REGISTER: 3,
      UNREGISTER: 4,
      DISCOVER: 5,
      HEARTBEAT: 6,
      ERROR: 7,
      BROADCAST: 8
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
    return `PTTP:260:${type}:${session}:${payload}`;
  }

  async handleQuery(payload, socket, clientId) {
    const parts = payload.split('|');
    const path = parts[0];
    const queryType = parts[1] || 'info';
    
    try {
      const node = await this.registry.getNode(path);
      const localNode = this.knownNodes.get(path);
      
      if (node || localNode) {
        const info = {
          path: path,
          exists: true,
          owner: node?.owner || localNode?.owner,
          ports: node?.allowed_ports || localNode?.ports,
          type: localNode?.type || 'registered',
          registered: !!localNode,
          responseTime: Date.now() - this.startTime,
          source: node ? 'global-registry' : 'local-cache'
        };
        
        if (queryType === 'full') {
          info.children = node?.children ? Object.keys(node.children).length : (localNode?.children || 0);
          info.registeredAt = localNode?.registeredAt;
        }
        
        return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, 
          `OK:${JSON.stringify(info)}`);
      }
      
      return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `ERR:NOT_FOUND:${path}`);
    } catch (err) {
      logger.error({ event: 'pttp_global', action: 'query_error', error: err.message });
      return this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, `QUERY_ERROR:${err.message}`);
    }
  }

  async handleRegister(payload, socket, clientId) {
    const parts = payload.split('|');
    if (parts.length < 2) {
      return this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'INVALID_PAYLOAD');
    }
    
    const [path, owner, ports] = parts;
    
    this.knownNodes.set(path, {
      owner: owner || 'anonymous',
      type: 'registered',
      ports: ports ? ports.split(',').map(p => parseInt(p)) : [2600],
      registeredAt: Date.now(),
      lastSeen: Date.now(),
      registeredBy: clientId
    });
    
    logger.info({ event: 'pttp_global', action: 'register', path, owner, client: clientId });
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `REGISTERED:${path}`);
  }

  handleDiscover(payload, socket, clientId) {
    const nodesList = Array.from(this.knownNodes.entries()).map(([path, data]) => {
      return `${path}:${data.owner}:${data.type}`;
    }).join(',');
    
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `DISCOVER:${nodesList}`);
  }

  handleHeartbeat(payload, socket, clientId) {
    const nodePath = payload;
    if (this.knownNodes.has(nodePath)) {
      const node = this.knownNodes.get(nodePath);
      node.lastSeen = Date.now();
      return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `ALIVE:${nodePath}`);
    }
    return this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, `UNKNOWN_NODE:${nodePath}`);
  }

  handleBroadcast(payload, socket, clientId) {
    logger.info({ event: 'pttp_global', action: 'broadcast', from: clientId, payload: payload.substring(0, 100) });
    
    for (const [connId, conn] of this.connections.entries()) {
      if (connId !== clientId && conn.socket && !conn.socket.destroyed) {
        conn.socket.write(this.buildMessage(this.MESSAGE_TYPES.BROADCAST, this.sessionId, 
          `${clientId}:${payload}`));
      }
    }
    
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `BROADCAST_SENT`);
  }

  async processMessage(msg, socket, clientId) {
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

    if (!validator.validatePTTPMessage(msg).valid) {
      socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'INVALID_FORMAT'));
      return;
    }

    let response;
    switch (parsed.type) {
      case this.MESSAGE_TYPES.QUERY:
        response = await this.handleQuery(parsed.payload, socket, clientId);
        break;
      case this.MESSAGE_TYPES.REGISTER:
        response = await this.handleRegister(parsed.payload, socket, clientId);
        break;
      case this.MESSAGE_TYPES.DISCOVER:
        response = this.handleDiscover(parsed.payload, socket, clientId);
        break;
      case this.MESSAGE_TYPES.HEARTBEAT:
        response = this.handleHeartbeat(parsed.payload, socket, clientId);
        break;
      case this.MESSAGE_TYPES.BROADCAST:
        response = this.handleBroadcast(parsed.payload, socket, clientId);
        break;
      default:
        response = this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'UNKNOWN_TYPE');
    }

    socket.write(response);
    logger.info({ event: 'pttp_global', action: 'processed', type: parsed.type, client: clientId });
  }

  async start() {
    const server = net.createServer(async (socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      this.connections.set(clientId, { socket, connectedAt: Date.now() });
      
      socket.on('error', (err) => {
        logger.error({ event: 'pttp_global', action: 'socket_error', client: clientId, error: err.message });
        this.connections.delete(clientId);
      });

      socket.on('data', async (data) => {
        try {
          const messages = data.toString().trim().split('\n');
          for (const msg of messages) {
            if (msg.trim()) {
              await this.processMessage(msg.trim(), socket, clientId);
            }
          }
        } catch (err) {
          logger.error({ event: 'pttp_global', action: 'process_error', error: err.message });
          socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'INTERNAL_ERROR'));
        }
      });

      socket.on('close', () => {
        this.connections.delete(clientId);
        logger.info({ event: 'pttp_global', action: 'disconnect', client: clientId });
      });

      socket.write(this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, 
        `WELCOME:GlobalPTTP:2600:${this.knownNodes.size} known nodes`));
    });

    server.on('error', (err) => {
      logger.error({ event: 'pttp_global', action: 'server_error', error: err.message });
    });

    server.listen(this.port, '0.0.0.0', () => {
      logger.info(`🌍 GLOBAL PTTP: 0.0.0.0:2600 ✅ (${this.knownNodes.size} known nodes)`);
      logger.info(`   Test: echo "PTTP:260:1:${this.sessionId}:teknoloji" | nc localhost 2600`);
    });

    setInterval(() => {
      this.cleanupConnections();
    }, 30000);
  }

  cleanupConnections() {
    const now = Date.now();
    for (const [clientId, conn] of this.connections.entries()) {
      if (now - conn.connectedAt > 300000) {
        this.connections.delete(clientId);
      }
    }
  }
}

module.exports = GlobalPTTP;