# Loopcade Kit

Public Beta 2 · SDK 1.5.0

[Türkçe başlangıç](BASLA.md) · [English quick start](README.md) · [HTML](roadmap.html)

## Yol haritası · Oyununu kendi araçlarınla kur

Kit, geliştiriciye ve kodlama ajanına başlangıç örneği, modüler 2D motor ve isteğe bağlı kontroller sunar. Oyunun kuralları, çizimleri ve kayıtları senin projen içinde kalır.

**Kit yol gösterir ve uyarır. Testler, puanlar ve raporlar oyunu başlatmanın veya paketlemenin ön koşulu olmaz. Studio, sahne editörü ve animasyon editörü kapsam dışıdır.**

### Açık Beta 2 · İki başlangıç yolu

- **Çalışan oyun veya prototip** — Bir kopyada SDK 1.5.0 bağlantısını kontrol et. Motoru, kontrolleri, oyun kimliğini ve kayıt anahtarlarını koru. Mimari inceleme kaynakları değiştirmeden okur.
- **Fikir veya erken taslak** — Önce eldeki dosyaları incele. Yeni klasörde Pati Kaç örneğini çalıştır. Kit’in 12 modülünden ihtiyacın olanları seç. Oyunun kurallarını ortak motordan ayrı tut.
- **Yerel araçlar** — Web ve çevrimdışı paket oluşturabilirsin. Skor, yeniden başlatma, duraklatma, kare süresi, görseller ve Android USB denemelerini ihtiyacına göre seç.
- **Engine · Dokunma ve sahneler** — İki parmağı bağımsız izle. Sahne değişiminde eski dinleyicileri ve alt nesneleri bırak. Tarayıcı testleri iptal, duraklatma ve 20 yeniden başlatmayı kapsar.
- **Görsel ve animasyon** — Artbench ile yerel katalogda ara, Keyframe ile iskeleti veya hazır kare dizisini oynat. Spine Toolbox ile kaybolan kemik ve klipleri kontrol et. Bu araçlar oyun derlemesine kendiliğinden eklenmez.
- **Oyun Koruması · Yerel kayıt** — Paketin ve dosyalarının SHA-256 özetlerini kaydet. Önceki sürümleri ve varsa geliştiricinin yayın beyanını ekle. Bir özet tek başına telif sahipliğini kanıtlamaz.

### Öncelik 1 · Gerçek cihazda doğrulama

- **Önceki telefon denemesi** — Galaxy S9’da önceki sürümün önceden indirilen Pati Kaç kopyası uçak modunda yeniden açıldı. Bu sürümde rekor ve ayarlar sayfa yenilendiğinde sıfırlanır. Yeni paketi cihazda ayrıca dene.
- **Animasyon ve temas** — Aynı hareketin iskelet ve kare dizisi sürümlerini karşılaştır. 30, 60 ve 120 Hz’de ayak konumunu, tek vuruşu ve duraklatmayı kontrol et. İndirme boyutunu ve kare sürelerini ölç.
- **Uzun oturum** — Android ve iPhone’da iki parmak, ekran dönüşü, arka plandan dönüş ve ağsız açılışı dene. İlk ve son dakika kare sürelerini ve ölçülebilen cihaz sıcaklığını kaydet.
- **Kit · SDK uyumu** — Yerel dosya doğrulamasını kararlı SDK etiketiyle otomatik karşılaştırmaya genişlet. Fark varsa bakım ekibine bildir. Oyun dosyalarını kendiliğinden değiştirme.

### Öncelik 2 · Aynı altyapıyı farklı oyunlarda kullan

