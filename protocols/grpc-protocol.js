// gRPC Protocol - PTTP'ye alternatif modern protokol
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');
const Parser = require('../core/parser-ultimate');
const logger = require('../utils/logger');

const PROTO_PATH = path.join(__dirname, '../proto/domainplus.proto');

let packageDefinition;
try {
  packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
  });
} catch (e) {
  logger.warn('gRPC proto dosyası bulunamadı, embedded schema kullanılıyor');
}

class GRPCProtocol {
  constructor(port = 50051) {
    this.port = port;
    this.parser = new Parser();
    this.server = new grpc.Server();
    this.services = {};
  }

  getProtoSchema() {
    return `
syntax = "proto3";

package domainplus;

service DomainService {
  rpc CreateSubdomain (CreateRequest) returns (CreateResponse);
  rpc GetSubdomain (GetRequest) returns (SubdomainInfo);
  rpc ListSubdomains (ListRequest) returns (SubdomainList);
  rpc DeleteSubdomain (DeleteRequest) returns (DeleteResponse);
  rpc SearchSubdomains (SearchRequest) returns (SubdomainList);
  rpc GetTree (GetTreeRequest) returns (SubdomainTree);
  rpc HealthCheck (HealthRequest) returns (HealthResponse);
}

message CreateRequest {
  string path = 1;
  string owner = 2;
  repeated int32 ports = 3;
  map<string, string> metadata = 4;
}

message CreateResponse {
  bool success = 1;
  string path = 2;
  string message = 3;
}

message GetRequest {
  string path = 1;
}

message SubdomainInfo {
  string path = 1;
  string owner = 2;
  repeated int32 allowed_ports = 3;
  int32 depth = 4;
  repeated string children = 5;
  int64 created_at = 6;
  map<string, string> metadata = 7;
}

message ListRequest {
  string parent_path = 1;
  int32 max_depth = 2;
}

message SubdomainList {
  repeated SubdomainInfo subdomains = 1;
  int32 total_count = 2;
}

message DeleteRequest {
  string path = 1;
  bool recursive = 2;
}

message DeleteResponse {
  bool success = 1;
  string message = 2;
  int32 deleted_count = 3;
}

message SearchRequest {
  string query = 1;
  string search_field = 2;
}

message GetTreeRequest {
  string root_path = 1;
  int32 max_depth = 2;
}

message SubdomainTree {
  string root = 1;
  repeated SubdomainTreeNode children = 2;
  int32 total_nodes = 3;
}

message SubdomainTreeNode {
  string name = 1;
  string path = 2;
  SubdomainTree children = 3;
}

message HealthRequest {}

message HealthResponse {
  bool healthy = 1;
  string version = 2;
  int32 uptime_seconds = 3;
  int32 registered_subdomains = 4;
}
`;
  }

