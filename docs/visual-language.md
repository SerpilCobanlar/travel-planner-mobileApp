# Görsel dil (#67)

Kararlar issue #67'de; stil panosu `docs/design/style-board.html`. Bu not, kodda nereye bakılacağını özetler.

## Renk: "Gün batımı ve Ege"

Tokenlar `src/constants/theme.ts` → `Colors.light` / `Colors.dark`. Ekranlarda her zaman `useTheme()` ile kullan, sabit renk yazma.

| Token | Açık | Koyu | Ne için |
| --- | --- | --- | --- |
| `primary` | #EE6A2C | #FF8A4F | Ana butonlar, seçili sekme, bağlantılar |
| `onPrimary` | #FFFFFF | #1F1209 | Ana rengin üstündeki yazı ve ikon |
| `primarySoft` | #FDE5D7 | #3D2619 | Seçili çip, rozet, ikon zemini |
| `secondary` | #0E9AA0 | #2FBFC4 | Turkuaz destek rengi |
| `accent` / `accentInk` | #FFC24B / #7A4A00 | #FFC24B / #3D2600 | Kum sarısı vurgu ve üstündeki yazı |
| `background` | #FFF8F1 | #141413 | Ekran zemini |
| `surface` | #FFFFFF | #22201D | Kartlar, diyaloglar, harita üstü paneller |
| `backgroundElement` | #F7EBDF | #2B2825 | Giriş alanları, çipler, ikincil butonlar |
| `text` / `textSecondary` | #22170F / #76685C | #F8EEE6 / #B3A79C | Yazı |

Kategori renkleri ve ikonları `src/constants/categories.ts` içinde; iki temada da aynı kalır.

| Kategori | Renk | İkon (Ionicons) |
| --- | --- | --- |
| Ulaşım | #0E8F96 | `airplane` (tren, otobüs, araba kendi ikonuyla) |
| Yeme-içme | #EE6A2C | `restaurant` |
| Gezi | #2E9E5B | `earth` (müze: MaterialCommunityIcons `bank`) |
| Etkinlik | #D0477E | `ticket` |
| Konaklama | #8A6440 | `bed` |
| Not | #8C847D | `document-text` |

## Yazı tipi: Nunito

`_layout.tsx` fontları yükler; yüklenene kadar açılış ekranı kalır. Android her kalınlığı ayrı font olarak ister, bu yüzden `ThemedText` `fontWeight` değerine göre doğru Nunito dosyasını seçer. `ThemedText` dışında yazı gösteriyorsan (`TextInput`, başlık, sekme etiketi) `NunitoFamily` ya da `fontFamilyFor(weight)` kullan.

- Başlıklar 800–900, metin 400–600, buton 700.

## Köşeler ve derinlik

- `Radii.card` 16 (kartlar), `Radii.control` 12 (buton, giriş alanı), çipler tam yuvarlak.
- `elevation(scheme)`: açık temada hafif sıcak gölge, koyu temada ince kenarlık. `Card` bunu kendisi uygular.

## İkonlar

- `IconSymbol` artık Ionicons çizer. Stil "karma": varsayılan outline, `filled` verilince dolu (seçili sekme, aktif durum).
- Yeni ikon gerekirse `IconSymbol` içindeki `MAPPING`'e Ionicons adını ekle: https://icons.expo.fyi (Ionicons filtresi). Ionicons'ta yoksa MaterialCommunityIcons.
- Alt sekmeler de Ionicons kullanır (`NativeTabs.Trigger.VectorIcon`, seçiliyken dolu).

## Metin tonu

- "Sen" diliyle konuş. Buton metinleri kısa ve net.
- Arayüzde emoji yok; emoji yalnızca bildirimlerde ve sevimli cümlelerde.

## Logo

Aynı logo turuncu (#EE6A2C) zeminde: `assets/images/icon.png`, `android-icon-background.png`, `favicon.png`, `assets/brand/play-*.png`. Açılış ekranı rengi `app.json` ve `animated-icon.tsx` içinde. İkon ve açılış ekranı değişikliği yeni bir dev build ister.
