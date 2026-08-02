// /protocols/p2p-sync.js - EŞLER ARASI SENKRONİZASYON
const net = require('net');
const crypto = require('crypto');
const dgram = require('dgram');
const logger = require('../utils/logger');

class P2PSync {
  constructor() {
    this.nodeId = crypto.randomBytes(16).toString('hex');
    this.peers = new Map();
    this.tcpPort = 2700;
    this.udpPort = 2701;
    this.knownPeers = [];
    
    this.MESSAGE_TYPES = {
      HELLO: 1,
      PEER_LIST: 2,
      SYNC_REQUEST: 3,
      SYNC_RESPONSE: 4,
      HEARTBEAT: 5,
      GOODBYE: 6
    };
  }

  parseMessage(raw) {
    try {
      const parts = raw.split(':');
      if (parts.length < 3) return null;
      
      return {
        version: parts[0],
        type: parseInt(parts[1]),
        nodeId: parts[2],
        payload: parts.slice(3).join(':')
      };
    } catch {
      return null;
    }
  }

  buildMessage(type, payload = '') {
    return `P2P:1:${this.nodeId}:${type}:${payload}`;
  }

  startTCP() {
    const server = net.createServer((socket) => {
      const clientId = `${socket.remoteAddress}:${socket.remotePort}`;
      
      socket.on('data', (data) => {
        const msg = this.parseMessage(data.toString().trim());
        if (!msg) return;
        
        if (msg.type === this.MESSAGE_TYPES.HELLO) {
          this.addPeer(msg.nodeId, clientId);
          socket.write(this.buildMessage(this.MESSAGE_TYPES.PEER_LIST, 
            this.knownPeers.join(',')));
        }
      });

      socket.on('close', () => {
        this.removePeer(clientId);
      });
    });

    server.listen(this.tcpPort, '0.0.0.0', () => {
      logger.info(`P2P TCP: 0.0.0.0:${this.tcpPort} ✅`);
    });
  }

  startUDP() {
    const server = dgram.createSocket('udp4');

    server.on('message', (msg, rinfo) => {
      const parsed = this.parseMessage(msg.toString());
      if (!parsed) return;

      if (parsed.type === this.MESSAGE_TYPES.HEARTBEAT) {
        this.updatePeerHealth(rinfo.address);
      }
    });

    server.bind(this.udpPort, '0.0.0.0', () => {
      logger.info(`P2P UDP: 0.0.0.0:${this.udpPort} ✅`);
    });

    this.broadcastHello();
  }

  addPeer(nodeId, address) {
    this.peers.set(nodeId, {
      address,
      connectedAt: Date.now(),
      lastSeen: Date.now()
    });
    this.knownPeers.push(nodeId);
    logger.info({ event: 'p2p', action: 'peer_added', nodeId });
  }

  removePeer(nodeId) {
    this.peers.delete(nodeId);
    this.knownPeers = this.knownPeers.filter(p => p !== nodeId);
    logger.info({ event: 'p2p', action: 'peer_removed', nodeId });
  }

  updatePeerHealth(address) {
    for (const [nodeId, peer] of this.peers.entries()) {
      if (peer.address.includes(address)) {
        peer.lastSeen = Date.now();
      }
    }
  }

  broadcastHello() {
    const msg = Buffer.from(this.buildMessage(this.MESSAGE_TYPES.HELLO));
    this.knownPeers.forEach(peer => {
      // Broadcast to known peers
    });
  }

  start() {
    this.startTCP();
    this.startUDP();
    logger.info(`P2P Sync başlatıldı (Node: ${this.nodeId.substring(0, 8)}...)`);
  }
}

module.exports = P2PSync;