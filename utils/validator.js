const logger = require('./logger');

class Validator {
  static DOMAIN_REGEX = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  
  static PORT_RANGE = { min: 1, max: 65535 };
  
  static MAX_SUBDOMAIN_DEPTH = 6;

  static validatePort(port) {
    const p = parseInt(port, 10);
    if (isNaN(p) || p < this.PORT_RANGE.min || p > this.PORT_RANGE.max) {
      return { valid: false, error: `Port must be between ${this.PORT_RANGE.min} and ${this.PORT_RANGE.max}` };
    }
    return { valid: true, value: p };
  }

  static validateDomain(domain) {
    if (!domain || typeof domain !== 'string') {
      return { valid: false, error: 'Domain is required' };
    }
    if (domain.length > 253) {
      return { valid: false, error: 'Domain too long (max 253 chars)' };
    }
    if (!this.DOMAIN_REGEX.test(domain)) {
      return { valid: false, error: 'Invalid domain format' };
    }
    return { valid: true, value: domain.toLowerCase() };
  }

  static validateSubdomainPath(pathArray) {
    if (!Array.isArray(pathArray)) {
      return { valid: false, error: 'Path must be an array' };
    }
    if (pathArray.length === 0) {
      return { valid: false, error: 'Path is empty' };
    }
    if (pathArray.length > this.MAX_SUBDOMAIN_DEPTH) {
      return { valid: false, error: `Max depth exceeded (max ${this.MAX_SUBDOMAIN_DEPTH})` };
    }
    for (let i = 0; i < pathArray.length; i++) {
      const part = pathArray[i];
      if (!part || typeof part !== 'string') {
        return { valid: false, error: `Invalid path segment at index ${i}` };
      }
      if (part.length > 63) {
        return { valid: false, error: `Segment too long at index ${i} (max 63 chars)` };
      }
      if (!/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(part)) {
        return { valid: false, error: `Invalid segment format at index ${i}` };
      }
    }
    return { valid: true, value: pathArray };
  }

  static validateProtocolMessage(msg) {
    if (!msg || typeof msg !== 'string') {
      return { valid: false, error: 'Message is required' };
    }
    if (msg.length > 4096) {
      return { valid: false, error: 'Message too long (max 4096 chars)' };
    }
    return { valid: true, value: msg.trim() };
  }

  static validatePTTPMessage(msg) {
    const validation = this.validateProtocolMessage(msg);
    if (!validation.valid) return validation;

    const pattern = /^PTTP:260:\d+:[a-zA-Z0-9\-]+:.*$/;
    if (!pattern.test(msg)) {
      return { valid: false, error: 'Invalid PTTP message format' };
    }
    return validation;
  }

  static validateZRRPSMessage(msg) {
    const validation = this.validateProtocolMessage(msg);
    if (!validation.valid) return validation;

    const parts = msg.split(':');
    if (parts[0] !== 'ZRRPS-PING' && parts[0] !== 'ZRRPS-PONG') {
      return { valid: false, error: 'Invalid ZRRPS message type' };
    }
    return validation;
  }

  static validatePHTTPSMessage(msg) {
    const validation = this.validateProtocolMessage(msg);
    if (!validation.valid) return validation;

    const pattern = /^PHTTPS:\d+:\d+:[a-zA-Z0-9.\-_]+$/;
    if (!pattern.test(msg)) {
      return { valid: false, error: 'Invalid PHTTPS message format' };
    }
    return validation;
  }

  static sanitizeString(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/[<>]/g, '').substring(0, 1000);
  }

  static validateHostHeader(host) {
    if (!host || typeof host !== 'string') {
      return { valid: false, error: 'Host header is required' };
    }
    const sanitized = this.sanitizeString(host);
    if (sanitized !== host) {
      logger.warn({ event: 'security', action: 'host_sanitized', original: host });
    }
    if (sanitized.length > 253) {
      return { valid: false, error: 'Host too long' };
    }
    return { valid: true, value: sanitized };
  }
}

module.exports = Validator;
module.exports.default = Validator;