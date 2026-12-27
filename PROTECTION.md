# Oyun Koruması · Game protection

[English](#local-version-records) · [Türkçe başlangıç](BASLA.md) · [Yol haritası](ROADMAP.md)

## Yerel sürüm kaydı

Bir oyun paketinin hangi dosyalardan oluştuğunu, o dosyalara dokunmadan kaydet. Bu isteğe bağlı araç sadece bilgisayarında çalışır. Oyunu açmaz, kilitlemez veya yüklemez. Oyuncu verisi toplamaz. Çevrimdışı oynama ve kayıt anahtarları değişmez.

Kit klasöründe açılmış bir dağıtım kopyasıyla başla. Örneğin web paketin `dist` ise aşağıdaki komutu kullan.

```sh
npm run protection -- dist --save web-1
```

Kayıt `.loopcade/web-1-version.json` içine yazılır. Aynı adla var olan bir kaydın üzerine yazılmaz. Dosya oluşturmak istemiyorsan `--save web-1` bölümünü çıkar. Bir sorun varsa `unavailable` uyarısını incele. Eksik kayıt oyunun açılmasını, derlenmesini veya paketlenmesini etkilemez.

Yanlışlıkla pakete bir sürüm kaydı kopyalarsan Kit’in yerel denetimi `version-record` uyarısı verir. Kayıt dosyasını oyun ZIP’inin dışında tut ve paketi yeniden hazırla. Yeni kayıt almak için temiz bir paket seç.

- Çevrimdışı paket için `dist-offline` klasörünü ve ayrı bir kayıt adını kullan. Hazır bir oyunda paket klasörünü doğrudan belirt. Eski bir sürüm farklı bir bildirim dosyası kullanıyorsa `--manifest legacy.json` ile kökteki dosyanın gerçek adını ver.
- Rapor oyun kimliğini, sürümü, bildirilen SDK sürümünü, göreli dosya adlarını, boyutları ve SHA-256 özetlerini içerir. Özel kayıtları, kaynak kodunu, oyun dosyalarını ve oyuncu bilgilerini bir rapora kopyalama. Dosya adları ve yayın beyanı özel bilgi içerebilir. Raporu paylaşmadan önce incele ve oyun ZIP’inin dışında tut.
- Eşleşen özetler dosya içeriklerinin eşleştiğini gösterir. Tek başına telif hakkını, özgünlüğü veya yayın tarihini kanıtlamaz. `recorded_at` yerel saattir. Resmî ilk yükleme ve yayın tarihleri bu kayıtta boş kalır.

### Önceki sürüm ve beyan

İkinci derlemede aynı oyunun önceki yerel kaydını ekleyebilirsin. Birden fazla kayıt için `--previous` seçeneğini eskiden yeniye tekrarla. Geçmişe sadece verdiğin kayıtların özetleri eklenir.

```sh
npm run protection -- dist --previous .loopcade/web-1-version.json --save web-2
```

Oyunun daha önce nerede yayınlandığını kendin belirtmek istersen paket dışında bir JSON dosyası oluştur. Örneğin `{"published":true,"places":"Örnek mağaza"}`. İlk yayın için `{"published":false}` kullan. Beyanı `--origin ../origin.json` ile ekle. Bu alan isteğe bağlıdır. Yayın durumunu bilmiyorsan boş bırak. Oyuncu adı, erişim kodu veya özel bağlantı yazma.

### Sonraki adımlar

Tarayıcının açabildiği dosyalar kopyalanabilir. Aşağıdaki fikirler değerlendirme aşamasında. Bu sürümde yalnızca yerel kayıt var.

| Seçenek | Nasıl değerlendireceğiz? |
| --- | --- |
| Geliştirici paneli | İlk yükleme ve yayın tarihlerini sitenin kayıtlarından al. Geliştirici beyanını ayrı göster. Sürüm geçmişini indirilebilir yap ve ihlal bildirimine yalnızca seçilen sürümü ekle. |
| Dağıtım kopyası | Kaynağı sakla. Küçültmeyi ve kod karmaşıklaştırmayı ayrı kopyalarda karşılaştır. İlk açılışı, kare sürelerini, SDK bağlantısını, hata ayıklamayı ve eski kaydı kontrol et. |
| Sürüm filigranı | İşareti yalnızca sürüme bağla. Oyuncu ve cihaz bilgisi kullanma. Görsellerin kalitesini ve dosya boyutunu tekrar ölç. |
| Alan adı ve çevrimdışı oyun | Tercihleri oyun bazında incele. Ağsız yeniden açılışı ve kayıt yüklemeyi koru. Kit oyunun çalışması için izin sunucusu beklemez. |
| Resmî skor ve başarım | Sunucu doğrulamasını yalnızca resmî sonuç üzerinde değerlendir. Ağ yokken yerel oyunu ve ilerlemeyi koru. |

## Local version records

Run this optional command from the Kit folder with an unpacked distribution copy. Choose the folder containing `index.html` and `loopcade.json`. The tool reads files without executing the game or contacting a server. It never runs during development, builds or play.

```sh
node tools/protection.mjs ../my-game/dist
npm run protection -- dist --save web-1
npm run protection -- dist-offline --save offline-1
npm run protection -- dist --previous .loopcade/web-1-version.json --save web-2
```

- The first command prints JSON. With `--save NAME`, a new file is created under the Kit's private `.loopcade/` folder. Choose a new name for each build. Keep reports out of the game and inspect relative filenames and statements before sharing. A misplaced version record triggers a `version-record` advisory in the local audit. Use a clean build for the next record.
- Use `--manifest legacy.json` to select a different root manifest on a copy. It must identify the game with `id`, `version` and `kit`. No SDK migration is needed.
- Repeat `--previous FILE` in chronological order for earlier records of the same game. Only supplied summaries appear in `history`. A missing file, inconsistent digest or other game ID gives an `unavailable` warning. You can always build and play independently.
- Optional `--origin FILE` accepts the developer's own prior publication statement, for example `{"published":true,"places":"Example store"}` or `{"published":false}`. Use at most 300 characters for places. Omit this flag if unknown. Keep private identifiers out of the statement.

### Reading the result

A `loopcade-version/1` record contains game and declared SDK versions, sorted relative file paths, byte sizes, SHA-256 digests and a local timestamp. The package digest matches the Kit test report for the same build. Each line consists of a lowercase file digest, two spaces, a relative path with forward slashes, and a newline. Sort by path and hash the UTF-8 lines. ZIP metadata and compression do not affect this value.

Matching digests establish a byte comparison. A local record is editable and cannot prove authorship, rights or publication. Only the site can confirm upload and release history. The fields `first_uploaded_at` and `published_at` stay null. This tool adds no player tracking, domain check, score submission or copy restriction.

### Options under consideration

Files delivered to a browser can be copied. These options are future work. The current tool only records local builds.

| Option | How to evaluate it |
| --- | --- |
| Developer panel | Show the site's upload and release timestamps separately from developer statements. Offer a history download and let the developer choose which release to include in an infringement report. |
| Distribution copies | Retain the original sources. Compare minification and obfuscation separately on copies. Measure startup, frame times, SDK connectivity, debugging and old save compatibility. |
| Release watermark | Identify only a release. Avoid player and device identifiers. Check visual quality and file size again. |
| Domains and offline play | Evaluate preferences per game. Preserve offline restart and save loading. A game should never wait on a Kit permission service. |
| Official scores and achievements | Evaluate server verification for official results. Keep local play and progress available offline. |
