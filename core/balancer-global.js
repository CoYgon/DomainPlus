// /core/balancer-global.js - YÜK dengeleyici
const logger = require('../utils/logger');
const config = require('../utils/config');

class LoadBalancer {
  constructor() {
    this.nodes = new Map();
    this.strategies = {
      roundRobin: 'roundRobin',
      leastConnections: 'leastConnections',
      weighted: 'weighted',
      random: 'random'
    };
    this.currentStrategy = this.strategies.roundRobin;
    this.rrIndex = 0;
  }

  addNode(nodeId, host, port, weight = 1) {
    this.nodes.set(nodeId, {
      host,
      port,
      weight,
      connections: 0,
      totalRequests: 0,
      failedRequests: 0,
      addedAt: Date.now(),
      lastHealthCheck: Date.now()
    });
    logger.info({ event: 'balancer', action: 'node_added', nodeId, host, port });
  }

  removeNode(nodeId) {
    const removed = this.nodes.delete(nodeId);
    if (removed) {
      logger.info({ event: 'balancer', action: 'node_removed', nodeId });
    }
    return removed;
  }

  getNode(strategy = null) {
    const activeStrategy = strategy || this.currentStrategy;
    const activeNodes = Array.from(this.nodes.values()).filter(n => this.isHealthy(n));

    if (activeNodes.length === 0) {
      return null;
    }

    switch (activeStrategy) {
      case this.strategies.roundRobin:
        return this.roundRobin(activeNodes);
      case this.strategies.leastConnections:
        return this.leastConnections(activeNodes);
      case this.strategies.weighted:
        return this.weighted(activeNodes);
      case this.strategies.random:
        return this.random(activeNodes);
      default:
        return this.roundRobin(activeNodes);
    }
  }

  roundRobin(nodes) {
    const node = nodes[this.rrIndex % nodes.length];
    this.rrIndex++;
    return node;
  }

  leastConnections(nodes) {
    return nodes.reduce((min, node) => 
      node.connections < min.connections ? node : min
    );
  }

  weighted(nodes) {
    const totalWeight = nodes.reduce((sum, n) => sum + n.weight, 0);
    let random = Math.random() * totalWeight;
    
    for (const node of nodes) {
      random -= node.weight;
      if (random <= 0) return node;
    }
    return nodes[0];
  }

  random(nodes) {
    return nodes[Math.floor(Math.random() * nodes.length)];
  }

  isHealthy(node) {
    const failureRate = node.totalRequests > 0 
      ? node.failedRequests / node.totalRequests 
      : 0;
    return failureRate < 0.5 && (Date.now() - node.lastHealthCheck) < 60000;
  }

  recordRequest(nodeId, success = true) {
    const node = this.nodes.get(nodeId);
    if (node) {
      node.totalRequests++;
      node.connections++;
      if (!success) {
        node.failedRequests++;
      }
    }
  }

  closeConnection(nodeId) {
    const node = this.nodes.get(nodeId);
    if (node && node.connections > 0) {
      node.connections--;
    }
  }

  setStrategy(strategy) {
    if (Object.values(this.strategies).includes(strategy)) {
      this.currentStrategy = strategy;
      logger.info({ event: 'balancer', action: 'strategy_changed', strategy });
    }
  }

  getStats() {
    return {
      totalNodes: this.nodes.size,
      strategy: this.currentStrategy,
      nodes: Array.from(this.nodes.entries()).map(([id, n]) => ({
        id,
        host: n.host,
        port: n.port,
        connections: n.connections,
        totalRequests: n.totalRequests,
        failureRate: n.totalRequests > 0 ? (n.failedRequests / n.totalRequests).toFixed(2) : 0
      }))
    };
  }

  healthCheck() {
    for (const [id, node] of this.nodes.entries()) {
      node.lastHealthCheck = Date.now();
    }
  }
}

const balancer = new LoadBalancer();
setInterval(() => balancer.healthCheck(), 30000);

module.exports = balancer;
module.exports.default = balancer;
module.exports.LoadBalancer = LoadBalancer;