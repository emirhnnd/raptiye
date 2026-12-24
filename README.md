# Raptiye

Boş bir duvar. Ne istediğini söylersin, kutusu hazırlanır, beğenirsen raptiyelersin. Duvar zamanla sana göre dolar.

- **Canlı:** https://raptiye-jade.vercel.app
- **Demo videosu:** https://www.youtube.com/watch?v=zqvHjk3xOBY
- **Ders:** YZM301, Bonus Ödev Kısım 2 (AI-native tuval)

| Boş tuval | Dolu tuval |
|---|---|
| ![Boş tuval](docs/ekran/bos-tuval.png) | ![Sekiz kutulu, iplerle bağlı tuval](docs/ekran/dolu-tuval.png) |

| Önizleme: "Saklayayım mı?" | Telefon |
|---|---|
| ![İğnelenmemiş, eğik duran önizleme](docs/ekran/onizleme.png) | <img src="docs/ekran/telefon.png" width="240" alt="Telefonda alt alta dizilen kutular"> |

## Onu farklı kılan

- **Kırmızı ip.** Bir raptiyeden tutup başka bir kutuya çekersin ya da "geri sayımı listeye bağla" dersin. Bağlı kutular birlikte çalışır: geri sayım, listedeki maddelerin yetişmesi için gereken tempoyu gösterir ("5 günde 1 madde"); biten her pomodoro bağlı sayacı artırır.
- **Tek cümlede birçok kutu.** Bir istek en çok altı adıma ayrılır. Kutular ve aralarındaki ip birlikte önizlenir, istemediğini tek tek çıkarırsın.
- **Önizlemeyle konuşma.** "Evet" ya da "Hayır" demek zorunda değilsin; "yumurta da ekle" dersen önizleme değişir. Onaylamadan hiçbir şey kaydedilmez.
- **Duvar kendini toparlar.** Günü geçen geri sayımı ya da biten listeyi indirmeyi önerir. "Kalsın" dersen bir daha sormaz.

## Zorunlu özellikler

| | Nasıl karşılandı |
|---|---|
| Z1 Giriş | Ad ve parola ile yerel oturum. Parola tuzlanıp PBKDF2 ile özetlenir. Her kullanıcının duvarı ayrıdır. |
| Z2 Boş tuval | İlk girişte hiç kutu yoktur. |
| Z3 Niyetten kutu | Yazı ya da ses (Web Speech API, `tr-TR`). |
| Z4 Onay | Önizleme eğik ve raptiyesiz durur. Evet saklar, Hayır kaybeder. |
| Z5 Pin, taşı, boyutlandır | Fareyle, klavyeyle (ok tuşları, Shift + ok) ya da sözle. |
| Z6 Düzenle ve sil | "geri sayıma ilerleme çubuğu ekle", "hava durumunu sil". Son işlem geri alınabilir. |
| Z7 Kalıcılık | `localStorage`, kullanıcı başına. Yüklerken her kutu şemadan geçer. |
| Z8 Canlı yayın | Vercel |
| Z9 Hata yönetimi | Zaman aşımı, kota, geçersiz anahtar, ağ hatası ve bozuk çıktı için ayrı Türkçe mesaj; yeniden deneme ya da yerleşik kurallarla sürdürme. |

## Mimari

Model HTML ya da kod yazmaz, **karar verir**: katalogdaki on bileşenden birini seçip alanlarını doldurur.

```mermaid
flowchart LR
  A[Söz ya da ses] --> B{Kim karar veriyor?}
  B -->|site anahtarı| C[Vercel işlevi: api/niyet]
  B -->|kendi anahtarın| D[Tarayıcıdan Gemini]
  B -->|anahtar yok| E[Yerleşik kurallar]
  C --> F[JSON adımlar]
  D --> F
  E --> F
  F --> G{Zod şeması}
  G -->|uymuyor| H[Anlaşılır hata mesajı]
  G -->|uyuyor| I[Önizleme: Saklayayım mı?]
  I -->|Evet| J[Duvar + localStorage]
  I -->|Hayır| K[Kaybolur]
```

| Dosya | Görevi |
|---|---|
| [`src/core/schema.ts`](src/core/schema.ts) | Kutu kataloğu ve kararın doğrulanması |
| [`src/core/prompt.ts`](src/core/prompt.ts) | Sistem yönergesi ve Gemini yanıt şeması |
| [`src/core/apply.ts`](src/core/apply.ts) | Adımları doğrulayıp önizlemeye çevirir; biri bozuksa hepsini reddeder |
| [`src/core/layout.ts`](src/core/layout.ts) | Yerleşim: taşınan kutu yerinde kalır, yalnızca çakışan aşağı iner |
| [`src/core/ties.ts`](src/core/ties.ts) | İpler, tempo hesabı, işi biten kutular |
| [`src/core/rules.ts`](src/core/rules.ts) | Anahtarsız çalışan Türkçe kurallar |
| [`src/core/server.ts`](src/core/server.ts) | Vekil sunucu; `npm run build:api` ile `api/niyet.js` olarak paketlenir |

Kutular: not, yapılacaklar, geri sayım, bağlantı, saat, hava durumu, grafik, sayaç, zamanlayıcı, piksel boyama.

**Piksel boyama.** "Boyama yapabileceğim bir çizim alanı koy" 16×12 piksellik boş bir ızgara açar; fareyle, parmakla ya da klavyeyle boyanır. "Kalp çiz" dersen model pikselleri kendisi doldurur, sen üstünü boyarsın. Model burada da kod üretmez: her satır 16 harflik bir metindir, her harf dokuz boyadan biridir, bilinmeyen harf boş piksele döner.

