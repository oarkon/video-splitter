# Video Splitter (MP4 Bölme)

Tarayıcı içinde **%100 yerel** çalışan, videolarınızı internete yüklemeden hızlıca 2 parçaya bölen web uygulaması.

## Özellikler

- **Gizli ve Yerel:** FFmpeg WebAssembly (`@ffmpeg/ffmpeg` + `@ffmpeg/core`) doğrudan tarayıcınızda çalışır; dosya sunucuya yüklenmez.
- **Hızlı & Kayıpsız Mod:** `-c copy` ile yeniden kodlama yapmadan saniyeler içinde 2 parçaya böler.
- **Tam Kare Hassasiyeti Modu:** Seçilen tam saniye/milisaniyeden `libx264` + `aac` ile yeniden kodlayarak keser.
- **Görsel Zaman Çizelgesi:** Video önizleme, ileri/geri adım butonları, tam ortadan (%50) veya oynatılan andan bölme.
- **Anlık Önizleme & İndirme:** Her iki parçayı ayrı ayrı oynatıp kontrol edebilir, tek tek veya birlikte indirebilirsiniz.

## Kurulum ve Çalıştırma

Gereksinim: [Node.js](https://nodejs.org/) (v18+)

```bash
npm install
npm start
```

Windows'ta kurulum sonrasında [Baslat.bat](Baslat.bat) dosyasına çift tıklayarak da başlatabilirsiniz. Uygulama varsayılan olarak `http://127.0.0.1:4173` adresinde açılır.
