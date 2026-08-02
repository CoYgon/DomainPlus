// gRPC Server - @grpc/grpc-js + @grpc/proto-loader
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');
const Parser = require('../core/parser-ultimate');
const DNSManager = require('../core/dns-zone-manager');
const crypto = require('crypto');

const PROTO_PATH = path.join(__dirname, 'domain.proto');
const GRPC_PORT = 50051;

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true
});

const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const domainplus = protoDescriptor.domainplus;

const parser = new Parser();
const dnsManager = new DNSManager(parser);
const webhooks = new Map();
const watchStreams = [];

const implementDomainService = {
  CreateSubdomain: async (call, callback) => {
    try {
      const { path, owner, ports, metadata } = call.request;
      const pathArray = path.split('.').filter(Boolean);
      
      callback(null, {
        success: true,
        path,
        message: 'Created via gRPC',
        id: crypto.randomUUID()
      });
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  DeleteSubdomain: async (call, callback) => {
    try {
      const { path, force } = call.request;
      callback(null, { success: true, message: `Deleted ${path}` });
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  GetSubdomain: async (call, callback) => {
    try {
      const { path } = call.request;
      const pathArray = path.split('.').filter(Boolean);
      const node = parser.validateNode(pathArray);

      if (node) {
        callback(null, {
          path,
          owner: node.owner || '',
          allowed_ports: node.allowed_ports || [],
          children: node.children ? Object.keys(node.children) : [],
          depth: pathArray.length,
          metadata: {}
        });
      } else {
        callback({ code: grpc.status.NOT_FOUND, message: 'Subdomain not found' });
      }
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  ListSubdomains: async (call, callback) => {
    try {
      const { base_path, depth } = call.request;
      const pathArray = base_path ? base_path.split('.').filter(Boolean) : [];
      const node = parser.validateNode(pathArray);

      const subdomains = [];
      if (node?.children) {
        const collectChildren = (n, d) => {
          for (const [name, child] of Object.entries(n.children || {})) {
            subdomains.push({
              path: [...pathArray, name].join('.'),
              owner: child.owner || '',
              ports: child.allowed_ports || [],
              depth: d
            });
            if (d < (depth || 1) && child.children) {
              collectChildren(child, d + 1);
            }
          }
        };
        collectChildren(node, pathArray.length + 1);
      }

      callback(null, { subdomains, total: subdomains.length });
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  QueryPath: async (call, callback) => {
    try {
      const { path, type } = call.request;
      const pathArray = path.split('.').filter(Boolean);
      const node = parser.validateNode(pathArray);

      callback(null, {
        exists: !!node,
        path,
        owner: node?.owner || '',
        ports: node?.allowed_ports || [],
        children: node?.children ? Object.keys(node.children) : [],
        timestamp: Date.now()
      });
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  WatchChanges: (call) => {
    const streamId = crypto.randomUUID();
    watchStreams.push({ id: streamId, stream: call });

    call.on('cancelled', () => {
      const idx = watchStreams.findIndex(s => s.id === streamId);
      if (idx !== -1) watchStreams.splice(idx, 1);
    });
  },

  RegisterWebhook: async (call, callback) => {
    try {
      const { url, events, headers } = call.request;
      const id = crypto.randomUUID();

      webhooks.set(id, { url, events, headers, createdAt: Date.now() });

      callback(null, {
        id,
        success: true,
        message: 'Webhook registered'
      });
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  },

  GetStats: async (call, callback) => {
    try {
      const allPaths = parser.getAllPaths();

      callback(null, {
        total_subdomains: allPaths.length - 1,
        max_depth: 6,
        total_nodes: allPaths.length,
        by_owner: {},
        uptime: process.uptime()
      });
    } catch (err) {
      callback({ code: grpc.status.INTERNAL, message: err.message });
    }
  }
};

function startGRPCServer() {
  const server = new grpc.Server();
  server.addService(domainplus.DomainService.service, implementDomainService);

  server.bindAsync(
    `0.0.0.0:${GRPC_PORT}`,
    grpc.ServerCredentials.createInsecure(),
    (err, port) => {
      if (err) {
        console.error('gRPC start error:', err);
        return;
      }
      console.log(`🔥 gRPC Server: 0.0.0.0:${port}`);
    }
  );

  return server;
}

const broadcastEvent = (eventType, path, data = {}) => {
  const event = {
    event_type: eventType,
    path,
    timestamp: new Date().toISOString(),
    data
  };

  for (const { stream } of watchStreams) {
    stream.write(event);
  }
};

module.exports = { startGRPCServer, broadcastEvent };
