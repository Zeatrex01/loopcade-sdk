# Loopcade Kit

guide.24 · public-beta.1 · SDK 1.5.0

[Türkçe başlangıç](BASLA.md) · [English quick start](README.md) · [HTML](roadmap.html)

## Yol haritası · Oyununu kendi araçlarınla kur

Kit, geliştiriciye ve kodlama ajanına başlangıç örneği, modüler 2D motor ve isteğe bağlı kontroller sunar. Oyunun kuralları, çizimleri ve kayıtları senin projen içinde kalır.

**Kit yol gösterir ve uyarır. Testler, puanlar ve raporlar oyunu başlatmanın veya paketlemenin ön koşulu olmaz. Studio, sahne editörü ve animasyon editörü kapsam dışıdır.**

### Bugün · İki başlangıç yolu

- **Çalışan oyun veya prototip** — Bir kopyada SDK 1.5.0 bağlantısını kontrol et. Motoru, kontrolleri, oyun kimliğini ve kayıt anahtarlarını koru. Mimari inceleme kaynakları değiştirmeden okur.
- **Fikir veya erken taslak** — Önce eldeki dosyaları incele. Yeni klasörde Pati Kaç örneğini çalıştır. Kit’in 12 modülünden ihtiyacın olanları seç. Oyunun kurallarını ortak motordan ayrı tut.
- **Yerel araçlar** — Web ve çevrimdışı paket oluşturabilirsin. Kayıt kurtarma, duraklatma, kare süresi, görseller ve Android USB denemelerini ihtiyacına göre seç.
- **Cihaz kanıtı** — Galaxy S9’da Chrome ile yerel oynatıcıya önceden indirilen Pati Kaç uçak modunda yeniden açıldı. Rekor ve tercihler korundu. iOS ve canlı siteden indirme henüz doğrulanmadı.

### Öncelik 1 · Kontrol ve sahne güvenilirliği

- **Engine · Dokunma** — Parmakları ayrı izle. Hareket tuşu basılıyken ikinci parmakla saldırıp bıraktığında hareket sürmeli. Tarayıcı bir dokunuşu iptal ettiğinde yalnız o komut sonlanmalı.
- **Engine · Temizleme** — Silinen alt nesnenin kaynaklarını bir kez serbest bırak. Sahne değişiminde hangi nesnelerin korunacağını tanımla. 20 yeniden başlatmada ses, olay dinleyicisi veya güncelleme sayısı birikmemeli.
- **Kit · Tekrarlanabilir denemeler** — Bu durumları isteğe bağlı testlere ekle. İki parmak, iptal ve yeniden başlatma adımlarını önce tarayıcıda, sonra gerçek Android’de karşılaştır. Testler kapalıyken de oyun açılmalı.
- **Kit · SDK uyumu** — Yerel dosya doğrulamasını kararlı SDK etiketiyle otomatik karşılaştırmaya genişlet. Fark varsa bakım ekibine bildir. Oyun dosyalarını kendiliğinden değiştirme.

### Öncelik 2 · Aynı altyapıyı farklı oyunlarda kullan

- **Kit · Modül kurulumu** — Ajan seçilen modülleri ve sürümlerini yeni bir klasöre kurabilsin. Örneğin kimliği, görselleri ve kayıtları taşınmasın. Aynı kurulum ağsız oynanabilen bir paket de üretsin.
- **Kit · Yerel varlık arama** — İsteğe bağlı Artbench bağlantısını dene. İzin verilen katalogda ad, tür ve kullanım durumuyla ara. Ajan kaynağı ve bilinen lisansı göstersin. Seçilmeyen dosyalar ve yerel yollar pakete girmesin. Katalog olmadan da derleme çalışsın.
- **Engine · Keyframe bağlantısı** — Keyframe’in mevcut web oynatıcısını ve hazır kare dizilerini karşılaştır. Oyun saatini, kare sürelerini ve ayak hizasını koru. Aynı sahnede yükleme boyutunu ve kare sürelerini ölç. Animasyonsuz oyun bu bağımlılığı almasın.
- **Kit · Animasyon denetimi** — İsteğe bağlı olarak iskelet sürümlerini karşılaştır, eksik kemikleri ve klipleri bildir. Telefonda önceden hesaplanmış hareketi özgün hareketle karşılaştır. Özgün dosyayı koru.
- **Engine · Vuruş zamanı** — Kare olaylarını ve vuruş alanlarını birlikte dene. 30, 60 ve 120 kare/sn hızlarında aynı hamle aynı oyun anında tek vuruş üretmeli. Duraklatma fazladan olay üretmemeli.
- **Kit · İki oyunla doğrulama** — Bir bulmaca ve bir aksiyon oyununun kopyasında değişen dosyaları, yanlış uyarıları ve kayıt uyumunu karşılaştır. Yeni bir geliştirici örneği kurup tek kuralı yardımsız değiştirebilmeli.
- **Mobil · Uzun oturum** — Android ve iPhone’da ekran dönüşünü, arka plandan dönüşü ve çevrimdışı açılışı kontrol et. Aynı sahnede ilk ve son dakikanın kare sürelerini karşılaştır.
- **Ayrı site çalışması** — İndirme ve kılavuzdaki sürümü ve ZIP dosyasının SHA-256 değerini eşleştir. Cihazda kalan 5, 15 ve 30 dakikalık senaryo denemeleri site planındadır. Kararlı sürümü kurulum, kayıt ve cihaz kanıtlarıyla değerlendir.

