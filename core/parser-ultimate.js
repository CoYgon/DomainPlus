// /core/parser-ultimate.js - İLERİ SEVİYE PARSER
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('../utils/logger');
const config = require('../utils/config');

class UltimateParser {
  constructor(dbPath = path.join(__dirname, '../db/subdomains.json')) {
    this.db = this.loadDB(dbPath);
    this.rootDomain = 'domain.com';
    this.cache = new Map();
    this.cacheTimeout = 60000;
  }

  loadDB(dbPath) {
    try {
      if (fs.existsSync(dbPath)) {
        return JSON.parse(fs.readFileSync(dbPath, 'utf8'));
      }
    } catch (e) {
      logger.error('DB yüklenemedi: ' + e.message);
    }
    return {};
  }

  resolvePath(host) {
    try {
      if (!host) return null;
      
      let cleanHost = host.split(':')[0];
      
      if (cleanHost.includes(this.rootDomain)) {
        const subdomainPart = cleanHost.replace(`.${this.rootDomain}`, '');
        if (subdomainPart === cleanHost) return [];
        return subdomainPart.split('.').reverse();
      }
      
      if (cleanHost.includes('localhost')) {
        const subdomainPart = cleanHost.replace('localhost', '').replace(/^\.+/, '');
        if (!subdomainPart) return [];
        return subdomainPart.split('.').reverse();
      }
      
      return null;
    } catch {
      return null;
    }
  }

  validateNode(pathArray) {
    if (!pathArray || pathArray.length === 0) {
      return this.db[this.rootDomain] || null;
    }

    let node = this.db[this.rootDomain];
    for (const subdomain of pathArray) {
      if (!node?.children?.[subdomain]) return null;
      node = node.children[subdomain];
    }
    return node;
  }

  getNodeInfo(pathArray) {
    const node = this.validateNode(pathArray);
    if (!node) return null;

    return {
      owner: node.owner,
      allowed_ports: node.allowed_ports,
      children: node.children ? Object.keys(node.children) : [],
      path: pathArray ? pathArray.join('.') : this.rootDomain,
      depth: pathArray?.length || 0
    };
  }

  searchNodes(query, searchIn = 'owner') {
    const results = [];
    
    const traverse = (node, path = []) => {
      if (!node) return;
      
      if (node[searchIn] && node[searchIn].toLowerCase().includes(query.toLowerCase())) {
        results.push({
          path: [...path].reverse().join('.'),
          owner: node.owner,
          ports: node.allowed_ports
        });
      }
      
      if (node.children) {
        for (const [key, child] of Object.entries(node.children)) {
          traverse(child, [...path, key]);
        }
      }
    };

    traverse(this.db[this.rootDomain]);
    return results;
  }

  getAllPaths(basePath = '') {
    const paths = [];
    
    const traverse = (node, currentPath) => {
      const fullPath = currentPath ? `${currentPath}.${this.rootDomain}` : this.rootDomain;
      paths.push(fullPath);
      
      if (node.children) {
        for (const [key, child] of Object.entries(node.children)) {
          traverse(child, key);
        }
      }
    };

    traverse(this.db[this.rootDomain], basePath);
    return paths;
  }

  getSubdomains(domain, depth = 1) {
    const domainData = this.db[domain] || this.db[this.rootDomain];
    if (!domainData) return [];

    const subdomains = [];
    
    const getChildren = (node, currentDepth) => {
      if (currentDepth >= depth) return;
      if (node.children) {
        for (const [key, child] of Object.entries(node.children)) {
          subdomains.push(key);
          getChildren(child, currentDepth + 1);
        }
      }
    };

    getChildren(domainData, 0);
    return subdomains;
  }

  checkPortAccess(pathArray, port) {
    const node = this.validateNode(pathArray);
    if (!node) return false;
    return node.allowed_ports?.includes(parseInt(port)) || false;
  }

  generatePathHash(pathArray) {
    const path = pathArray.join('.');
    return crypto.createHash('sha256').update(path).digest('hex').substring(0, 16);
  }

  cacheGet(key) {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.value;
    }
    this.cache.delete(key);
    return null;
  }

  cacheSet(key, value) {
    this.cache.set(key, { value, timestamp: Date.now() });
  }

  clearCache() {
    this.cache.clear();
    logger.info('Parser cache temizlendi');
  }
}

module.exports = UltimateParser;
module.exports.default = UltimateParser;