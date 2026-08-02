# Changelog

Tüm önemli proje değişiklikleri bu dosyada belgelenir.

## [27.0.0] - 2026-04-11

### Added
- **Zincirleme Subdomain Sistemi**: Maksimum 6 derinlikte iç içe subdomain desteği
- **Dynamic Routing**: Host header'a göre otomatik subdomain routing
- **Page Generator**: Dinamik HTML sayfa üretimi
- **Breadcrumb Navigation**: Kök domain'den en derine kadar navigasyon
- **Real-time DNS Sync**: Subdomain değişikliklerinde otomatik DNS güncelleme
- **JSON DB CRUD**: MongoDB olmadan da çalışabilme
- **Subdomain Router Middleware**: Express.js subdomain desteği

### Features
- Otomatik ikon atama (domain adına göre)
- Owner bilgisi gösterimi
- Port yönetimi
- Alt domain sayısı göstergesi
- API ile subdomain oluşturma/silme/güncelleme

### Protocol
- PTTP (TCP:2600): Domain doğrulama
- ZRRPS (UDP:2601): Ping/pong
- PHTTPS (TLS:2602): Güvenli bağlantı
- P2P (TCP:2700/UDP:2701): Senkronizasyon

## [26.1.0] - Önceki Sürüm

### Initial Release
- Temel subdomain sistemi
- Protokol altyapısı
- MongoDB/Redis entegrasyonu
- Docker & Kubernetes desteği
