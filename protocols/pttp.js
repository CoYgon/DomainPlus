const net = require('net');
const crypto = require('crypto');
const Parser = require('../core/parser-ultimate');
const logger = require('../utils/logger');
const security = require('../core/security-global');

class PTTPProtocol {
  constructor() {
    this.parser = new Parser();
    this.port = 2600;
    this.connections = new Map();
    this.nodes = new Map();
    this.sessionId = crypto.randomBytes(16).toString('hex');
    this.startTime = Date.now();
    
    this.MESSAGE_TYPES = {
      QUERY: 1,
      RESPONSE: 2,
      REGISTER: 3,
      UNREGISTER: 4,
      SYNC: 5,
      HEARTBEAT: 6,
      ERROR: 7
    };
  }

  registerNode(path, metadata) {
    this.nodes.set(path, { ...metadata, registeredAt: Date.now(), lastSeen: Date.now() });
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
    } catch { return null; }
  }

  buildMessage(type, session, payload) {
    return `PTTP:260:${type}:${session}:${payload}`;
  }

  handleQuery(payload) {
    const [path, queryType = 'info'] = payload.split('|');
    const pathArray = this.parser.resolvePath(`${path}.domain.com`);
    const node = pathArray ? this.parser.validateNode(pathArray) : null;
    
    if (node) {
      const info = {
        path,
        exists: true,
        owner: node.owner,
        ports: node.allowed_ports,
        depth: pathArray.length
      };
      return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `OK:${JSON.stringify(info)}`);
    }
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `ERR:NOT_FOUND:${path}`);
  }

  handleRegister(payload) {
    const [path, owner, ports] = payload.split('|');
    this.registerNode(path, {
      owner: owner || 'anonymous',
      type: 'registered',
      ports: ports ? ports.split(',').map(p => parseInt(p)) : [2600]
    });
    logger.info({ event: 'pttp', action: 'register', path });
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `REGISTERED:${path}`);
  }

  handleSync() {
    const nodesList = Array.from(this.nodes.entries()).map(([path, data]) => 
      `${path}:${data.owner}:${data.type}`
    ).join(',');
    return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `SYNC:${nodesList}`);
  }

  handleHeartbeat(payload) {
    if (this.nodes.has(payload)) {
      this.nodes.get(payload).lastSeen = Date.now();
      return this.buildMessage(this.MESSAGE_TYPES.RESPONSE, this.sessionId, `ALIVE:${payload}`);
    }
    return this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, `UNKNOWN_NODE:${payload}`);
  }

  processMessage(msg, socket, clientId) {
    const parsed = this.parseMessage(msg);
    if (!parsed) return;

    if (!security.checkRateLimit(clientId).allowed) {
      socket.write(this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'RATE_LIMITED'));
      return;
    }

    let response;
    switch (parsed.type) {
      case this.MESSAGE_TYPES.QUERY: response = this.handleQuery(parsed.payload); break;
      case this.MESSAGE_TYPES.REGISTER: response = this.handleRegister(parsed.payload); break;
      case this.MESSAGE_TYPES.SYNC: response = this.handleSync(); break;
      case this.MESSAGE_TYPES.HEARTBEAT: response = this.handleHeartbeat(parsed.payload); break;
      default: response = this.buildMessage(this.MESSAGE_TYPES.ERROR, this.sessionId, 'UNKNOWN_TYPE');
    }

    socket.write(response);
  }

  start() {
    const server = net.createServer((socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      this.connections.set(clientId, { connectedAt: Date.now() });

      socket.on('data', (data) => {
        data.toString().trim().split('\n').forEach(msg => {
          if (msg.trim()) this.processMessage(msg.trim(), socket, clientId);
        });
      });

      socket.on('close', () => this.connections.delete(clientId));
      socket.on('error', () => this.connections.delete(clientId));
    });

    server.listen(this.port, '0.0.0.0', () => {
      logger.info(`PTTP: 0.0.0.0:${this.port}`);
    });
  }
}

const pttp = new PTTPProtocol();
pttp.start();
module.exports = pttp;
