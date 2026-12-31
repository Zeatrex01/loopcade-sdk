# Loopcade Kit

Public Beta 2 · SDK 1.5.0

[Türkçe başlangıç](BASLA.md) · [English quick start](README.md) · [HTML](roadmap.html)

## Yol haritası · Oyununu kendi araçlarınla kur

Kit, geliştiriciye ve kodlama ajanına başlangıç örneği, modüler 2D motor ve isteğe bağlı kontroller sunar. Oyunun kuralları, çizimleri ve kayıtları senin projen içinde kalır.

**Yerelde geliştir ve oyna. Kontroller ve raporlar isteğe bağlıdır.**

### Açık Beta 2 · İki başlangıç yolu

- **Çalışan oyun veya prototip** — Bir kopyada SDK bağlantısını kontrol et. Motoru, kontrolleri, oyun kimliğini ve kayıt anahtarlarını koru. Mimari inceleme kaynakları değiştirmeden okur.
- **Fikir veya erken taslak** — Önce eldeki dosyaları incele. Yeni klasörde Pati Kaç örneğini çalıştır. Kit’in 12 modülünden ihtiyacın olanları seç. Oyunun kurallarını ortak motordan ayrı tut.
- **Yerel araçlar** — Web ve çevrimdışı paket oluşturabilirsin. Skor, yeniden başlatma, duraklatma, kare süresi, görseller ve Android USB denemelerini ihtiyacına göre seç.
- **Engine · Dokunma ve sahneler** — Dokunuşları bağımsız izle. Sahne değiştiğinde dinleyicileri kaldır.
- **Görsel ve animasyon** — Artbench ile yerel katalogda ara, Keyframe ile iskeleti veya hazır kare dizisini oynat. Spine Toolbox ile kaybolan kemik ve klipleri kontrol et. Bu araçlar oyun derlemesine kendiliğinden eklenmez.
- **Oyun Koruması · Yerel kayıt** — Paketin ve dosyalarının SHA-256 özetlerini kaydet. Önceki sürümleri ve varsa geliştiricinin yayın beyanını ekle. Bir özet tek başına telif sahipliğini kanıtlamaz.

### Öncelik 1 · Oyun uyumluluğu

- **Cihaz desteği** — Dokunma, ekran dönüşü ve duraklatma sonrası devam desteğini iyileştir.
- **Animasyon** — Farklı ekran yenileme hızlarında hareket ve temas zamanlamasını koru.

### Öncelik 2 · Aynı altyapıyı farklı oyunlarda kullan

- **Kit · Modül kurulumu** — Ajan seçilen modülleri ve sürümlerini yeni bir klasöre kurabilsin. Örneğin kimliği, görselleri ve kayıtları taşınmasın. Aynı kurulum ağsız oynanabilen bir paket de üretsin.

### Nerede takıldın?

Kullandığın Kit sürümünü ve oyununu geliştirirken ihtiyaç duyduğun özelliği paylaş.

_Bu plan geri bildirimle değişebilir. Siteye ait özellikler bu paketin parçası değildir._

## Roadmap · Build a game with your own tools

The Kit gives developers and coding agents a sample, a modular 2D engine and optional checks. Game rules, artwork and saves stay in your project.

**Build and play locally. Checks and reports are optional.**

### Public Beta 2 · Two starting points

- **Working game or prototype** — Check the SDK integration on a copy. Preserve the engine, controls, game ID and save keys. The architecture review reads source files without changing them.
- **Idea or early draft** — Inspect any existing files first. Run the Pati Kaç sample in a fresh folder. Pick the modules you need from the 12 available. Keep game rules separate from shared engine code.
- **Local tools** — Build web and offline packages. Choose the checks you need for score submission, pause, frame timing, artwork and Android over USB.
- **Engine · Input and scenes** — Track independent touches and release listeners when changing scenes.
- **Art and animation** — Search a local Artbench catalog, play a Keyframe skeleton or frame strip, and compare bones and clips with Spine Toolbox. The game build never adds these tools automatically.
- **Game protection · Local record** — Record package and file SHA-256 digests. Include selected prior versions and an optional publication statement. Digests alone cannot establish ownership.

### Priority 1 · Game compatibility

- **Target devices** — Improve touch input, screen rotation and recovery after a pause.
- **Animation** — Keep movement and contact timing consistent at different refresh rates.

### Priority 2 · Reuse the same modules across games

- **Kit · Module setup** — Let an agent install selected, pinned modules into a fresh folder. Leave sample IDs, artwork and saves behind. Verify that the same setup produces a playable offline build.

### Where did you get stuck?

Tell us which Kit version you use and what would help you build your game.

_Feedback may change these priorities. Website features are outside this package._
