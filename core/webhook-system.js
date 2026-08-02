// Webhook System - Event tabanlı callback
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const WEBHOOK_DB_PATH = path.join(__dirname, '../db/webhooks.json');

class WebhookSystem {
  constructor() {
    this.webhooks = this.loadWebhooks();
    this.eventQueue = [];
    this.processing = false;
    this.retryAttempts = 3;
    this.retryDelay = 5000;
  }

  loadWebhooks() {
    try {
      if (fs.existsSync(WEBHOOK_DB_PATH)) {
        return JSON.parse(fs.readFileSync(WEBHOOK_DB_PATH, 'utf8'));
      }
    } catch (e) {}
    return {};
  }

  saveWebhooks() {
    try {
      fs.writeFileSync(WEBHOOK_DB_PATH, JSON.stringify(this.webhooks, null, 2));
    } catch (e) {
      console.error('Webhook DB save error:', e.message);
    }
  }

  EVENTS = {
    SUBDOMAIN_CREATED: 'subdomain.created',
    SUBDOMAIN_DELETED: 'subdomain.deleted',
    SUBDOMAIN_UPDATED: 'subdomain.updated',
    NODE_REGISTERED: 'node.registered',
    NODE_UNREGISTERED: 'node.unregistered',
    RATE_LIMIT_EXCEEDED: 'security.rate_limit',
    AUTH_FAILED: 'security.auth_failed',
    DNS_EXPORTED: 'dns.exported',
    CONFIG_CHANGED: 'config.changed'
  };

  register(id, url, events = ['*'], headers = {}, secret = null) {
    this.webhooks[id] = {
      id,
      url,
      events: events.includes('*') ? Object.values(this.EVENTS) : events,
      headers,
      secret,
      active: true,
      createdAt: Date.now(),
      stats: { success: 0, failed: 0, lastTriggered: null }
    };
    this.saveWebhooks();
    return this.webhooks[id];
  }

  unregister(id) {
    if (this.webhooks[id]) {
      delete this.webhooks[id];
      this.saveWebhooks();
      return true;
    }
    return false;
  }

  list() {
    return Object.values(this.webhooks);
  }

  trigger(event, data) {
    const payload = {
      event,
      timestamp: new Date().toISOString(),
      data,
      delivery_id: crypto.randomUUID()
    };

    for (const [id, webhook] of Object.entries(this.webhooks)) {
      if (webhook.active && webhook.events.includes(event)) {
        this.eventQueue.push({ webhook, payload });
      }
    }

    if (!this.processing) {
      this.processQueue();
    }

    return payload.delivery_id;
  }

  async processQueue() {
    this.processing = true;

    while (this.eventQueue.length > 0) {
      const { webhook, payload } = this.eventQueue.shift();
      await this.deliver(webhook, payload);
    }

    this.processing = false;
  }

  async deliver(webhook, payload) {
    let body;
    let signature;

    if (webhook.secret) {
      signature = this.generateSignature(payload, webhook.secret);
      body = JSON.stringify(payload);
    } else {
      body = JSON.stringify(payload);
    }

    try {
      const result = await this.httpRequest(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'DomainPlus-Webhook/1.0',
          'X-Delivery-ID': payload.delivery_id,
          'X-Event-Type': payload.event,
          ...(signature && { 'X-Signature': signature }),
          ...webhook.headers
        },
        body
      });

      webhook.stats.success++;
      webhook.stats.lastTriggered = Date.now();
      this.saveWebhooks();

      return { success: true, status: result.status };
    } catch (err) {
      webhook.stats.failed++;
      this.saveWebhooks();
      return { success: false, error: err.message };
    }
  }

  generateSignature(payload, secret) {
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(JSON.stringify(payload));
    return `sha256=${hmac.digest('hex')}`;
  }

  verifySignature(payload, signature, secret) {
    const expected = this.generateSignature(payload, secret);
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expected)
    );
  }

  httpRequest(url, options) {
    return new Promise((resolve, reject) => {
      const parsed = new URL(url);
      const lib = parsed.protocol === 'https:' ? https : http;

      const reqOptions = {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: options.method,
        headers: options.headers
      };

      const req = lib.request(reqOptions, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ status: res.statusCode, body: data });
          } else {
            reject(new Error(`HTTP ${res.statusCode}`));
          }
        });
      });

      req.on('error', reject);
      req.setTimeout(10000, () => {
        req.destroy();
        reject(new Error('Timeout'));
      });

      if (options.body) {
        req.write(options.body);
      }
      req.end();
    });
  }

  test(id) {
    const webhook = this.webhooks[id];
    if (!webhook) return { success: false, error: 'Webhook not found' };

    const testPayload = {
      event: 'test.ping',
      timestamp: new Date().toISOString(),
      data: { message: 'Test webhook from Domain+' },
      delivery_id: crypto.randomUUID()
    };

    return this.deliver(webhook, testPayload);
  }

  getStats(id) {
    const webhook = this.webhooks[id];
    if (!webhook) return null;
    return { ...webhook.stats };
  }
}

module.exports = new WebhookSystem();
