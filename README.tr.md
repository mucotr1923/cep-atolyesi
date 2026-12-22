[English](README.md)

# Cep Atölyesi

Cep Atölyesi (İngilizcesi: Pocket Workshop), fotoğrafları sıkıştırmak, boyutlandırmak, kırpmak ve dönüştürmek; birden fazla fotoğrafı tek PDF ya da ZIP dosyası yapmak için mobil öncelikli bir web uygulamasıdır. Tüm işlemler tamamen tarayıcınızda, cihazınızda çalışır: fotoğraflarınız hiçbir sunucuya gönderilmez.

## Canlı site

<https://mucotr1923.github.io/cep-atolyesi/>

## Özellikler

- Kalite kaydırıcısıyla fotoğraf sıkıştırma ve öncesi/sonrası dosya boyutu karşılaştırması.
- En-boy kilidi seçeneği ve tek dokunuşla hazır boyutlarla genişlik ve/veya yükseklik ayarlama.
- Sürükleme tutamaçları, dokunmatik destek, klavye okları ve sabit oranlarla (serbest, 1:1, 4:3, 3:2, 16:9) kırpma.
- JPG, PNG ve WebP arasında dönüştürme (WebP kodlaması, tarayıcının destek verdiği durumlarda kullanılır).
- Birden fazla fotoğraf için toplu işlem; dosya başına durum göstergesi, sıralama denetimleri ve tek tek indirme.
- Tek dokunuşla PDF çıktısı: seçili tüm fotoğraflar, kırpma ve boyutlandırma ayarları uygulanarak tek bir A4 PDF'nin sayfaları olur.
- İşlenmiş tüm fotoğrafları tek dokunuşla ZIP olarak indirme.
- Tamamen iki dilli arayüz (Türkçe ve İngilizce). Uygulama cihaz dilinde açılır, TR/EN düğmesi her zaman görünürdür ve seçiminiz hatırlanır.
- Koyu ve açık tema; ziyaretler arasında hatırlanır.
- Progressive Web App (PWA): ana ekranınıza ekleyebilir, ilk açılıştan sonra internetsiz kullanabilirsiniz.

## Ekran görüntüleri

![Cep Atölyesi mobilde, Türkçe arayüz](screenshots/tr-mobile.png)

![Cep Atölyesi masaüstünde, İngilizce arayüz ve koyu tema](screenshots/en-desktop-dark.png)

## Kurulum

Derleme adımı gerekmez; uygulama düz HTML, CSS ve JavaScript'tir.

Depoyu klonlayıp klasörü herhangi bir statik dosya sunucusuyla servis edin, örneğin:

```bash
git clone https://github.com/mucotr1923/cep-atolyesi.git
cd cep-atolyesi
python3 -m http.server 8000
```

Ardından <http://localhost:8000/> adresini tarayıcınızda açın.

Telefonunuza kurmak için canlı siteyi açın ve "Ana ekrana ekle"yi (ya da tarayıcınız önerirse uygulamadaki kurulum düğmesini) kullanın. İlk ziyaretten sonra uygulama internetsiz de çalışır.

## Gizlilik

Tüm görsel işleme, Canvas API ile cihazınızda yapılır. Dosyalar tarayıcınızdan asla ayrılmaz; uygulamada analiz ya da izleme yoktur.

## Lisans

MIT — bkz. [LICENSE](LICENSE). Birlikte gelen üçüncü taraf kitaplıklar JSZip ve jsPDF kendi lisanslarına sahiptir; ayrıntı için LICENSE dosyasındaki nota bakın.
