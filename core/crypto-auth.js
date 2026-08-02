// /core/crypto-auth.js - KRİPTOGRAFİK KİMLİK DOĞRULAMA
const crypto = require('crypto');
const logger = require('../utils/logger');

class CryptoAuth {
  constructor() {
    this.sessions = new Map();
    this.keys = new Map();
    this.sessionTimeout = 3600000;
  }

  generateKeyPair() {
    return crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
    });
  }

  generateSessionToken(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  hashData(data, algorithm = 'sha256') {
    return crypto.createHash(algorithm).update(data).digest('hex');
  }

  encryptData(data, key) {
    try {
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(key, 'hex'), iv);
      let encrypted = cipher.update(data, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      return { iv: iv.toString('hex'), data: encrypted };
    } catch (e) {
      logger.error('Şifreleme hatası: ' + e.message);
      return null;
    }
  }

  decryptData(encryptedData, key, ivHex) {
    try {
      const iv = Buffer.from(ivHex, 'hex');
      const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(key, 'hex'), iv);
      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (e) {
      logger.error('Şifre çözme hatası: ' + e.message);
      return null;
    }
  }

  createSession(userId, metadata = {}) {
    const sessionId = this.generateSessionToken();
    const sessionData = {
      userId,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      metadata,
      token: this.hashData(sessionId)
    };
    
    this.sessions.set(sessionId, sessionData);
    logger.info({ event: 'auth', action: 'session_create', userId });
    
    return { sessionId, token: sessionData.token };
  }

  validateSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return { valid: false, error: 'Session not found' };
    
    if (Date.now() - session.createdAt > this.sessionTimeout) {
      this.sessions.delete(sessionId);
      return { valid: false, error: 'Session expired' };
    }
    
    session.lastActivity = Date.now();
    return { valid: true, session };
  }

  destroySession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.sessions.delete(sessionId);
      logger.info({ event: 'auth', action: 'session_destroy', userId: session.userId });
      return true;
    }
    return false;
  }

  registerPublicKey(userId, publicKey) {
    this.keys.set(userId, {
      publicKey,
      registeredAt: Date.now()
    });
    logger.info({ event: 'auth', action: 'key_register', userId });
  }

  getPublicKey(userId) {
    return this.keys.get(userId)?.publicKey || null;
  }

  verifySignature(data, signature, publicKey) {
    try {
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(data);
      return verifier.verify(publicKey, signature, 'hex');
    } catch (e) {
      logger.error('Imza doğrulama hatası: ' + e.message);
      return false;
    }
  }

  createSignature(data, privateKey) {
    try {
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(data);
      return sign.sign(privateKey, 'hex');
    } catch (e) {
      logger.error('İmza oluşturma hatası: ' + e.message);
      return null;
    }
  }

  generateHMAC(data, secret) {
    return crypto.createHmac('sha256', secret).update(data).digest('hex');
  }

  verifyHMAC(data, secret, hmac) {
    const generated = this.generateHMAC(data, secret);
    return crypto.timingSafeEqual(Buffer.from(generated), Buffer.from(hmac));
  }

  cleanupSessions() {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.createdAt > this.sessionTimeout) {
        this.sessions.delete(id);
      }
    }
    logger.info('Session temizlendi');
  }
}

const cryptoAuth = new CryptoAuth();
setInterval(() => cryptoAuth.cleanupSessions(), 300000);

module.exports = cryptoAuth;
module.exports.default = cryptoAuth;
module.exports.CryptoAuth = CryptoAuth;