**Güvenlik.** Modelin çıktısı hiçbir yerde HTML olarak basılmaz. Bağlantılar yalnızca `http` ve `https` olabilir. Site anahtarı yalnızca sunucuda durur; vekil, isteği şemayla denetler ve adres başına dakikada 20 istekle sınırlar. Kendi anahtarını girersen anahtar yalnızca senin tarayıcında saklanır.

**Teknolojiler.** React 19, TypeScript, Vite, Zod, Vitest, Playwright, Gemini API, Open-Meteo (anahtarsız hava durumu). Sürükleme ve yerleşim için hazır kütüphane kullanılmadı.

## Maliyet

Model: `gemini-3.5-flash-lite`. Ücretsiz katmanda maliyet 0. Ücretli katmanda 1 milyon girdi belirteci 0,30 $, çıktı 2,50 $ (Aralık 2026). Golden sette ölçülen ortalama: sorgu başına yaklaşık **0,0007 $**. Yerleşik kurallar ücretsizdir ve ağ kullanmaz.

## Kurulum

```bash
npm install
cp .env.example .env   # isteğe bağlı: GEMINI_API_KEY
npm run dev
```

`.env` yoksa uygulama yerleşik kurallarla çalışır; anahtar arayüzdeki "Yapay zekâ kapalı" düğmesinden de girilebilir.

**Vercel:** Repoyu içe aktar, `GEMINI_API_KEY` ortam değişkenini ekle, yayınla.

## Testler

| Komut | Kapsam | Sonuç |
|---|---|---|
| `npm test` | Şema, yerleşim, ipler, Türkçe tarihler, hata kodları, vekil sunucu, golden set | 87/87 |
| `npm run build && npm run e2e` | Z1–Z7 ve Z9, ipler, piksel boyama, çoklu önizleme, 3 ekran görüntüsü karşılaştırması | 21/21 |
| `npm run eval` | Golden seti gerçek Gemini ile çalıştırır | 21/21 eylem ve tür, 21/21 bütün alanlar |

- **Determinizm:** sıcaklık 0, sabit tohum, sabit model, sabit şema. Şimdiki zaman isteğe dışarıdan verilir.
- **Golden set:** [`tests/golden/golden.json`](tests/golden/golden.json) içinde 21 niyet. Her biri için şema uyumu, eylem ve `type` doğruluğu, beklenen alanlar denetlenir. `npm test` bunu yerleşik kurallarla, `npm run eval` Gemini ile yapar.
- **Ekran görüntüsü testi:** Saat ve hava sabitlenir. Referanslar Windows'ta üretildi; başka sistemde yazı tipi çizimi farklı olabileceği için CI yalnızca birim testlerini ve derlemeyi çalıştırır.

### Gemini sonuçları

`gemini-3.5-flash-lite`, 24 Aralık 2026. Ayrıntı: [`docs/eval-gemini.md`](docs/eval-gemini.md)

| Ölçüt | İlk şema | Son şema |
|---|---|---|
| Şemaya uyan | 12/20 | 21/21 |
| Eylem ve tür doğru | 11/20 | 21/21 |
| Beklenen bütün alanlar doğru | 7/20 | 21/21 |
| İki çağrıda aynı karar | ölçülmedi | 13/21 |

- **İlk sürümde** bütün türler tek bir düz şemayı paylaşıyordu ve model tarih, madde, metin gibi alanları atlıyordu. Her türe kendi zorunlu alanları verilince (`anyOf`) sorun kalktı. İlk ölçümdeki beş hata ise modelden değil, istek kotasından ve sunucu yoğunluğundandı; sonraki ölçümde bunlar beklenip yinelendi.
- **Ölçümler oynar:** Bir önceki turda sonuç 19/20 idi; model `omu.edu.tr` için `https://www.omu.edu.tr` yazmıştı. Piksel boyama sete sonradan eklendi.
- **Sıcaklık 0 tam determinizm vermiyor:** 21 niyetin 8'inde ikinci çağrının adımları birebir aynı değildi (önceki turda 20'de 3). Bu yüzden asıl güvence tekrar değil, şema doğrulaması ve kullanıcı onayıdır.
- **Dikkat:** Yönerge bu set üzerinde iyileştirildi, yani sonuç görülmemiş isteklerdeki başarıyı olduğundan iyi gösterebilir. Setin dışından denenen beş serbest cümlenin beşi de geçerli bir karara dönüştü ("kafam çok dağınık" → 25 dakikalık zamanlayıcı; `<script>` isteyen cümle → ret), ama en karmaşığında model iki ödevden yalnızca birini finale bağladı. Çizimlerde basit şekiller (kalp, ağaç, balık) tanınır çıkıyor, ayrıntılı olanlarda bazı satırlar kayabiliyor.

## Sınırlar

- Hesap ve duvar tarayıcıya özeldir, cihazlar arasında taşınmaz. Yerel parola başka kullanıcıların duvarını ayırır; bilgisayara erişimi olan birine karşı koruma değildir.
- Yerleşik kurallar kalıp cümleleri anlar; serbest cümleler için yapay zekâ gerekir.
- Telefonda kutular alt alta dizilir; taşıma ve ip çekme geniş ekranda yapılır.
- Sesli giriş, Web Speech API destekleyen tarayıcılarda görünür.

Bu proje Claude Code yardımıyla geliştirildi.
