# Katkıda Bulunma

## Geliştirme Ortamı

### Gereksinimler
- Node.js v18+
- npm v9+
- MongoDB (opsiyonel)
- Redis (opsiyonel)

### Kurulum

```bash
# Projeyi klonlayın
git clone https://github.com/Ahmet-Eren-TR/Domain-.git
cd Domain-

# Bağımlılıkları yükleyin
npm install

# Geliştirme modunda çalıştırın
npm run dev
```

## Kod Standartları

### Linting
```bash
# Kod analizi
npm run lint

# Otomatik düzeltme
npm run lint:fix
```

### Commit Mesajları
```
feat: yeni özellik
fix: hata düzeltmesi
docs: dokümantasyon
style: kod formatı
refactor: yeniden yapılandırma
test: test ekleme
chore: bakım
```

## Pull Request

1. Fork yapın
2. Feature branch oluşturun: `git checkout -b feature/ozellik`
3. Değişikliklerinizi yapın
4. Lint kontrolü yapın: `npm run lint`
5. Commit yapın: `git commit -m 'feat: açıklama'`
6. Push yapın: `git push origin feature/ozellik`
7. Pull Request açın

## Test

```bash
npm test
```

## Sorunlar

Sorun bulduysanız [Issue](https://github.com/Ahmet-Eren-TR/Domain-/issues) açın.
