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

<a id="one-repository-plan"></a>
## One repository plan

Download [Kit and Engine](https://github.com/Zeatrex01/loopcade-sdk/archive/refs/heads/kit.zip) from the `kit` branch to start a game. For an existing game use [the SDK on main](https://github.com/Zeatrex01/loopcade-sdk/tree/main). Keep each SDK file paired with its manifest version.

## Compatibility

Public Beta 2 uses the unchanged SDK 1.5.0 and keeps the `guide.24` compatibility ID.

| Kit | SDK | Distribution | Published source |
| --- | --- | --- | --- |
| Public Beta 1 | [1.5.0](https://github.com/Zeatrex01/loopcade-sdk/tree/v1.5.0) | `guide.24` | [Original ZIP](https://github.com/Zeatrex01/loopcade-sdk/releases/download/guide.24-public-beta.1/Loopcade-Kit-guide.24-public-beta.1.zip) |
| Public Beta 2 | [1.5.0](https://github.com/Zeatrex01/loopcade-sdk/tree/v1.5.0) | `guide.24` | [ZIP](https://github.com/Zeatrex01/loopcade-sdk/archive/refs/tags/kit-v1.5.0-beta.2.zip) |
