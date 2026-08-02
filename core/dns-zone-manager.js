// DNS Zone Manager - Bind/named formatında export
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const logger = require('../utils/logger');

class DNSZoneManager {
  constructor(parser) {
    this.parser = parser;
    this.rootDomain = parser.rootDomain || 'domain.com';
    this.soaSerial = this.generateSerial();
    this.defaultTTL = 3600;
    this.nameservers = ['ns1.domain.com', 'ns2.domain.com'];
    this.zoneDir = path.join(__dirname, '../db/zones');
    this.ensureZoneDir();
  }

  ensureZoneDir() {
    if (!fs.existsSync(this.zoneDir)) {
      fs.mkdirSync(this.zoneDir, { recursive: true });
    }
  }

  generateSerial() {
    return `${Date.now().toString().slice(0, 10)}`;
  }

  exportZone(domain = this.rootDomain) {
    const zoneData = {
      domain,
      serial: this.soaSerial,
      records: this.generateZoneFile(domain)
    };
    return this.formatBind(zoneData);
  }

  generateZoneFile(domain) {
    const records = [];
    const rootNode = this.parser.db[domain];

    if (!rootNode) return records;

    records.push({
      name: '@',
      type: 'A',
      ttl: this.defaultTTL,
      value: '0.0.0.0'
    });

    this.traverseForDNS(rootNode, records, []);

    records.push({
      name: '@',
      type: 'MX',
      ttl: this.defaultTTL,
      value: '10 mail.domain.com.'
    });

    this.nameservers.forEach((ns, i) => {
      records.push({
        name: '@',
        type: 'NS',
        ttl: this.defaultTTL,
        value: `${ns}.`
      });
    });

    return records;
  }

  traverseForDNS(node, records, pathArray) {
    if (!node || !node.children) return;

    for (const [name, childNode] of Object.entries(node.children)) {
      const currentPath = [...pathArray, name];
      const fqdn = currentPath.reverse().join('.') + '.' + this.rootDomain + '.';
      const ports = childNode.allowed_ports || [8080];

      if (ports.includes(443) || ports.includes(80)) {
        records.push({
          name: fqdn,
          type: 'A',
          ttl: this.defaultTTL,
          value: this.getIPForPath(currentPath)
        });
        records.push({
          name: fqdn,
          type: 'AAAA',
          ttl: this.defaultTTL,
          value: '::1'
        });
      }

      if (ports.includes(25) || ports.includes(587)) {
        records.push({
          name: fqdn,
          type: 'MX',
          ttl: this.defaultTTL,
          value: `10 ${fqdn}`
        });
      }

      records.push({
        name: fqdn,
        type: 'TXT',
        ttl: this.defaultTTL,
        value: `"owner=${childNode.owner || 'unknown'};ports=${ports.join(',')}"`
      });

      records.push({
        name: `_pttp._tcp.${fqdn}`,
        type: 'SRV',
        ttl: this.defaultTTL,
        value: `0 5 2600 ${fqdn}`
      });

      records.push({
        name: `_zrrps._udp.${fqdn}`,
        type: 'SRV',
        ttl: this.defaultTTL,
        value: `0 5 2601 ${fqdn}`
      });

      if (childNode.children && Object.keys(childNode.children).length > 0) {
        this.traverseForDNS(childNode, records, currentPath);
      }
    }
  }

  getIPForPath(pathArray) {
    const hash = crypto.createHash('md5').update(pathArray.join('.')).digest('hex');
    const octets = [
      10,
      parseInt(hash.substring(0, 2), 16) % 255,
      parseInt(hash.substring(2, 4), 16) % 255,
      parseInt(hash.substring(4, 6), 16) % 255
    ];
    return octets.join('.');
  }

  formatBind(zoneData) {
    const lines = [
      ';',
      `; DNS Zone File for ${zoneData.domain}`,
      `; Generated: ${new Date().toISOString()}`,
      `; Serial: ${zoneData.serial}`,
      ';',
      '',
      `$TTL ${this.defaultTTL}`,
      '',
      `@  IN  SOA  ns1.${zoneData.domain}.  admin.${zoneData.domain}.  (`,
      `    ${zoneData.serial}    ; Serial`,
      `    7200               ; Refresh`,
      `    3600               ; Retry`,
      `    1209600            ; Expire`,
      `    3600 )             ; Minimum TTL`,
      '',
      '@                     IN  NS      ns1.',
      '@                     IN  NS      ns2.',
      '@                     IN  MX  10  mail.',
      '@                     IN  A       0.0.0.0',
      '@                     IN  AAAA    ::1',
      ''
    ];

    for (const record of zoneData.records) {
      if (record.name === '@') continue;

      const ttl = record.ttl ? `${record.ttl}`.padEnd(8) : '';
      const type = record.type.padEnd(8);
      const value = record.value;

      lines.push(`${record.name.padEnd(60)}${ttl}${type}${value}`);
    }

    return lines.join('\n');
  }

  exportJSON(domain = this.rootDomain) {
    const records = this.generateZoneFile(domain);
    return JSON.stringify({
      domain,
      serial: this.soaSerial,
      generated: new Date().toISOString(),
      records
    }, null, 2);
  }

  importZone(zoneContent) {
    const records = [];
    const lines = zoneContent.split('\n');
    let currentOrigin = this.rootDomain;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('$')) continue;

      const parts = trimmed.split(/\s+/);
      if (parts.length >= 3) {
        const type = parts[1];
        if (['A', 'AAAA', 'MX', 'NS', 'TXT', 'SRV', 'CNAME'].includes(type)) {
          records.push({
            name: parts[0].replace('@', currentOrigin),
            type,
            value: parts.slice(2).join(' ')
          });
        }
      }
    }

    return records;
  }

  generateReverseZone(subnet = '10.0.0') {
    const ptrRecords = [];
    const nodes = this.parser.db[this.rootDomain];

    const traverse = (node, pathArray) => {
      if (!node || !node.children) return;

      for (const [name, childNode] of Object.entries(node.children)) {
        const currentPath = [...pathArray, name];
        const hash = crypto.createHash('md5').update(currentPath.join('.')).digest('hex');
        const ip = `10.0.0.${parseInt(hash.substring(0, 2), 16) % 255}`;

        if (ip.startsWith(subnet)) {
          const fqdn = currentPath.reverse().join('.') + '.' + this.rootDomain + '.';
          ptrRecords.push({
            ip: ip,
            ttl: this.defaultTTL,
            fqdn
          });
        }

        if (childNode.children) {
          traverse(childNode, currentPath);
        }
      }
    };

    traverse(nodes, []);
    return ptrRecords;
  }
}

module.exports = DNSZoneManager;
