#!/usr/bin/env node
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const net = require('net');

const CONFIG = {
  API_HOST: process.env.DOMAINPLUS_HOST || 'localhost',
  API_PORT: process.env.DOMAINPLUS_PORT || 8080,
  PTTP_PORT: 2600,
  ROOT_DOMAIN: process.env.ROOT_DOMAIN || 'domain.com',
  MAX_DEPTH: 6
};

const log = (type, msg) => {
  const icons = { info: 'ℹ️', ok: '✅', warn: '⚠️', err: '❌' };
  console.log(`${icons[type] || ''} ${msg}`);
};

const apiRequest = (method, endpoint, body = null) => {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: CONFIG.API_HOST,
      port: CONFIG.API_PORT,
      path: endpoint,
      method: method,
      headers: { 'Content-Type': 'application/json' }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve({ raw: data }); }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
};

const pttpRequest = (pathQuery) => {
  return new Promise((resolve, reject) => {
    const client = net.createConnection(CONFIG.PTTP_PORT, CONFIG.API_HOST);
    const sessionId = crypto.randomBytes(16).toString('hex');
    
    client.on('connect', () => {
      const msg = `PTTP:260:1:${sessionId}:${pathQuery}`;
      client.write(msg + '\n');
    });

    client.on('data', (data) => {
      client.end();
      resolve(data.toString());
    });

    client.on('error', reject);
    setTimeout(() => { client.end(); reject(new Error('Timeout')); }, 5000);
  });
};

const parsePath = (input) => {
  let cleanPath = input.replace(/\.domain\.com$/i, '').replace(/^\.+/, '');
  return cleanPath.split('.').filter(Boolean);
};

const commands = {
  async create(args) {
    const [pathArg] = args;
    const parts = parsePath(pathArg);
    
    if (parts.length > CONFIG.MAX_DEPTH) {
      log('err', `Max depth exceeded (${CONFIG.MAX_DEPTH})`);
      return;
    }

    const result = await apiRequest('POST', '/api/domains/create', {
      path: parts.join('.'),
      owner: args.owner || 'system',
      ports: (args.ports || '8080').split(',').map(p => parseInt(p.trim()))
    });

    if (result.success) {
      log('ok', `${pathArg}.${CONFIG.ROOT_DOMAIN} oluşturuldu`);
    } else {
      log('err', result.error || 'Hata oluştu');
    }
  },

  async delete(args) {
    const [pathArg] = args;
    if (!args.force) {
      log('warn', 'Silme için --force kullanın');
      return;
    }

    const result = await apiRequest('DELETE', `/api/domains/delete/${parsePath(pathArg).join('.')}`);
    if (result.success) {
      log('ok', `${pathArg} silindi`);
    } else {
      log('err', result.error);
    }
  },

  async list(args) {
    const [pathArg] = args;
    const query = pathArg ? `?path=${parsePath(pathArg).join('.')}` : '';
    const result = await apiRequest('GET', `/api/domains/list${query}`);

    if (args.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      const domains = result.data || [];
      if (domains.length === 0) {
        log('warn', 'Domain bulunamadı');
        return;
      }
      domains.forEach(d => {
        const indent = '  '.repeat(d.depth - 1);
        console.log(`${indent}├── ${d.path} (${d.owner})`);
      });
      log('info', `${domains.length} subdomain listelendi`);
    }
  },

  async info(args) {
    const [pathArg] = args;
    const result = await apiRequest('GET', `/api/domains/info/${parsePath(pathArg).join('.')}`);
    console.log(JSON.stringify(result, null, 2));
  },

  async stats() {
    try {
      const domains = await apiRequest('GET', '/api/domains/stats');
      const pttp = await pttpRequest('domain.com|full').catch(() => 'ERROR');

      console.log('\n📊 Domain+ Statistics\n');
      console.log(`  Total Subdomains: ${domains.data?.total || 0}`);
      console.log(`  Max Depth: ${domains.data?.maxDepth || 0}`);
      console.log(`  PTTP Status: ${pttp.includes('OK') ? '✅ Active' : '❌ Inactive'}`);
      console.log(`  Root Domain: ${CONFIG.ROOT_DOMAIN}\n`);
    } catch (err) {
      log('err', `Hata: ${err.message}`);
    }
  },

  async export(args) {
    const [pathArg] = args;
    const format = args.format || 'bind';
    const result = await apiRequest('GET', `/api/dns/export?path=${pathArg || ''}&format=${format}`);
    
    if (args.output) {
      fs.writeFileSync(args.output, result.data || result);
      log('ok', `${args.output} kaydedildi`);
    } else {
      console.log(result.data || result);
    }
  },

  async webhook(args) {
    const [subcmd, ...subArgs] = args._ || [];
    
    switch (subcmd) {
      case 'add':
        const result = await apiRequest('POST', '/api/webhooks', { url: subArgs[0], events: ['*'] });
        log('ok', `Webhook eklendi: ${result.data?._id}`);
        break;
      case 'list':
        const list = await apiRequest('GET', '/api/webhooks');
        console.log(JSON.stringify(list, null, 2));
        break;
      case 'test':
        const test = await apiRequest('POST', `/api/webhooks/${subArgs[0]}/test`);
        log('ok', test.success ? 'Test başarılı' : 'Test başarısız');
        break;
      default:
        log('warn', 'Kullanım: domainplus webhook [add|list|test]');
    }
  }
};

const main = () => {
  const [cmd, ...args] = process.argv.slice(2);
  const parsedArgs = {};
  
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].replace('--', '');
      parsedArgs[key] = args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[++i] : true;
    }
  }

  if (!cmd || cmd === 'help') {
    console.log(`
Domain+ CLI v1.0.0

Kullanım:
  domainplus create <path> [--owner <name>] [--ports <ports>]
  domainplus delete <path> --force
  domainplus list [path] [--json]
  domainplus info <path>
  domainplus stats
  domainplus export [--format bind|json] [--output <file>]
  domainplus webhook [add|list|test]

Örnekler:
  domainplus create api.v1.dev --owner admin --ports 8080,3000
  domainplus list teknoloji --json
  domainplus stats
  domainplus export --format bind --output zone.txt
    `);
    return;
  }

  if (commands[cmd]) {
    commands[cmd]({ _, args, ...parsedArgs }).catch(err => {
      log('err', `Hata: ${err.message}`);
      process.exit(1);
    });
  } else {
    log('err', `Bilinmeyen komut: ${cmd}`);
    process.exit(1);
  }
};

main();
