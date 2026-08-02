# SDomain+ v26.1.0

# ![Domain+](https://img.shields.io/badge/Domain+-v27.0-00f5ff?style=for-the-badge&logo=node.js&logoColor=white)

## 📋 İçindekiler

- [Genel Bakış](#genel-bakış)
- [Temel Özellikler](#temel-özellikler)
- [Mimari](#mimari)
- [Kurulum](#kurulum)
- [Çalıştırma](#çalıştırma)
- [Subdomain Sistemi](#subdomain-sistemi)
- [API Referansı](#api-referansı)
- [Protokoller](#protokoller)
- [Veritabanı Yapısı](#veritabanı-yapısı)
- [Güvenlik](#güvenlik)
- [Deployment](#deployment)
- [Monitoring](#monitoring)
- [Geliştirme](#geliştirme)
- [Test](#test)
- [Katkıda Bulunma](#katkıda-bulunma)
- [Lisans](#lisans)

---

## 🎯 Genel Bakış

Domain+, **maksimum 6 derinlikte iç içe zincirleme subdomain sistemi** ile özel ağ protokolleri birleştiren hibrit bir Node.js altyapısıdır.

### Ana Amaç

```
abc.123.test.ana-domain.com
├── abc         (Depth 5) → Sayfa olarak açılır
├── 123.test     (Depth 4) → abc'nin parent'i
├── test         (Depth 3) → 123'ün parent'i
├── ana-domain   (Depth 2) → test'in parent'i
└── ana-domain.com (Root) → Ana domain
```

### Desteklenen Senaryolar

- **Kurumsal Yapılar**: `it.bolum.team.sirket.com`
- **Mikroservis Mimarisi**: `api.v1.auth.user.service.com`
- **Geliştirme Ortamları**: `dev.feature.branch.feature-x.project.com`
- **Test Zincirleri**: `test.unit.integration.e2e.qa.project.com`
- **Hiyerarşik Organizasyonlar**: `hr.personel.department.yonetim.firma.com`

---

## ✨ Temel Özellikler

### 🔗 Zincirleme Subdomain Sistemi

| Özellik | Açıklama |
|---------|----------|
| **Maksimum Derinlik** | 6 seviye (root hariç) |
| **Dinamik Sayfa Üretimi** | Her subdomain için otomatik HTML |
| **Breadcrumb Navigasyonu** | Kök domain'den en derine kadar |
| **Alt Domain Göstergesi** | Her sayfada alt domain sayısı |
| **İkon Atama** | Otomatik domain adına göre emoji |
| **Owner Bilgisi** | Her domain'in sahip bilgisi |
| **Port Yönetimi** | Domain bazlı izinli portlar |

### 🌐 Özel Ağ Protokolleri

| Protokol | Port | Tip | Açıklama |
|----------|------|-----|----------|
| **PTTP** | 2600 | TCP | Domain doğrulama ve sorgulama |
| **ZRRPS** | 2601 | UDP | Ping/pong canlılık kontrolü |
| **PHTTPS** | 2602 | TLS | Şifreli güvenli bağlantı |
| **P2P-TCP** | 2700 | TCP | Eşler arası senkronizasyon |
| **P2P-UDP** | 2701 | UDP | Peer keşfi ve broadcast |

### 🗄️ Hibrit Veritabanı

| Katman | Teknoloji | Kullanım |
|--------|-----------|----------|
| **Birincil** | MongoDB | Kalıcı veri depolama |
| **İkincil** | JSON Dosyası | Hızlı erişim, fallback |
| **Cache** | Redis (opsiyonel) | Rate limiting, cache |

### 🔒 Güvenlik Özellikleri

- **Rate Limiting**: Yapılandırılabilir istek limiti
- **Input Validation**: Domain, port, mesaj formatı
- **CORS**: Origin bazlı erişim kontrolü
- **Security Headers**: Helmet.js ile HTTP header'ları
- **Token Blacklist**: İptal edilmiş token'lar
- **Cryptography**: AES-256-CBC, RSA, HMAC

### 📊 Monitoring & Logging

- **Prometheus Metrics**: prom-client entegrasyonu
- **Grafana Dashboard**: Hazır dashboard JSON
- **Winston Logger**: Structured logging
- **Health Check**: `/health`, `/ready` endpoints

---

## 🏗️ Mimari

```
┌─────────────────────────────────────────────────────────────────┐
│                        Domain+ Architecture                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌───────────────┐     ┌───────────────┐     ┌───────────────┐│
│  │   Clients     │     │   Protocols   │     │   Database    ││
│  │  ───────────  │     │  ───────────  │     │  ───────────  ││
│  │ • HTTP        │     │ • PTTP:2600   │     │ • MongoDB     ││
│  │ • TCP Clients │     │ • ZRRPS:2601  │     │ • JSON File  ││
│  │ • UDP Clients │     │ • PHTTPS:2602 │     │ • Redis      ││
│  │ • WebSocket   │     │ • P2P:2700-01 │     │              ││
│  └───────┬───────┘     └───────┬───────┘     └───────┬───────┘│
│          │                     │                     │        │
│          └─────────────────────┼─────────────────────┘        │
│                                │                              │
│                      ┌─────────▼─────────┐                   │
│                      │   Server Core     │                   │
│                      │  ───────────────  │                   │
│                      │ • Express.js     │                   │
│                      │ • Subdomain Router│                   │
│                      │ • Page Generator  │                   │
│                      │ • DNS Manager     │                   │
│                      │ • Webhook System  │                   │
│                      │ • Load Balancer  │                   │
│                      └───────────────────┘                   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Modül Yapısı

```
domain-plus/
├── core/                      # Ana işlevsellik
│   ├── parser-ultimate.js     # Subdomain parsing, cache, hash
│   ├── subdomain-router.js    # Host header routing, breadcrumbs
│   ├── page-generator.js      # Dinamik HTML üretimi
│   ├── dns-zone-manager.js    # Bind format zone export
│   ├── balancer-global.js     # Yük dengeleyici
│   ├── webhook-system.js      # Event tabanlı callback'ler
│   ├── security-global.js     # Rate limiting, validation
│   ├── auto-ssl.js            # SSL sertifika yönetimi
│   └── crypto-auth.js         # Şifreleme, HMAC
│
├── protocols/                 # Ağ protokolleri
│   ├── pttp.js               # TCP domain protokolü
│   ├── zrrps.js              # UDP ping protokolü
│   ├── phttps.js             # TLS güvenli protokol
│   ├── p2p-sync.js          # Eşler arası senkronizasyon
│   ├── grpc-protocol.js      # gRPC desteği
│   └── domain.proto          # Protocol Buffers tanımları
│
├── routes/                    # API endpoint'leri
│   ├── domains.js           # CRUD subdomain işlemleri
│   ├── dns.js               # DNS export/import
│   ├── webhooks.js          # Webhook yönetimi
│   └── nodes.js             # Node yönetimi
│
├── models/                   # MongoDB şemaları
│   ├── Subdomain.js         # Subdomain modeli
│   ├── Node.js              # Node modeli
│   └── Webhook.js           # Webhook modeli
│
├── db/                       # Veritabanı dosyaları
│   ├── subdomains.json      # JSON fallback DB
│   ├── zones/               # DNS zone dosyaları
│   └── global-nodes.json    # Global node bilgileri
│
├── monitoring/               # İzleme araçları
│   ├── prometheus.js        # Metrics endpoint
│   ├── grafana-dashboard.json
│   └── healthcheck.js       # Health check
│
├── public/                   # Statik HTML sayfaları
│   ├── index.html           # Ana sayfa
│   ├── teknoloji.html       # Örnek subdomain sayfası
│   └── ...
│
├── static/                   # CSS, JS assets
│   ├── style.css
│   └── script.js
│
├── k8s/                      # Kubernetes manifests
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   └── ...
│
├── terraform/                # Infrastructure as Code
│   ├── main.tf
│   ├── variables.tf
│   └── outputs.tf
│
├── admin/                    # Yönetim araçları
│   ├── api-gateway.js
│   ├── cli-admin.js
│   └── global-dashboard.js
│
├── cli/                      # Komut satırı araçları
│   └── domainplus.js
│
└── server.js                  # Ana sunucu dosyası
```

---

## 🚀 Kurulum

### Gereksinimler

- **Node.js**: v18.x veya üzeri
- **npm**: v9.x veya üzeri
- **MongoDB**: v6.x veya üzeri (opsiyonel)
- **Redis**: v7.x veya üzeri (opsiyonel)
- **Docker**: v24.x (opsiyonel)

### Adım 1: Projeyi Klonlayın

```bash
git clone https://github.com/yourusername/domain-plus.git
cd domain-plus
```

### Adım 2: Bağımlılıkları Yükleyin

```bash
npm install
```

### Adım 3: Environment Değişkenlerini Ayarlayın

```bash
# .env dosyasını oluşturun
cp .env.example .env

# .env dosyasını düzenleyin
nano .env
```

**.env Örnek İçerik:**

```env
NODE_ENV=development
PORT=8080
HOST=0.0.0.0

# Veritabanı
MONGODB_URI=mongodb://localhost:27017/domainplus
REDIS_URL=redis://localhost:6379

# Güvenlik
JWT_SECRET=your-super-secret-key-change-in-production
CORS_ORIGINS=http://localhost:3000,http://localhost:8080

# Rate Limiting
RATE_WINDOW=60000
RATE_MAX=100

# Logging
LOG_LEVEL=info

# SSL (Production)
SSL_ENABLED=false
AUTO_SSL=false
```

### Adım 4: MongoDB Başlatın (Opsiyonel)

```bash
# Docker ile
docker run -d --name mongodb \
  -p 27017:27017 \
  -v mongo_data:/data/db \
  mongo:7

# Yerel MongoDB
mongod --dbpath /path/to/data
```

### Adım 5: Redis Başlatın (Opsiyonel)

```bash
# Docker ile
docker run -d --name redis \
  -p 6379:6379 \
  redis:7-alpine
```

---

## ▶️ Çalıştırma

### Geliştirme Modu

```bash
npm run dev
```

**Çıktı:**
```
[nodemon] 3.1.14
[nodemon] to restart at any time, enter `rs`
[nodemon] watching path(s): *.*
[nodemon] watching extensions: js,mjs,cjs,json
[nodemon] starting `node server.js`

MongoDB connected: mongodb://localhost:27017/domainplus
PTTP: 0.0.0.0:2600
ZRRPS: 0.0.0.0:2601/udp
🚀 Domain+ Server: 0.0.0.0:8080
   MongoDB: mongodb://localhost:27017/domainplus
   Max Depth: 6
   Subdomain Routing: ENABLED
   Real-time DNS: ENABLED
```

### Production Modu

```bash
npm start
```

### Docker ile

```bash
# Build
npm run docker

# Çalıştır
docker-compose up -d
```

### Kubernetes ile

```bash
kubectl apply -f k8s/namespace-config.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml
kubectl apply -f k8s/ingress.yaml
```

---

## 🔗 Subdomain Sistemi

### Nasıl Çalışır?

```
Request: http://python.yazilim.teknoloji.domain.com
          │
          ▼
┌─────────────────────────────────────────┐
│  1. Host Header Parse                   │
│     python.yazilim.teknoloji.domain.com │
│                                         │
│  2. Domain Extraction                   │
│     Root: domain.com                    │
│     Subdomains: [python, yazilim, teknoloji] │
│                                         │
│  3. Depth Calculation                   │
│     Depth: 3 (max: 6)                   │
│                                         │
│  4. Node Validation                     │
│     db.domain.com → teknoloji → yazilim → python │
│                                         │
│  5. Page Generation                     │
│     • Breadcrumb: domain.com › teknoloji › yazilim › python │
│     • Children: [] (en derin)           │
│     • Owner: python-dev                 │
│     • Ports: [8080]                     │
│                                         │
│  6. Response                            │
│     Dynamic HTML Page                   │
└─────────────────────────────────────────┘
```

### Örnek Zincirler

| Zincir | Derinlik | Açıklama |
|--------|----------|----------|
| `teknoloji.domain.com` | 1 | Ana kategoriler |
| `yazilim.teknoloji.domain.com` | 2 | Alt kategoriler |
| `python.yazilim.teknoloji.domain.com` | 3 | Teknoloji detay |
| `django.python.yazilim.teknoloji.domain.com` | 4 | Framework |
| `rest.django.python.yazilim.teknoloji.domain.com` | 5 | API katmanı |
| `v1.rest.django.python.yazilim.teknoloji.domain.com` | 6 | Versiyon |

### Mevcut Subdomain Ağacı

```
domain.com
│
├── api (depth: 1)
│   ├── v1 (depth: 2)
│   └── v2 (depth: 2)
│
├── dev (depth: 1)
│   ├── staging (depth: 2)
│   └── beta (depth: 2)
│
├── teknoloji (depth: 1)
│   ├── yazilim (depth: 2)
│   │   ├── python (depth: 3)
│   │   ├── javascript (depth: 3)
│   │   ├── go (depth: 3)
│   │   ├── rust (depth: 3)
│   │   └── mobile (depth: 3)
│   │
│   ├── bulut (depth: 2)
│   │   ├── aws (depth: 3)
│   │   ├── azure (depth: 3)
│   │   └── kubernetes (depth: 3)
│   │
│   └── guvenlik (depth: 2)
│       ├── soc (depth: 3)
│       └── pentest (depth: 3)
│
├── kurumsal (depth: 1)
│   ├── insan-kaynaklari (depth: 2)
│   ├── pazarlama (depth: 2)
│   ├── satis (depth: 2)
│   └── muhasebe (depth: 2)
│
├── test (depth: 1)
│   ├── unit (depth: 2)
│   ├── integration (depth: 2)
│   └── sandbox (depth: 2)
│
├── servisler (depth: 1)
│   ├── mail (depth: 2)
│   ├── vpn (depth: 2)
│   ├── monitor (depth: 2)
│   ├── git (depth: 2)
│   └── db (depth: 2)
│
└── destek (depth: 1)
    ├── yardim (depth: 2)
    └── dokumantasyon (depth: 2)
```

### Hosts Dosyası (Windows)

`C:\Windows\System32\drivers\etc\hosts`:

```
127.0.0.1       localhost
127.0.0.1       domain.com
127.0.0.1       teknoloji.domain.com
127.0.0.1       yazilim.teknoloji.domain.com
127.0.0.1       python.yazilim.teknoloji.domain.com
127.0.0.1       test.domain.com
127.0.0.1       kurumsal.domain.com
```

---

## 📡 API Referansı

### Domain Yönetimi

#### 1. Subdomain Oluştur

**Endpoint:** `POST /api/domains/create`

**Request:**
```bash
curl -X POST http://localhost:8080/api/domains/create \
  -H "Content-Type: application/json" \
  -d '{
    "path": "yeni.alt.domain",
    "owner": "owner-name",
    "ports": [8080, 3000],
    "metadata": {
      "description": "Açıklama",
      "team": "team-name"
    }
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "path": "yeni.alt.domain",
    "owner": "owner-name",
    "ports": [8080, 3000],
    "depth": 3
  },
  "source": "json"
}
```

**Örnek Kullanım:**
```bash
# Basit subdomain
curl -X POST http://localhost:8080/api/domains/create \
  -H "Content-Type: application/json" \
  -d '{"path": "projem", "owner": "admin", "ports": [8080]}'

# Zincirleme subdomain (max 6)
curl -X POST http://localhost:8080/api/domains/create \
  -H "Content-Type: application/json" \
  -d '{"path": "api.v1.auth.service", "owner": "backend-team", "ports": [3000, 8080]}'
```

---

#### 2. Subdomain Listele

**Endpoint:** `GET /api/domains/list`

**Query Parameters:**
| Param | Tip | Açıklama |
|-------|-----|----------|
| `path` | string | Belirli path'e göre filtrele |
| `depth` | number | Maksimum derinlik filtresi |

**Request:**
```bash
curl "http://localhost:8080/api/domains/list?depth=2"
```

**Response:**
```json
{
  "success": true,
  "total": 45,
  "source": "json",
  "data": [
    {
      "path": "teknoloji",
      "owner": "tech",
      "allowed_ports": [8080],
      "depth": 1
    },
    {
      "path": "yazilim.teknoloji",
      "owner": "soft",
      "allowed_ports": [8080],
      "depth": 2
    }
  ]
}
```

---

#### 3. Subdomain Bilgisi Getir

**Endpoint:** `GET /api/domains/info/:path(*)`

**Request:**
```bash
curl http://localhost:8080/api/domains/info/yazilim.teknoloji
```

**Response:**
```json
{
  "success": true,
  "data": {
    "path": "yazilim.teknoloji",
    "owner": "soft",
    "allowed_ports": [8080],
    "children": ["python", "javascript", "go", "rust", "mobile"],
    "source": "json"
  }
}
```

---

#### 4. Subdomain Güncelle

**Endpoint:** `PUT /api/domains/update/:path(*)`

**Request:**
```bash
curl -X PUT http://localhost:8080/api/domains/update/yeni.domain \
  -H "Content-Type: application/json" \
  -d '{
    "owner": "yeni-sahip",
    "ports": [3000, 8080, 5000]
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "path": "yeni.domain",
    "owner": "yeni-sahip",
    "ports": [3000, 8080, 5000]
  },
  "source": "json"
}
```

---

#### 5. Subdomain Sil

**Endpoint:** `DELETE /api/domains/delete/:path(*)`

**Request:**
```bash
# Basit silme
curl -X DELETE http://localhost:8080/api/domains/delete/yeni.domain

# Alt domainlerle birlikte silme
curl -X DELETE "http://localhost:8080/api/domains/delete/ana.domain?force=true"
```

**Response:**
```json
{
  "success": true,
  "message": "Deleted",
  "source": "json"
}
```

---

#### 6. İstatistikler

**Endpoint:** `GET /api/domains/stats`

**Request:**
```bash
curl http://localhost:8080/api/domains/stats
```

**Response:**
```json
{
  "success": true,
  "data": {
    "total": 45,
    "maxDepth": 6,
    "source": "json",
    "byDepth": [
      { "_id": 1, "count": 8 },
      { "_id": 2, "count": 15 },
      { "_id": 3, "count": 22 }
    ],
    "byOwner": [
      { "_id": "tech", "count": 12 },
      { "_id": "soft", "count": 8 },
      { "_id": "admin", "count": 25 }
    ]
  }
}
```

---

### DNS Yönetimi

#### 1. DNS Senkronizasyonu

**Endpoint:** `POST /api/dns/sync`

```bash
curl -X POST http://localhost:8080/api/dns/sync
```

**Response:**
```json
{
  "success": true,
  "zones_exported": 2,
  "details": [
    { "success": true, "path": "db/zones/domain.com.zone" },
    { "success": true, "path": "db/zones/localhost.zone" }
  ]
}
```

---

#### 2. Zone Dosyalarını Listele

**Endpoint:** `GET /api/dns/zones`

```bash
curl http://localhost:8080/api/dns/zones
```

**Response:**
```json
{
  "success": true,
  "zones": [
    {
      "name": "domain.com.zone",
      "path": "db/zones/domain.com.zone",
      "size": 4096,
      "modified": "2024-01-15T10:30:00.000Z"
    }
  ]
}
```

---

#### 3. Zone Export (BIND Format)

**Endpoint:** `GET /api/dns/export`

**Query Parameters:**
| Param | Değer | Açıklama |
|-------|-------|----------|
| `format` | `bind` (varsayılan) | BIND zone dosyası formatı |
| `format` | `json` | JSON formatında çıktı |
| `domain` | string | Belirli domain için export |

**Request:**
```bash
# BIND format
curl http://localhost:8080/api/dns/export

# JSON format
curl http://localhost:8080/api/dns/export?format=json

# Belirli domain
curl http://localhost:8080/api/dns/export?domain=domain.com&format=json
```

---

#### 4. Reverse DNS

**Endpoint:** `GET /api/dns/reverse`

```bash
curl "http://localhost:8080/api/dns/reverse?subnet=10.0.0"
```

---

#### 5. Zone Import

**Endpoint:** `POST /api/dns/import`

```bash
curl -X POST http://localhost:8080/api/dns/import \
  -H "Content-Type: application/json" \
  -d '{
    "zone_content": "$TTL 3600\n@ IN SOA ns1.example.com. admin.example.com. (...)"
  }'
```

---

### Webhook Yönetimi

#### 1. Webhook Kaydet

**Endpoint:** `POST /api/webhooks/register`

```bash
curl -X POST http://localhost:8080/api/webhooks/register \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com/webhook",
    "events": ["subdomain.created", "subdomain.deleted"],
    "secret": "my-webhook-secret"
  }'
```

---

#### 2. Event Listesi

| Event | Açıklama |
|-------|----------|
| `subdomain.created` | Yeni subdomain oluşturuldu |
| `subdomain.deleted` | Subdomain silindi |
| `subdomain.updated` | Subdomain güncellendi |
| `node.registered` | Yeni node kaydedildi |
| `node.unregistered` | Node silindi |
| `security.rate_limit` | Rate limit aşıldı |
| `security.auth_failed` | Kimlik doğrulama başarısız |
| `dns.exported` | DNS export tamamlandı |
| `config.changed` | Konfigürasyon değişti |

---

### Health Check

#### 1. Temel Health Check

**Endpoint:** `GET /health`

```bash
curl http://localhost:8080/health
```

**Response:**
```json
{
  "status": "ok",
  "uptime": 3600.5,
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

---

#### 2. Readiness Check

**Endpoint:** `GET /ready`

```bash
curl http://localhost:8080/ready
```

**Response:**
```json
{
  "status": "connected",
  "version": "27.0.0"
}
```

---

## 🌐 Protokoller

### PTTP (Port 2600 - TCP)

**Protocol Text Transfer Protocol** - Domain doğrulama ve sorgulama protokolü.

#### Mesaj Formatı

```
PTTP:260:{type}:{session}:{payload}
```

| Param | Açıklama |
|-------|----------|
| `260` | Protokol versiyonu |
| `{type}` | Mesaj tipi (1-8) |
| `{session}` | Oturum ID |
| `{payload}` | Veri |

#### Mesaj Tipleri

| Tip | Adı | Açıklama | Payload Format |
|-----|-----|----------|----------------|
| 1 | QUERY | Sorgu | `path\|queryType` |
| 2 | RESPONSE | Yanıt | `OK:data` veya `ERR:reason` |
| 3 | REGISTER | Kayıt | `path\|owner\|ports` |
| 4 | UNREGISTER | Silme | `path` |
| 5 | SYNC | Senkronizasyon | Boş |
| 6 | HEARTBEAT | Canlılık | `path` |
| 7 | ERROR | Hata | `error_code:details` |
| 8 | BROADCAST | Yayın | `message` |

#### Test Komutları

```bash
# Domain sorgula
echo "PTTP:260:1:session123:teknoloji" | nc 127.0.0.1 2600

# Domain kaydet
echo "PTTP:260:3:session123:yeni.domain|owner-name|8080,3000" | nc 127.0.0.1 2600

# Node senkronizasyonu
echo "PTTP:260:5:session123:" | nc 127.0.0.1 2600

# Canlılık kontrolü
echo "PTTP:260:6:session123:teknoloji" | nc 127.0.0.1 2600
```

---

### ZRRPS (Port 2601 - UDP)

**Zero Round Robin Ping System** - Basit ping/pong protokolü.

#### Mesaj Formatı

```
ZRRPS-PING:{message}
ZRRPS-PONG:{response}
```

#### Test Komutu

```bash
echo "ZRRPS-PING:test" | nc -u 127.0.0.1 2601
```

**Beklenen Yanıt:**
```
ZRRPS-PONG:OK
```

---

### PHTTPS (Port 2602 - TLS)

**Protocol HTTPS** - TLS şifreli güvenli bağlantı.

#### Mesaj Formatı

```
PHTTPS:260:{type}:{session}:{path}
```

---

### P2P Protokolü (Ports 2700-2701)

**Eşler arası senkronizasyon ve keşif.**

#### TCP (2700)

```
P2P:1:{nodeId}:{type}:{payload}
```

#### UDP (2701)

Peer keşfi ve broadcast mesajları.

---

## 💾 Veritabanı Yapısı

### JSON DB Formatı

`db/subdomains.json`:

```json
{
  "domain.com": {
    "owner": "root",
    "allowed_ports": [8080],
    "children": {
      "teknoloji": {
        "owner": "tech",
        "allowed_ports": [8080],
        "children": {
          "yazilim": {
            "owner": "soft",
            "allowed_ports": [8080],
            "children": {
              "python": {
                "owner": "python-dev",
                "allowed_ports": [8080],
                "children": {}
              }
            }
          }
        }
      }
    }
  }
}
```

### MongoDB Schema

**Subdomain Collection:**

```javascript
{
  _id: ObjectId,
  name: String,              // Subdomain adı
  parent: ObjectId,          // Parent subdomain ID
  path: String,              // Tam path (örn: "python.yazilim.teknoloji")
  depth: Number,             // Derinlik (1-6)
  owner: String,             // Sahip
  allowed_ports: [Number],   // İzinli portlar
  metadata: Map,            // Ek bilgiler
  protocol: {
    pttp: Boolean,
    zrrps: Boolean,
    phttps: Boolean
  },
  status: String,           // active, inactive, suspended
  created_at: Date,
  updated_at: Date
}
```

---

## 🔒 Güvenlik

### Rate Limiting

```env
RATE_WINDOW=60000    # Pencere (ms)
RATE_MAX=100        # Maksimum istek
```

### Security Headers

Helmet.js ile otomatik eklenen header'lar:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: geolocation=(), microphone=()`

### Input Validation

| Alan | Kurallar |
|------|----------|
| Domain | Max 253 karakter, RFC 1123 uyumlu |
| Port | 1-65535 arası |
| Subdomain path | Max 6 derinlik, her segment max 63 karakter |
| Owner | Max 100 karakter |
| Message | Max 4096 karakter |

### CORS Yapılandırması

```env
CORS_ORIGINS=http://localhost:3000,http://localhost:8080,https://example.com
```

---

## 🐳 Deployment

### Docker Compose

```yaml
version: '3.8'
services:
  domainplus:
    build: .
    ports:
      - "2600:2600"      # PTTP
      - "2601:2601/udp"  # ZRRPS
      - "2602:2602"      # PHTTPS
      - "8080:8080"      # HTTP
    env_file: .env
    depends_on:
      - redis
      - mongo
    volumes:
      - ./db:/app/db

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  mongo:
    image: mongo:7
    ports:
      - "27017:27017"
    volumes:
      - mongo_data:/data/db

volumes:
  mongo_data:
```

### Kubernetes

**Namespace:**
```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: domain-plus
```

**Deployment:**
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: domain-plus
  namespace: domain-plus
spec:
  replicas: 3
  selector:
    matchLabels:
      app: domain-plus
  template:
    metadata:
      labels:
        app: domain-plus
    spec:
      containers:
      - name: domain-plus
        image: domain-plus:latest
        ports:
        - containerPort: 8080
        - containerPort: 2600
        - containerPort: 2601
        - containerPort: 2602
        env:
        - name: NODE_ENV
          value: "production"
        - name: PORT
          value: "8080"
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
```

---

## 📊 Monitoring

### Prometheus Metrics

**Endpoint:** `/metrics`

Otomatik toplanan metrics:
- `http_requests_total` - Toplam HTTP istekleri
- `http_request_duration_seconds` - İstek süresi
- `subdomain_total` - Toplam subdomain sayısı
- `active_connections` - Aktif bağlantılar
- `rate_limit_hits_total` - Rate limit aşımları

### Health Check

```bash
# Temel
curl http://localhost:8080/health

# Readiness
curl http://localhost:8080/ready

# Prometheus metrics
curl http://localhost:8080/metrics
```

---

## 🛠️ Geliştirme

### Proje Yapısı

```bash
# Kod stilini kontrol et
npm run lint

# Testleri çalıştır
npm test

# Build
npm run build

# Development
npm run dev
```

### Ekstra Paketler

```bash
# Linting
npm install --save-dev eslint prettier

# Testing
npm install --save-dev jest supertest

# Documentation
npm install --save-dev jsdoc swagger-ui-express
```

---

## 🧪 Test

### Manuel Test

```bash
# 1. Sunucuyu başlat
npm run dev

# 2. Health check
curl http://localhost:8080/health

# 3. Subdomain test
curl http://localhost:8080/teknoloji

# 4. API test
curl http://localhost:8080/api/domains/list

# 5. PTTP test
echo "PTTP:260:1:session123:teknoloji" | nc 127.0.0.1 2600

# 6. ZRRPS test
echo "ZRRPS-PING:test" | nc -u 127.0.0.1 2601
```

### Browser Test

```
http://localhost:8080
http://teknoloji.localhost:8080
http://yazilim.teknoloji.localhost:8080
http://python.yazilim.teknoloji.localhost:8080
```

---

## 🤝 Katkıda Bulunma

1. Fork yapın
2. Feature branch oluşturun (`git checkout -b feature/amazing-feature`)
3. Commit yapın (`git commit -m 'Add amazing feature'`)
4. Push yapın (`git push origin feature/amazing-feature`)
5. Pull Request açın

---

## 📄 Lisans

Bu proje MIT Lisansı altında lisanslanmıştır. Detaylar için [LICENSE](LICENSE) dosyasına bakın.

---

## 📞 Destek

- **Issues**: [GitHub Issues](https://github.com/yourusername/domain-plus/issues)
- **Documentation**: [Wiki](https://github.com/yourusername/domain-plus/wiki)
- **Discussion**: [GitHub Discussions](https://github.com/yourusername/domain-plus/discussions)

---

**Made with ❤️ for the developer community**
