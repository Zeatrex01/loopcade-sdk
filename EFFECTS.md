# İsteğe bağlı ses sınırları

`node tools/modules.mjs effect-limits` ile bağımlılıkları gör. Oyun başına bir Effects örneğini paylaş. Her çağrıda yeniden oluşturma.

```ts
import { Effects } from './engine/Effects'
const fx = new Effects(game.audio, 8, {
  dust: { copies: 2, cooldownMs: 80 },
  hit: { priority: 2, copies: 3 }
})
fx.play('hit')
```

Sınır dolunca sadece daha yüksek öncelikli efekt en düşük öncelikli sesi kesebilir. Eşit öncelikte çalan ses devam eder. Bekleme süresi ses saatine göre işler. Normal audio.play ve müzik bu sınırın dışında kalır.
