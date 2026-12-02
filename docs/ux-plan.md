# Tripath: Kullanılabilirlik ve UX Yol Haritası

> Aralık 2026'da Serpil ile yapılan planlama konuşmasından çıkarıldı.
> Her işin ayrıntılı kapsamı ve kabul kriterleri ilgili GitHub issue'sunda.
> Bu dosya büyük resmi, kararları ve sırayı tutar.

## İçindekiler

1. [Amaç ve ilkeler](#1-amaç-ve-ilkeler)
2. [Aşamalar ve sıra](#2-aşamalar-ve-sıra)
3. [Bağımlılıklar](#3-bağımlılıklar)
4. [Aşama 3: Plan deneyimi](#4-aşama-3-plan-deneyimi)
5. [Aşama 4: Rezervasyonlar ve gezi sırasında](#5-aşama-4-rezervasyonlar-ve-gezi-sırasında)
6. [Aşama 5: Hesap, ilk izlenim ve test hazırlığı](#6-aşama-5-hesap-ilk-izlenim-ve-test-hazırlığı)
7. [Aşama 6-8](#7-aşama-6-8)
8. [Yayından sonra](#8-yayından-sonra)
9. [Veritabanı değişiklikleri özeti](#9-veritabanı-değişiklikleri-özeti)
10. [Gizlilik politikası etkileri](#10-gizlilik-politikası-etkileri)
11. [Çalışma şekli](#11-çalışma-şekli)

---

## 1. Amaç ve ilkeler

Tripath'in hedefi bir seyahatin **öncesi, sırası ve sonrası** için gereken her
şeyi tek yerde toplamak. Kapalı testten (Aşama 6) önce mevcut özellikleri daha
kullanışlı, keyifli ve davetkar hale getiriyoruz.

**Aşamalara ayırma ilkesi:**

| Ne zaman | Ne tür işler |
| --- | --- |
| **Test öncesi** (Aşama 3-5) | Uygulamanın ana amacını, yani birlikte planlamayı ve gezerken kullanmayı kullanışlı hale getiren işler. |
| **Testle paralel, yayından önce bitmeli** (Aşama 7) | Ana özellik ama yeni ve büyük işler: grup masrafı, bildirimler. |
| **Yayından sonra** (Aşama 8 ve sonrası) | Ana amacı etkilemeyen, riskli ama getirisi yüksek veya "olsa güzel olur" özellikler. |

**Sıralama ilkesi:** Her iş, ihtiyaç duyduğu altyapı hazır olduktan sonra
yapılır. Önce iskelet (görsel dil, gezinme), sonra özellikler, en son cilalama
(boş ekranlar, animasyonlar). Böylece aynı ekranlar iki kez elden geçmez.

**Ürün kararları:**

- Görmek serbest, katkı vermek uygulamada. Paylaşılan her özet uygulamaya
  davet eder.
- Haritada yalnızca bizim kaydettiğimiz yerler görünür, dünyadaki genel
  mekanlar görünmez.
- Navigasyon Google Maps'e devredilir. Planlama ve bilgi Tripath'te kalır.
- Varsayılan olarak ortak, istenirse kişisel (fikirler, liste maddeleri).

---

## 2. Aşamalar ve sıra

| Aşama | Milestone | Durum |
| --- | --- | --- |
| 2 | Test sürümü (Sentry, marka, gizlilik sayfaları, e-posta) | Tamamlandı |
| **3** | **Plan deneyimi** | Sıradaki |
| **4** | **Rezervasyonlar ve gezi sırasında** | |
| **5** | **Hesap, ilk izlenim ve test hazırlığı** | |
| 6 | Kapalı test (#23, #24, #65) | |
| 7 | Grup masrafı ve bildirimler (testle paralel) | |
| 8 | Anılar ve kartpostal (yayından sonra) | |

### Aşama 3: Plan deneyimi

| Sıra | Issue | İş | Boyut |
| --- | --- | --- | --- |
| 1 | #67 | Görsel dil temeli | Orta |
| 2 | #68 | Gezinme yapısı | Orta |
| 3 | #69 | Canlı güncelleme | Orta |
| 4 | #70 | Gezi oluşturma: varış yeri, kapak, geri sayım | Orta |
| 5 | #71 | Yeni plan formu | Büyük |
| 6 | #72 | Gün tipleri ve otomatik saat akışı | Büyük |
| 7 | #73 | Fikir havuzu | Büyük |
| 8 | #74 | Gezi haritası ve Google Maps'e aktarma | Büyük |

### Aşama 4: Rezervasyonlar ve gezi sırasında

| Sıra | Issue | İş | Boyut |
| --- | --- | --- | --- |
| 9 | #75 | Dosya ekleri altyapısı | Orta |
| 10 | #76 | Rezervasyonlar | Büyük |
| 11 | #77 | Bugün ekranı | Orta |
| 12 | #78 | Hava durumu | Küçük |
| 13 | #79 | Ortak liste | Orta |
| 14 | #80 | Takvime ekleme | Küçük |
| 15 | #81 | Paylaşma: WhatsApp ve PDF | Orta |
| 16 | #82 | Davet bağlantısı | Orta |
| 17 | #83 | Çevrimdışı okuma | Orta |

### Aşama 5: Hesap, ilk izlenim ve test hazırlığı

| Sıra | Issue | İş | Boyut |
| --- | --- | --- | --- |
| 18 | #84 | Şifre kuralları | Küçük |
| 19 | #85 | Google ile oturum açma | Orta |
| 20 | #86 | Profil | Orta |
| 21 | #87 | Uygulama içi geri bildirim | Küçük |
| 22 | #88 | Blog örnek gönderi | Küçük |
| 23 | #89 | Boş ekranlar ve ilk açılış tanıtımı | Orta |
| 24 | #90 | Cilalama | Orta |

**Paralel çalışma:** #69, #75, #84, #85 ve #87 başka bir işe bağlı
değil. #82 yalnızca alan adına (#65) bağlı, geçici çözümle önce de yapılabilir.
Biri bir işe odaklanırken diğeri bunlardan birini alabilir. Aynı
dosyalara dokunan işler (#67-#68, #71-#72) aynı anda yapılmamalı.

---

## 3. Bağımlılıklar

```mermaid
graph LR
  67[67 Görsel dil] --> 68[68 Gezinme]
  67 --> 70[70 Gezi oluşturma]
  67 --> 71[71 Plan formu]
  71 --> 72[72 Gün tipleri]
  68 --> 73[73 Fikir havuzu]
  71 --> 73
  71 --> 74[74 Gezi haritası]
  73 --> 74
  75[75 Dosya ekleri] --> 76[76 Rezervasyonlar]
  71 --> 76
  72 --> 77[77 Bugün]
  74 --> 77
  70 --> 78[78 Hava durumu]
  68 --> 79[79 Ortak liste]
  69[69 Canlı güncelleme] --> 79
  76 --> 80[80 Takvim]
  72 --> 81[81 Paylaşma]
  76 --> 81
  75 --> 83[83 Çevrimdışı]
  76 --> 83
  79 --> 83
  65[65 Alan adı] --> 82[82 Davet bağlantısı]
  68 --> 86[86 Profil]
  76 --> 91[91 Bildirimler]
  86 --> 91
```

---

## 4. Aşama 3: Plan deneyimi

### #67 Görsel dil temeli

- Ana renk Tripath mavisi `#2567DE`. Açık ve koyu tema korunur.
- Renk, tipografi, boşluk ve köşe tokenları tek yerde.
- **Kategori tanımı tek dosyada:** kategori, alt türler, ikon ve renk. Form,
  harita, fikirler ve kartlar bu dosyayı okur.
- Yazı dili samimi ve sıcak. Kısa bir stil notu `docs/` altına yazılır.
- Maskot ve animasyon stili sonra konuşulacak (#90).

### #68 Gezinme yapısı

- Profil, alt sekme çubuğundan çıkıp sağ üstte avatar olur.
- Alt sekmeler: **Gezilerim · Keşfet · Blog**. Yan menü kullanılmaz: alt
  kısma tek elle ulaşılır, sekmeler görünür kalır, kullanıcılar onları daha
  kolay keşfeder.
- Gezi sayfası sekmeli: **Plan · Harita · Fikirler · Rezervasyonlar · Liste**.
- **Üyeler** sekme değil, başlıkta sağ üstte bir simge. Diğer sekmeler kadar
  sık açılmıyor, böylece sekme çubuğu sadeleşir.

### #69 Canlı güncelleme

- Bir üyenin eklediği, düzenlediği, sildiği veya sıraladığı plan diğer
  üyelerde yenilemeden görünür (Supabase Realtime).
- Tek bir `useTripRealtime(tripId)` hook'u. Sonradan eklenen tablolar
  (fikirler, rezervasyonlar, liste) buna eklenir.
- Hook olayın içeriğine güvenmez, her olayda ilgili gezinin sorgularını
  yeniler (`invalidateQueries`). Realtime'da `DELETE` olayları
  `trip_id=eq.…` gibi filtrelerle süzülemiyor.

### #70 Gezi oluşturma

- Gezi oluştururken varış yeri sorulur. Harita, yer araması ve hava durumu
  bunu kullanır.
- Kapak görseli: varış yerine göre otomatik görsel veya renkli kapak.
  Kullanıcı fotoğrafı #75'ten sonra.
- Unsplash veya Pexels kullanılırsa API anahtarı gerekir ve fotoğrafçıya
  atıf kuralları uygulanır (Unsplash'te isim ve bağlantı zorunlu). Servis
  gizlilik politikasına da eklenir.
- Kartlarda geri sayım ("12 gün kaldı"), gezi sırasında "3. gün".
- Gezilerim listesi yaklaşan, devam eden ve geçmiş olarak gruplanır.

### #71 Yeni plan formu

Önce **kategori**, sonra **alt tür**:

| Kategori | Alt türler (örnek) | Türe özel alanlar (örnek) |
| --- | --- | --- |
| Ulaşım | uçak, otobüs, tren, araba, feribot, yürüyüş | firma, sefer/uçuş no, kalkış/varış, koltuk, kapı/peron |
| Yeme-içme | kahvaltı, öğle, akşam, kafe, atıştırmalık, bar | rezervasyon saati, mutfak |
| Gezi | müze, tarihi yer, doğa, alışveriş, manzara | bilet gerekli mi, açılış saatleri |
| Etkinlik | konser, tiyatro, atölye, tur | mekan, koltuk, bilet no |
| Konaklama | otel, ev, hostel, kamp | check-in/out, rezervasyon no |
| Not | — | — |

- Türe özel alanlar `trip_items.details` (jsonb) içinde tutulur. Yeni alan
  eklemek migration gerektirmez.
- Zorunlu alanlar az. Maliyet, para birimi ve türe özel alanlar açılır
  **Detaylar** bölümünde.
- Saat yerine **süre çipleri**: 30 dk, 1 sa, 1,5 sa, 2 sa, yarım gün, tam gün,
  özel. Uçuş ve konser gibi planlar için "sabit saat" seçeneği.
- Mevcut 10 tür yeni kategorilere eşlenir, veri kaybı olmaz.

### #72 Gün tipleri ve otomatik saat akışı

| Mod | Davranış |
| --- | --- |
| **Planlı** | Sıralı duraklar. Günün başlangıç saati, planların süreleri ve Mapbox yol süreleriyle saat akışı otomatik hesaplanır. Rota çizilir. |
| **Serbest liste** | Sırasız, saatsiz yerler. Pin olarak görünür, rota çizilmez. |
| **Spontane** | Plan yok, "Bugün doğaçlama". İsteğe bağlı olarak yakındaki fikirler önerilir. |

- Modlar arasında serbestçe geçilir, veri kaybolmaz.
- "Planlıya çevir" yerleri mesafeye göre sıraya dizer ve saatleri hesaplar.
- Sabit saatli planlar akışta sabit kalır. Çakışma olursa uyarı gösterilir.

### #73 Fikir havuzu

- Fikir, günü olmayan plandır (`trip_day_id` NULL).
- Varsayılan olarak ortak. Kimin eklediği görünür. "Sadece benimkiler"
  filtresi var. İstenirse fikir kişiye özel eklenir.
- Fikirden güne "Güne ekle" veya sürükle-bırak ile taşınır, günden fikre geri
  alınabilir.
- Beğenme özelliği yayından sonra.

### #74 Gezi haritası

- Gezinin kaydedilmiş bütün yerleri: fikirler, planlar, konaklama ve
  rezervasyonlar.
- Kategori renk ve ikonlu pinler, kümeleme, kategori ve gün filtreleri.
- Pin kartında: "Fikirlere ekle / Güne ekle", "Google Maps'te aç", "Yol
  tarifi al".
- Günün rotası Google Maps yol tarifinde sırayla açılır (en fazla yaklaşık 9
  ara durak). Bu sınır Google Maps uygulamasında geçerli. Bağlantı tarayıcıda
  açılırsa sınır daha düşük olabilir, denenmeli.
- Google, kullanıcının hesabında liste oluşturmaya izin vermiyor. KML dışa
  aktarma şimdilik yok.

---

## 5. Aşama 4: Rezervasyonlar ve gezi sırasında

### #75 Dosya ekleri altyapısı

- Özel Storage bucket'ı. Gezi üyeleri okur, düzenleyiciler yükler.
- PDF ve görsel. Boyut sınırı var, görseller küçültülür.
- Gezi, öğe veya hesap silinince dosyalar da silinir.
- Fotoğraf yükleme (#29) de bu altyapıyı kullanacak.

### #76 Rezervasyonlar

- Tek **Rezervasyonlar** bölümü, içinde kategoriler: Ulaşım, Konaklama,
  Etkinlik. Önce böyle denenip sonra yeniden bakılacak.
- **Veri modeli: `trip_items` ve `details`** (ayrı tablo değil). Uçuş zaten
  günün akışında sabit saatli plan olarak görünüyor, #71 türe özel alanları
  `details` içinde tutuyor. Harita, takvim, paylaşma ve çevrimdışı okuma tek
  kaynaktan okur.
- Birden fazla günü kapsayan konaklama check-in gününe bağlanır, check-out
  tarihi `details` içinde tutulur. "Bu gece" satırı check-in ile check-out
  arasındaki her gün için bu kayıttan hesaplanır. Kesin karar #76'da.
- Test öncesi: elle giriş ve PDF/görsel eki.
- **Konaklama** gezi düzeyinde: check-in / check-out. Her günün üstünde
  "Bu gece: X Otel" yazar.
- Rezervasyonlar ilgili günün akışında da görünür. Örneğin uçuş, sabit saatli
  bir plan olarak gösterilir.
- PNR ve rezervasyon no gibi alanlar dokununca kopyalanır.
- PNR ile otomatik bilgi çekmek mümkün değil, çünkü havayolu sistemlerine açık
  erişim yok.

### #77 Bugün ekranı

- Gezi sürerken açılışta bugünün planı gösterilir: sıradaki durak, uzaklık,
  "Yol tarifi al", bu gecenin oteli ve hava durumu.
- Uzaklık yalnızca uygulama açıkken ve konum izni varsa hesaplanır.
- Canlı plan takibi yayından sonra.

### #78 Hava durumu

- Her günün kartında tahmin gösterilir (Open-Meteo, ücretsiz ve anahtarsız).
- Hava durumuna göre sevimli cümleler ve küçük animasyonlar: "Şemsiyeni
  unutma!", "Güneş kremsiz çıkma!"
- Tahmin yaklaşık 16 gün ilerisini kapsar. Daha uzak günlerde gösterilmez.

### #79 Ortak liste

- Gezi sayfasında **Liste** sekmesi: valiz ve yapılacaklar.
- Maddeler ortak veya kişisel olabilir. Kimin üstlendiği görünür.
- Hazır şablonlar: yurt dışı, kamp, şehir gezisi, kış tatili.

### #80 Takvime ekleme

- Gezi tüm gün etkinliği olarak, rezervasyonlar saatli etkinlik olarak
  telefonun takvimine eklenir.

### #81 Paylaşma

- Gün ve gezi için okunaklı metin özeti WhatsApp'tan veya sistem paylaşım
  menüsünden gönderilir. Planlar PDF olarak indirilebilir.
- Her özette "Tripath'te aç / katıl" çağrısı yer alır.
- Benzer uygulamalarda (Wanderlog, TripIt) görüntülemek serbest, düzenlemek
  için hesap gerekiyor. Görmeyi zorunlu kılmak paylaşımı öldürür.

### #82 Davet bağlantısı

- Kullanıcı adıyla davetin yanında bir bağlantıyla davet. Bağlantıya dokunan
  kişi, uygulama yüklüyse daveti görür, değilse mağazaya yönlendirilir.
- Bağlantının bir rolü, süresi ve iptali vardır.
- **Alan adına bağımlı (#65).** Bağlantıya dokununca uygulamanın doğrudan
  açılması (Android App Links) için alan adının kökünde
  `/.well-known/assetlinks.json` gerekir. GitHub Pages proje adresinde kök
  bizim olmadığı için bu mümkün değil.
- #65'ten önce yapılırsa geçici çözüm: `tripath://` bağlantısı ve GitHub
  Pages'te "Uygulamada aç / Mağazaya git" yönlendirme sayfası. Bağlantının
  WhatsApp'ta tıklanabilir görünmesi için https sayfası şart.

### #83 Çevrimdışı okuma

- Uygulama veriyi her çektiğinde telefona da kaydeder. İnternet yokken kayıtlı
  kopyayı gösterir.
- Test öncesi **yalnızca okuma**: planlar, rezervasyonlar ve bilet ekleri.
  Çevrimdışıyken düzenleme düğmeleri kapalıdır.
- Kopya telefonda kalıcı saklandığı için çıkış yapınca ve hesap silinince
  silinir. Şu an yalnızca bellekteki önbellek temizleniyor
  (`queryClient.clear()`). Telefona indirilen bilet ekleri de aynı şekilde
  silinir.
- İnternetsizken düzenleme ve iki kişinin aynı anda yaptığı değişikliklerdeki
  çakışmaların çözümü yayından sonra.

---

## 6. Aşama 5: Hesap, ilk izlenim ve test hazırlığı

### #84 Şifre kuralları

- Şifre alanının altında kurallar listesi. Her kural sağlandıkça yeşile döner.
- Kayıt ve şifre sıfırlamada aynı kurallar geçerli, Supabase panelindeki ayar
  da aynıdır.

### #85 Google ile oturum açma

- Google Cloud'da OAuth istemcisi ve imza anahtarlarının SHA-1 parmak izleri
  gerekir (dev build, EAS, Play App Signing).
- İlk girişte kullanıcı adı seçilir.
- Serpil'in panelde yapacağı adımlar issue'da adım adım yazılı olacak.

### #86 Profil

- Kullanıcı adını, e-postayı (doğrulamayla) ve şifreyi değiştirme.
- Bölümler: hesap, tercihler, bildirimler, hakkında, hesabı sil.
- Avatar sonra.

### #87 Uygulama içi geri bildirim

- Profil'de "Geri bildirim gönder". Mesaj ve ekran görüntüsü Sentry'ye gider.
- Kapalı testte geri bildirimi bağlamıyla toplamak için.

### #88 Blog örnek gönderi

- Sekme gizlenmez. Örnek bir ilk gönderi ve "yakında" notu gösterilir.
- Örnek gönderi fikri: uygulamayı birlikte geliştiren iki mühendisin birlikte
  gezdiği bir rota veya Tripath'in hikayesi.

### #89 Boş ekranlar ve ilk açılış tanıtımı

- Her boş ekran tek bir eyleme yönlendirir.
- İlk açılışta 2-3 ekranlık tanıtım gösterilir.

### #90 Cilalama

- Animasyon stili, ekleme ve sıralama animasyonları, dokunma titreşimi, küçük
  kutlamalar.
- Bütün ekranların açık/koyu tema, farklı ekran boyutları ve büyük yazı
  boyutunda kontrolü.
- Erişilebilirlik ve yazı dili gözden geçirmesi.

---

## 7. Aşama 6-8

- **Aşama 6: Kapalı test.** #23 Play Console kapalı test, #24 10-20
  kullanıcıyla test, #65 alan adı ve Resend.
- **Aşama 7: Grup masrafı ve bildirimler.** Testle paralel yürür, herkese açık
  yayından önce bitmeli.
  - Grup masrafı: #25, #26, #27, #28.
  - #91 Bildirimler: yolculuk ve check-in hatırlatmaları, üye etkinlikleri.
- **Aşama 8: Anılar ve kartpostal.** Yayından sonra sürüm olarak gelir: #29,
  #30, #31, #32.

---

## 8. Yayından sonra

Sırası geldikçe issue açılacak:

- **Canlı plan takibi:** Konuma göre şu anki plan ve planın gerisinde mi
  ilerisinde mi olunduğu hesaplanır. Bir yerde fazla kalınınca bildirim
  gelir: "Sonraki durağı kısaltalım mı, atlayalım mı?" Cevaba göre gün
  yeniden sıralanır.
  - Konumun yalnızca uygulama açıkken mi, arka planda da mı izleneceğine o
    zaman karar verilecek. Arka plan izni Google Play'de sıkı inceleniyor ve
    pil tüketimini artırıyor.
- **Gün sonu gezi haritası:** konum izinden çizilen, paylaşılabilir bir rota
  (Strava benzeri).
- **İnternetsizken düzenleme** ve çakışma çözümü.
- **Bilet ve rezervasyonları okuma:** PDF veya ekran görüntüsünden yapay zekayla
  okuma, konaklama dahil.
- **E-posta iletme ile rezervasyon ekleme.** Alan adı gerekir (#65).
- Uçuş numarasıyla uçuş bilgisi çekme.
- Biniş kartı barkodunu (IATA BCBP) okuma.
- Etkinlikleri internetten zenginleştirme: görsel ve eksik bilgi.
- Fikir havuzunda beğenme.
- Etkinlik akışı ("Erdem 2 mekan ekledi").
- Herkese açık web görünümü: salt okunur gezi bağlantısı, alan adından sonra.
- KML dışa aktarma (Google My Maps).
- **Gezi hedefleri:** "Bu sene nereleri gezmek istiyorum" listesi, haritada
  işaretli ülke ve şehirler.
- **Tatil takvimi:** resmi tatiller ve bayramlar, izin günleriyle uzun tatil
  önerileri ("4 gün izinle 9 gün tatil").
- Avatar ve maskot.
- Uygulamanın Blog bölümünde kendi hikayemiz.

---

## 9. Veritabanı değişiklikleri özeti

| Issue | Değişiklik |
| --- | --- |
| #69 | Tablolar `supabase_realtime` yayınına eklenir. |
| #70 | `trips`: varış yeri (ad, ülke kodu, koordinat), kapak bilgisi. |
| #71 | `trip_items.type` CHECK kısıtı yeni kategorilere göre güncellenir, süre ve sabit saat alanları eklenir, eski türler eşlenir. |
| #72 | `trip_days`: `mode` ve günün başlangıç saati. |
| #73 | `trip_items`: `created_by`, `is_private` ve RLS kuralları. Hesap silmeye etkisi incelenir. |
| #75 | Storage bucket'ı ve RLS, ekler tablosu. |
| #76 | Rezervasyonlar `trip_items` ve `details` içinde. Konaklamanın check-out tarihi `details` içinde. |
| #79 | `trip_checklist_items` ve RLS. |
| #82 | Davet bağlantıları tablosu ve kabul fonksiyonu. |

Her değişiklik bir migration dosyasıyla, CLI üzerinden yapılır.
`delete_my_account` fonksiyonu her yeni tabloda yeniden kontrol edilir.

---

## 10. Gizlilik politikası etkileri

`site/privacy.html` ve `site/delete-account.html` sayfaları şu işlerle
güncellenmeli:

- #70 ve #78: yeni dış servisler (görsel kaynağı, Open-Meteo) ve onlara
  gönderilen koordinatlar.
- #73: kimin eklediği bilgisi üyelere görünür.
- #75 ve #76: yüklenen dosyalar ve rezervasyon bilgileri, silinme süreleri.
- #85: Google ile oturum açma.
- #87: geri bildirim mesajları ve ekran görüntüleri.
- #91: push bildirim token'ı.
- Canlı takip gelince konum ifadesi değişir. Şu an politikada "konum
  kaydedilmez ve arka planda toplanmaz" yazıyor.

---

## 11. Çalışma şekli

- **İş bölümü:** İkimiz de geliştirme yapıyoruz. İşi alan kişi kendi dalında
  yapar ve telefonda test eder, PR'ı açar. Diğeri inceler ve onaylar.
- Her aşamanın başında kimin neyi alacağı issue'lara atanarak belirlenir.
- **Native paketler toplu eklenir:** Yeni bir native paket yeni bir dev build
  gerektirir. Her aşamanın başında o aşamada gerekecek native paketler tek
  PR'da eklenir ve tek dev build alınır. Böylece ikimiz de defalarca APK
  kurmayız.
  - Aşama 4: `expo-document-picker`, `expo-image-picker`,
    `expo-image-manipulator` (#75), `expo-calendar` (#80), `expo-print`,
    `expo-sharing` (#81), `expo-file-system` (#83).
  - Aşama 5: Google ile giriş paketi (#85, yönteme göre), `expo-haptics` (#90).
  - Aşama 7: `expo-notifications` (#91).
  - Bekleyen Expo güncellemesi (57.0.14 → 57.0.34 ve 16 paket,
    `npx expo install --check`) ilk toplu build'e girer.
- **Kritik iyileştirmeler:** Yolda fark edilen önemli bir sorun `kritik`
  etiketiyle, ilgili aşamaya issue olarak eklenir.
- **Aşama sonu gözden geçirme:** Her aşamanın sonunda ikimiz uygulamayı baştan
  sona kullanırız. Eksikler o aşamaya veya bir sonrakine eklenir, bu dosya
  güncellenir.
- Bu dosya, kararlar değiştikçe güncellenir.