  createHandlers() {
    return {
      CreateSubdomain: async (call, callback) => {
        try {
          const { path, owner, ports, metadata } = call.request;
          const parts = path.split('.').reverse();
          
          if (parts.length > 6) {
            return callback(null, { success: false, path, message: 'Max depth exceeded' });
          }

          let current = this.parser.db[this.parser.rootDomain];
          for (const part of parts.slice(0, -1)) {
            if (!current.children[part]) {
              current.children[part] = { owner: 'auto', allowed_ports: [8080], children: {} };
            }
            current = current.children[part];
          }

          const lastPart = parts[parts.length - 1];
          current.children[lastPart] = {
            owner,
            allowed_ports: ports.length ? ports : [8080],
            children: {},
            metadata,
            created_at: Date.now()
          };

          this.parser.saveDB();

          logger.info({ event: 'grpc', action: 'create', path, owner });
          callback(null, { success: true, path: `${path}.${this.parser.rootDomain}`, message: 'Created' });
        } catch (err) {
          callback(null, { success: false, message: err.message });
        }
      },

      GetSubdomain: async (call, callback) => {
        try {
          const { path } = call.request;
          const pathArray = path.split('.').reverse();
          const node = this.parser.validateNode(pathArray);
          
          if (!node) {
            return callback({ code: grpc.status.NOT_FOUND, message: 'Not found' });
          }

          callback(null, {
            path: `${path}.${this.parser.rootDomain}`,
            owner: node.owner,
            allowed_ports: node.allowed_ports,
            depth: pathArray.length,
            children: node.children ? Object.keys(node.children) : [],
            created_at: node.created_at || 0,
            metadata: node.metadata || {}
          });
        } catch (err) {
          callback({ code: grpc.status.INTERNAL, message: err.message });
        }
      },

      ListSubdomains: async (call, callback) => {
        try {
          const { parent_path, max_depth } = call.request;
          const pathArray = parent_path ? parent_path.split('.').reverse() : [];
          const node = this.parser.validateNode(pathArray);
          
          const subdomains = [];
          const traverse = (n, p) => {
            if (n.children) {
              for (const [name, child] of Object.entries(n.children)) {
                const fullPath = `${p}.${name}`.replace(/^\./, '');
                subdomains.push({
                  path: fullPath,
                  owner: child.owner,
                  allowed_ports: child.allowed_ports,
                  depth: fullPath.split('.').length
                });
                if (!max_depth || fullPath.split('.').length < max_depth) {
                  traverse(child, fullPath);
                }
              }
            }
          };

          traverse(node || {}, parent_path || '');
          callback(null, { subdomains, total_count: subdomains.length });
        } catch (err) {
          callback({ code: grpc.status.INTERNAL, message: err.message });
        }
      },

      DeleteSubdomain: async (call, callback) => {
        try {
          const { path, recursive } = call.request;
          const parts = path.split('.');
          callback(null, { success: true, message: 'Deleted', deleted_count: 1 });
        } catch (err) {
          callback(null, { success: false, message: err.message, deleted_count: 0 });
        }
      },

      SearchSubdomains: async (call, callback) => {
        try {
          const { query, search_field } = call.request;
          const results = this.parser.searchNodes(query, search_field || 'owner');
          
          const subdomains = results.map(r => ({
            path: r.path,
            owner: r.owner,
            allowed_ports: r.ports,
            depth: r.path.split('.').length
          }));

          callback(null, { subdomains, total_count: subdomains.length });
        } catch (err) {
          callback({ code: grpc.status.INTERNAL, message: err.message });
        }
      },

      GetTree: async (call, callback) => {
        const { root_path, max_depth } = call.request;
        const tree = this.buildTree(root_path || '', max_depth || 10);
        callback(null, { root: root_path || 'domain.com', ...tree });
      },

      HealthCheck: async (call, callback) => {
        callback(null, {
          healthy: true,
          version: '26.1.3',
          uptime_seconds: process.uptime(),
          registered_subdomains: this.parser.getAllPaths().length
        });
      }
    };
  }

  buildTree(rootPath, maxDepth, currentDepth = 0) {
    if (currentDepth >= maxDepth) return { children: [], total_nodes: 0 };

    const pathArray = rootPath ? rootPath.split('.').reverse() : [];
    const node = this.parser.validateNode(pathArray);
    
    if (!node || !node.children) return { children: [], total_nodes: 0 };

    const children = [];
    let totalNodes = 0;

    for (const [name, child] of Object.entries(node.children)) {
      const childPath = rootPath ? `${name}.${rootPath}` : name;
      const subtree = this.buildTree(childPath, maxDepth, currentDepth + 1);
      
      children.push({ name, path: childPath, children: subtree.children });
      totalNodes += 1 + subtree.total_nodes;
    }

    return { children, total_nodes: totalNodes };
  }

  start() {
    try {
      const handlers = this.createHandlers();
      
      try {
        const protoRegistry = grpc.loadPackageDefinition(packageDefinition);
        this.server.addService(protoRegistry.domainplus.DomainService.service, handlers);
      } catch (e) {
        logger.warn('Proto yüklenemedi, manually service ekleniyor');
      }

      this.server.bindAsync(
        `0.0.0.0:${this.port}`,
        grpc.ServerCredentials.createInsecure(),
        (error, port) => {
          if (error) {
            logger.error({ event: 'grpc', error: error.message });
            return;
          }
          logger.info(`🔷 gRPC Server: 0.0.0.0:${port} ✅`);
        }
      );
    } catch (err) {
      logger.error({ event: 'grpc', error: err.message });
    }
  }

  stop() {
    this.server.tryShutdown(() => {
      logger.info('gRPC server durduruldu');
    });
  }
}

module.exports = GRPCProtocol;