- **Kit · Modül kurulumu** — Ajan seçilen modülleri ve sürümlerini yeni bir klasöre kurabilsin. Örneğin kimliği, görselleri ve kayıtları taşınmasın. Aynı kurulum ağsız oynanabilen bir paket de üretsin.
- **Kit · İki oyunla doğrulama** — Bir bulmaca ve bir aksiyon oyununun kopyasında değişen dosyaları, yanlış uyarıları ve skor akışını karşılaştır. Yeni bir geliştirici örneği kurup tek kuralı yardımsız değiştirebilmeli.
- **Oyun Koruması · Geliştirici paneli** — Yayın sırasında sürüm kaydı oluşturmayı, doğrulanmış yükleme ve yayın tarihlerini, sürüm geçmişini, indirilebilir raporu ve izinsiz kopya bildirimini değerlendir.
- **Dağıtım seçenekleri** — Sürüme özel filigranı, kod küçültmeyi ve karmaşıklaştırmayı yalnızca dağıtım kopyalarında karşılaştır. Alan adı ve çevrimdışı izinleri oyun bazında değerlendir. Oyuncuları izleme veya sürekli bağlantı isteme. Resmî skor ve başarımların sunucu doğrulamasını ayrıca incele.
- **Ayrı site çalışması** — İndirme ve kılavuzdaki sürümü ve ZIP dosyasının SHA-256 değerini eşleştir. Cihazda kalan 5, 15 ve 30 dakikalık senaryo denemeleri site planındadır. Kararlı sürümü kurulum, skor ve cihaz kanıtlarıyla değerlendir.

### Nerede takıldın?

Geri bildirim için Kit sürümünü, cihazını, denediğin adımı ve beklediğin sonucu yazman yeterli. Kayıtlarını, kişisel bilgilerini ve erişim kodlarını paylaşma.

_Bu plan geri bildirimle değişebilir. Siteye ait özellikler bu paketin parçası değildir._

## Roadmap · Build a game with your own tools

The Kit gives developers and coding agents a sample, a modular 2D engine and optional checks. Game rules, artwork and saves stay in your project.

**The Kit offers guidance and warnings. Running and packaging a game require no tests, scores or reports. Studio, scene editors and animation editors are outside this scope.**

### Public Beta 2 · Two starting points

- **Working game or prototype** — Check the SDK 1.5.0 integration on a copy. Preserve the engine, controls, game ID and save keys. The architecture review reads source files without changing them.
- **Idea or early draft** — Inspect any existing files first. Run the Pati Kaç sample in a fresh folder. Pick the modules you need from the 12 available. Keep game rules separate from shared engine code.
- **Local tools** — Build web and offline packages. Choose the checks you need for score submission, pause, frame timing, artwork and Android over USB.
- **Engine · Input and scenes** — Track two fingers independently. Release listeners and children on scene changes. Browser tests cover cancellations, pauses and 20 restarts.
- **Art and animation** — Search a local Artbench catalog, play a Keyframe skeleton or frame strip, and compare bones and clips with Spine Toolbox. The game build never adds these tools automatically.
- **Game protection · Local record** — Record package and file SHA-256 digests. Include selected prior versions and an optional publication statement. Digests alone cannot establish ownership.

### Priority 1 · Test on real devices

- **Earlier device run** — On a Galaxy S9, a previously downloaded build of the sample reopened in airplane mode in airplane mode. Test this build separately. Scores and settings reset on reload.
- **Animation and contact** — Compare a skeleton and a baked strip of the same move. Check foot placement, single hits and pause at 30, 60 and 120 Hz. Measure transfer size and frame times.
- **Long sessions** — Check two fingers, rotation, resume and offline startup on Android and iPhone. Compare the first and last minute of frame times and record device temperature when available.
- **Kit · SDK compatibility** — Extend the local integrity check to compare against the stable SDK tag automatically. Notify maintainers of differences. Leave game files untouched.

### Priority 2 · Reuse the same modules across games

- **Kit · Module setup** — Let an agent install selected, pinned modules into a fresh folder. Leave sample IDs, artwork and saves behind. Verify that the same setup produces a playable offline build.
- **Kit · Two game trials** — Compare changed files, misleading warnings and score reporting on copies of a puzzle game and an action game. A new developer should be able to install the sample and change a rule unaided.
- **Game protection · Developer panel** — Evaluate automatic records at release, verified upload and publication dates, version history, downloadable reports and a way to report unauthorized copies.
- **Distribution options** — Compare release-specific watermarks, minification and obfuscation on distribution copies only. Consider domain and offline preferences per game. Preserve offline play without tracking players. Assess server verification of official scores and achievements separately.
- **Separate website work** — Match the download version and ZIP checksum to the guide. The website plan includes 5, 15 and 30 minute scenarios with on-device results. Review installation, scoring and device evidence before a stable release.

### Where did you get stuck?

Share your Kit version, device, the step you tried and the expected result. Keep saves, personal information and access codes private.

_Feedback may change these priorities. Website features are outside this package._
