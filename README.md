# RASTGEL — görüntülü rastgele eşleşme MVP

## Yerel çalıştırma
- Node.js 20 veya üzerini kur.
- `npm install`
- `npm run dev`
- Tarayıcıda `http://localhost:5173` aç.

## Render
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Health check path: `/health`

## Önemli sınırlar
Bu ilk MVP'dir. Eşleşme kuyruğu sunucu belleğindedir. Üretim öncesi TURN, rate limit, kalıcı moderasyon, yaş doğrulama, gizlilik metinleri, abuse önleme ve güvenlik testleri eklenmelidir. Filtreler demo arayüzüdür; ödeme/abonelik henüz uygulanmamıştır. 18+ tasarımına rağmen yaş doğrulaması henüz yoktur.
