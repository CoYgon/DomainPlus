const Parser = require('./parser-ultimate');
const logger = require('../utils/logger');

class SubdomainRouter {
  constructor() {
    this.parser = new Parser();
    this.rootDomains = ['domain.com', 'localhost'];
    this.init();
  }

  init() {
    this.jsonDb = this.parser.db;
  }

  refreshDB(newDb) {
    this.jsonDb = newDb;
    this.parser.db = newDb;
    this.parser.clearCache();
  }

  extractSubdomain(host) {
    if (!host) return null;

    const cleanHost = host.split(':')[0];

    if (cleanHost.includes('localhost') || cleanHost === '127.0.0.1') {
      const parts = cleanHost.split('.');
      
      if (parts.length <= 2) {
        return { rootDomain: 'localhost', subdomains: [], isRoot: true };
      }

      const domainParts = parts.slice(0, 2);
      const subdomainParts = parts.slice(2);
      const rootDomain = domainParts.join('.');
      
      if (domainParts[0] === '127' && domainParts[1] === '0') {
        return { 
          rootDomain: '127.0.0.1', 
          subdomains: subdomainParts, 
          fullPath: subdomainParts.join('.'),
          isRoot: subdomainParts.length === 0 
        };
      }
      
      if (domainParts[0] === 'localhost') {
        return { 
          rootDomain: 'localhost', 
          subdomains: subdomainParts, 
          fullPath: subdomainParts.join('.'),
          isRoot: subdomainParts.length === 0 
        };
      }
    }

    for (const rootDomain of this.rootDomains) {
      if (cleanHost.endsWith(rootDomain) || cleanHost === rootDomain) {
        if (cleanHost === rootDomain) {
          return { rootDomain, subdomains: [], isRoot: true };
        }

        const subdomainPart = cleanHost.replace(`.${rootDomain}`, '');
        const subdomains = subdomainPart.split('.').filter(s => s.length > 0);

        return { 
          rootDomain, 
          subdomains, 
          fullPath: subdomainPart,
          isRoot: false 
        };
      }
    }

    return null;
  }

  resolveNode(host) {
    const extracted = this.extractSubdomain(host);
    if (!extracted) return null;

    if (extracted.isRoot) {
      return {
        node: this.jsonDb['domain.com'],
        pathArray: [],
        depth: 0,
        rootDomain: extracted.rootDomain,
        isRoot: true
      };
    }

    const pathArray = extracted.subdomains;
    const node = this.parser.validateNode(pathArray);

    if (!node) return null;

    return {
      node,
      pathArray,
      depth: pathArray.length,
      rootDomain: extracted.rootDomain,
      fullPath: extracted.fullPath,
      isRoot: false
    };
  }

  getBreadcrumbs(host) {
    const extracted = this.extractSubdomain(host);
    if (!extracted) return [];

    const breadcrumbs = [{ name: extracted.rootDomain, path: '', isRoot: true }];

    if (extracted.isRoot) return breadcrumbs;

    let currentPath = '';
    for (let i = extracted.subdomains.length - 1; i >= 0; i--) {
      currentPath = extracted.subdomains[i] + (currentPath ? '.' + currentPath : '');
      breadcrumbs.push({
        name: extracted.subdomains[i],
        path: currentPath,
        isRoot: false,
        depth: extracted.subdomains.length - i
      });
    }

    return breadcrumbs.reverse();
  }

  getChildLinks(host) {
    const resolved = this.resolveNode(host);
    if (!resolved) return [];

    const children = resolved.node.children || {};
    const childLinks = [];

    for (const [name, child] of Object.entries(children)) {
      childLinks.push({
        name,
        path: `${name}.${resolved.fullPath || resolved.rootDomain}`,
        fullDomain: `${name}.${resolved.fullPath || resolved.rootDomain}.${resolved.rootDomain}`,
        owner: child.owner,
        ports: child.allowed_ports,
        childCount: child.children ? Object.keys(child.children).length : 0,
        hasChildren: child.children && Object.keys(child.children).length > 0
      });
    }

    return childLinks;
  }

  middleware() {
    return (req, res, next) => {
      const host = req.headers.host;
      const resolved = this.resolveNode(host);

      if (!resolved) {
        return next();
      }

      req.subdomain = {
        host,
        rootDomain: resolved.rootDomain,
        pathArray: resolved.pathArray,
        depth: resolved.depth,
        fullPath: resolved.fullPath || resolved.rootDomain,
        node: resolved.node,
        isRoot: resolved.isRoot,
        breadcrumbs: this.getBreadcrumbs(host),
        children: this.getChildLinks(host)
      };

      logger.debug({
        event: 'subdomain_route',
        path: resolved.pathArray.join('.'),
        depth: resolved.depth
      });

      next();
    };
  }

  syncFromMongoDB(mongoData) {
    logger.info('Syncing MongoDB data to JSON DB');
    if (mongoData && mongoData.length > 0) {
      const jsonDb = { 'domain.com': { owner: 'root', allowed_ports: [8080], children: {} } };

      const buildTree = (items, parentPath = '') => {
        for (const item of items) {
          const pathArray = item.path.split('.');
          let current = jsonDb['domain.com'].children;

          for (let i = 0; i < pathArray.length; i++) {
            const part = pathArray[i];
            if (!current[part]) {
              current[part] = {
                owner: item.owner,
                allowed_ports: item.allowed_ports || [8080],
                children: {}
              };
            }
            if (i < pathArray.length - 1) {
              current = current[part].children;
            }
          }
        }
      };

      buildTree(mongoData);
      this.jsonDb = jsonDb;
      this.parser.db = jsonDb;
      logger.info('MongoDB sync completed');
    }
  }
}

const subdomainRouter = new SubdomainRouter();
module.exports = subdomainRouter;
module.exports.default = subdomainRouter;
