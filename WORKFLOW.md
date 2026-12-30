# Loopcade SDK & Kit

[Türkçe](#tek-depo-plani) · [English](#one-repository-plan) · [SDK](SDK.md) · [Kit](START.md) · [Roadmap](ROADMAP.md)

<a id="tek-depo-plani"></a>
## Tek depo planı

Geliştiriciye veya ajana [kit dalını](https://github.com/Zeatrex01/loopcade-sdk/tree/kit) gönder. Depoyu dal belirtmeden klonlarsan GitHub varsayılan dalı açar. Güncel Kit kaynaklarını ayrı bir klasöre almak için şu komutu kullan.

```sh
git clone --single-branch --branch kit https://github.com/Zeatrex01/loopcade-sdk.git loopcade-kit
```

| Başlangıç | İlk adım | Beklenen sonuç |
| --- | --- | --- |
| Çalışan oyun veya oynanabilen prototip | [SDK bağlantısını](README.md#add-the-sdk-to-a-game-you-already-have) bir kopyada kontrol et. Mevcut SDK sürümünü ve oyun kimliğini tespit et. | Oyunun kendi motoru, girdileri ve kayıtları korunur. SDK bir kez yüklenir. |
| Fikir veya çalışmayan taslak | [Türkçe başlangıcı](BASLA.md) izle. Yeni klasörde örneği aç ve ilk turu oyna. Kullanılabilir taslak dosyalarını seçerek taşı. | Oyun kodu `src/game/` içinde, ortak 2D motoru `src/engine/` içinde kalır. |
| Belirsiz proje | Önce mevcut giriş dosyasını, sahneleri ve kayıtları incele. Taşıma kararı belirsizse geliştiriciye sor. | Şablon mevcut projenin üzerine yazılmaz. |

Loopcade’e gönderilen her iki paket türünde de resmî SDK bulunur. Oyun geliştirirken testler ve raporlar isteğe bağlıdır. Kit kurulumu, oyunu yayımlama yetkisi vermez.

### Bakım ve sürüm planı

1. **Kaynak.** SDK için kararlı `vX.Y.Z` etiketini kullan. Kit ve Engine geliştirmesini `kit` üzerinden yürüt. Kit değişikliklerini kısa ömürlü dallarda hazırla ve PR hedefini `kit` seç. Aynı düzeltmeyi iki dalda ayrı ayrı geliştirme.
2. **SDK güncellemesi.** Yeni SDK çıktığında Kit için ayrı bir uyumluluk PR’ı aç. Sürüm numarasını, SDK dosyasını, doğrulama kurallarını ve entegrasyon örneklerini birlikte gözden geçir. Dosyayı kararlı SDK etiketiyle bayt düzeyinde karşılaştır. Dalları topluca birleştirme.
3. **Doğrulama.** Bakım ekibi hazır bir oyunun kopyasında başlatma, duraklatma ve kayıt yüklemeyi, Kit örneğinde ilk turu, web ve çevrimdışı derlemeleri kontrol eder. Ölçülmeyen cihazlar sürüm notlarında açık kalır. Bu kontroller geliştiricinin oyununu çalıştırma şartı değildir.
4. **Dağıtım.** Sonraki Kit sürümlerine `kit-vX.Y.Z` veya `kit-vX.Y.Z-beta.N` etiketi ver. SDK sürümünü ayrıca yaz. Eski etiketleri ve ZIP dosyalarını koru. Eski ve yeni indirmelerin SHA-256 değerlerini kendi yayın kayıtlarıyla karşılaştır.
5. **Değerlendirme.** İki Kit sürümü sonunda yanlış dala açılan PR’ları, eksik SDK güncellemelerini ve tekrarlanan düzeltmeleri say. Sorun tekrarlanırsa önce otomatik uyumluluk kontrolünü iyileştir. Bağımsız bakım, farklı erişim yetkileri veya sürekli çakışan yayınlar gerekiyorsa ayrı depoyu değerlendir.

<a id="one-repository-plan"></a>
## One repository plan

Share the [kit branch](https://github.com/Zeatrex01/loopcade-sdk/tree/kit) with an agent or clone it with the command above. A plain clone opens the default branch.

- **Existing game or playable prototype.** Inspect a copy. Follow the [SDK integration steps](README.md#add-the-sdk-to-a-game-you-already-have). Keep the game's engine, input, ID and saves. Load the SDK once.
- **New idea.** Follow the [Kit quick start](README.md#five-minute-start) in a fresh folder. Use the 2D engine in `src/engine/` and edit `src/game/`. If a prototype is incomplete, inspect it before moving any files.
- **Maintainers.** Target Kit and Engine PRs at `kit`. Pin the official SDK from a stable `vX.Y.Z` tag. Review new SDK files, upload rules, examples and version metadata in one compatibility PR. Compare the SDK bytes, exercise an existing game copy and build the sample for web and offline. These checks are optional for game authors.
- **Releases.** Use `kit-vX.Y.Z` or `kit-vX.Y.Z-beta.N` for future Kit releases. Keep old tags and assets available. Verify each download against its own checksum. After two Kit releases, review misdirected PRs, missed SDK updates and duplicate fixes before considering a split.

## Compatibility

Public Beta 2 uses the unchanged SDK 1.5.0 and keeps the `guide.24` compatibility ID.

| Kit | SDK | Distribution | Published source |
| --- | --- | --- | --- |
| Public Beta 1 | [1.5.0](https://github.com/Zeatrex01/loopcade-sdk/tree/v1.5.0) | `guide.24` | [Original ZIP](https://github.com/Zeatrex01/loopcade-sdk/releases/download/guide.24-public-beta.1/Loopcade-Kit-guide.24-public-beta.1.zip) |
| Public Beta 2 | [1.5.0](https://github.com/Zeatrex01/loopcade-sdk/tree/v1.5.0) | `guide.24` | [ZIP](https://github.com/Zeatrex01/loopcade-sdk/releases/download/kit-v1.5.0-beta.2/Loopcade-Kit-1.5.0-beta.2.zip) |
