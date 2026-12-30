# Loopcade Kit · Türkçe başlangıç

**Beta 2 yayın adayı 2 · SDK 1.5.0**

Örnek web oyunu tur başına bir skor gönderir. Rekor ve ayarlar yalnızca sayfa açıkken bellekte kalır. Yenileyince sıfırlanır. Mevcut oyunların verilerine dokunma.

[Hazır oyuna SDK](#oyunum-zaten-var) · [Yeni oyuna Kit ve 2D Engine](#fikrim-var-ilk-turu-nasıl-oynarım) · [Ajan ve dal planı](WORKFLOW.md#tek-depo-plani)

Bu dosyalar deneme sürümüdür. [Beta 1 indirme bağlantısı](WORKFLOW.md#compatibility) korunuyor.

Ajana [kit dalının bağlantısını](https://github.com/Zeatrex01/loopcade-sdk/tree/kit) ver. Oynanabilen bir prototip varsa kendi motorunu koruyarak başla. Her iki yolda da Loopcade bağlantısını SDK sağlar.

[English](README.md) · [Yol haritası](ROADMAP.md) · [Tarayıcıda aç](roadmap.html)

## Fikrim var, ilk turu nasıl oynarım?

Node.js 22.15 veya üzeriyle beta ZIP’ini yeni bir klasöre aç. Terminali `package.json` dosyasının olduğu klasörde aç. İlk kurulum için internet gerekir.

```sh
npm ci
npm run dev
```

Terminalde çıkan yerel adresi aç. Pati Kaç’ı başlatmak için ekrana dokun. Balık toplamak için sağa veya sola dokunarak şerit değiştir. Klavyede yön tuşlarını kullanabilirsin. Bir kutuya çarpınca sonuç ekranında yeniden başlatmayı dene.

İlk değişiklik için `src/game/config.ts` içinde `startSpeed` değerini 420’den 320’ye indir. Yeni bir turda hızı karşılaştır. Oyunun kuralları `src/game/`, ortak 2D parçaları `src/engine/` altında. Kendi oyununa geçerken örnek kimliğini, görselleri ve oyun bilgilerini değiştir.

## Oyunum zaten var

1. Oyunun bir kopyasını al. Kit’i ayrı bir klasöre aç. Şablonu oyunun üzerine kopyalama.
2. Mevcut motoru, kontrolleri, oyun kimliğini ve kayıt anahtarlarını koru. SDK bağlantısı için [örneği](README.md#add-the-sdk-to-a-game-you-already-have) ve [SDK kılavuzunu](SDK.md) kullan.
3. İstersen Kit klasöründe `npm ci` ardından `npm run architecture -- --src "../oyunum/src"` çalıştır. Bu araç JavaScript ve TypeScript kaynaklarını okur. Oyunu çalıştırmaz, değiştirmez veya puanlamaz.
4. Eski bir kaydı ve yeni bir turu kopya üzerinde dene. Daha eski bir SDK kullanıyorsan [geçiş notlarına](SDK.md) bak.

## Paket almak

| İhtiyaç | Komut | Çıktı |
| --- | --- | --- |
| Web | `npm run build` | `dist/` |
| Çevrimdışı | `npm run build:offline` | `dist-offline/` |
| Paylaşılan kitaplıkları yerel pakete katmak | `npm run build:standalone` | `dist/` |

Yalnız seçtiğin çıktı klasörünün içini sıkıştır. `index.html` ve `loopcade.json` ZIP’in kökünde olmalı. Kaynak deposunu veya bu beta ZIP’ini oyun olarak yükleme. Siteye yükleme ve inceleme için ayrı yetki gerekir.

## İsteğe bağlı kontroller

- [Animasyon ve görsel araçları](ART.md) ile yerel katalogda ara, iskeletleri karşılaştır veya hazır kare dizilerini oynat.
- [Oyun Koruması](PROTECTION.md) için `npm run protection -- dist --save web-1` ile paket ve dosya özetlerini yerel bir rapora kaydet. Raporu oyuna ekleme.
- `npm run rules` yerel paket kurallarını gösterir. `npm run check` web paketini kontrol eder.
- Örnek oyunu tarayıcıda sınamak için önce `npx playwright install chromium`, ardından `npm run test:game` çalıştır. `npm run insights` yerel sonuçları özetler. Atlanan test, başarı sayılmaz.
- Android için [USB kılavuzunu](DEVICE.md) izle. Tarayıcı benzetimi fiziksel telefon ölçümü yerine geçmez.
- Kendi oyununa geçerken [senaryoları](SCENARIOS.md) ve [ilk eylemi](QA.md) oyununa uyarla. Geri bildirimde sürümü (dağıtım kodu `guide.24`), cihazı ve sorunu tekrarlama adımını yaz. Kişisel bilgilerini ve kayıt dosyalarını paylaşma.

Kit’in önerileri, testleri ve raporları isteğe bağlıdır. Kodun veya oyunun ihtiyaç duyduğu bir görselin derlenememesi yine düzeltilmelidir. Sitenin yükleme kuralları geçerlidir.

## Örnek görseller

Pati Kaç çizimleri, kapak ve üç ekran görüntüsü [MIT lisansı](LICENSE) kapsamındadır. Kullanırken telif ve lisans metnini koru. Loopcade adı ve logosu bu izne dahil değildir. [Görsel listesi ve kaynaklar](MEDIA.md).