### Nerede takıldın?

Geri bildirim için Kit sürümünü, cihazını, denediğin adımı ve beklediğin sonucu yazman yeterli. Kayıtlarını, kişisel bilgilerini ve erişim kodlarını paylaşma.

_Bu plan geri bildirimle değişebilir. Siteye ait özellikler bu paketin parçası değildir._

## Roadmap · Build a game with your own tools

The Kit gives developers and coding agents a sample, a modular 2D engine and optional checks. Game rules, artwork and saves stay in your project.

**The Kit offers guidance and warnings. Running and packaging a game require no tests, scores or reports. Studio, scene editors and animation editors are outside this scope.**

### Available now · Two starting points

- **Working game or prototype** — Check the SDK 1.5.0 integration on a copy. Preserve the engine, controls, game ID and save keys. The architecture review reads source files without changing them.
- **Idea or early draft** — Inspect any existing files first. Run the Pati Kaç sample in a fresh folder. Pick the modules you need from the 12 available. Keep game rules separate from shared engine code.
- **Local tools** — Build web and offline packages. Choose the checks you need for save recovery, pause, frame timing, artwork and Android over USB.
- **Device evidence** — On a Galaxy S9 in Chrome, a preloaded copy of Pati Kaç reopened in airplane mode in the local player. The high score and preferences persisted. iOS and downloads from the live site remain unverified.

### Priority 1 · Reliable input and scene changes

- **Engine · Touch** — Track each finger independently. Holding movement while tapping and releasing attack should keep movement active. A cancelled touch should end only its own action.
- **Engine · Cleanup** — Release resources exactly once when a child is destroyed. Define what persists across scenes. After 20 restarts, sounds, listeners and update calls should stay at their baseline counts.
- **Kit · Repeatable checks** — Add optional scenarios for two fingers, cancellation and restart. Compare browser results with a physical Android device. The game should also start with all checks disabled.
- **Kit · SDK compatibility** — Extend the local integrity check to compare against the stable SDK tag automatically. Notify maintainers of differences. Leave game files untouched.

### Priority 2 · Reuse the same modules across games

- **Kit · Module setup** — Let an agent install selected, pinned modules into a fresh folder. Leave sample IDs, artwork and saves behind. Verify that the same setup produces a playable offline build.
- **Kit · Local asset search** — Try an optional Artbench connection. Search an authorized catalog by name, type and usage. Show the source and any known license. Keep unselected files and local paths out of the build. Building should work without a catalog.
- **Engine · Keyframe integration** — Compare Keyframe’s existing web playback with pre-rendered sprite sheets. Preserve game time, frame durations and foot anchors. Measure download size and frame times in the same scene. Games without animation should ship neither dependency.
- **Kit · Animation checks** — Offer optional rig comparisons and warnings about missing bones or clips. Compare baked motion against the original on a phone. Preserve the source file.
- **Engine · Hit timing** — Test frame events and hitboxes together. At 30, 60 and 120 FPS, the same move should land one hit at the same simulation time. Pausing should add no events.
- **Kit · Two game trials** — Compare changed files, misleading warnings and save compatibility on copies of a puzzle game and an action game. A new developer should be able to install the sample and change a rule unaided.
- **Mobile · Long sessions** — Check rotation, resume and offline startup on Android and iPhone. Compare frame times in the same scene during the first and last minute.
- **Separate website work** — Match the download version and ZIP checksum to the guide. The website plan includes 5, 15 and 30 minute scenarios with on-device results. Review installation, saves and device evidence before a stable release.

### Where did you get stuck?

Share your Kit version, device, the step you tried and the expected result. Keep saves, personal information and access codes private.

_Feedback may change these priorities. Website features are outside this package._
