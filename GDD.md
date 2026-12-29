# Oltin Imperiyasi — Game Design Document (GDD)

**Versiya:** 0.1.0  
**Janr:** 2.5D Idle Tycoon / Geologik Qidiruv va Oltin Qazib Olish Simulyatori  
**Platforma:** Mobile-first (9:16 vertikal / portrait), Web + Capacitor (Android APK / iOS)  
**Interfeys tili:** O'zbek tili (lotin alifbosi)  
**Texnik yondashuv:** Engine-free (Vite + React + TypeScript + Tailwind CSS + Zustand), shaffof 2.5D izometrik PNG spraytlar bilan.

---

## 1. Mavzu va Boshlang'ich Ssenariy (Theme & Starting Scenario)

O'yinchi bankrot bo'lgan eski geologik qidiruv kompaniyasini arzon narxda sotib oladi va uni O'zbekistonning eng yirik oltin qazib oluvchi imperiyasiga — **Oltin Imperiyasi**ga aylantirishi kerak.

### Boshlang'ich holat (Day 1)
- **Naqd pul (Cash):** `$1,200`
- **Burg'ulash uskunasi (Drilling Rig):** `1` dona faol uskuna
- **Ochiq qidiruv nuqtasi:** `1` dona bepul boshlang'ich uchastka — **Qizilqum Chekkasi** (`site_qizilqum_edge`, holati: `purchased`, razvedkaga tayyor)
- **Qayta ishlash bazasi (Processing Base):**
  - **Markaziy Kern Ombori (Core Sample Warehouse):** Ishlaydi (Lv 1, sig'imi 40 namuna)
  - **Kern Kesish Sexi (Core Cutting Workshop):** **Buzuq** (`broken`, ta'mirlash narxi `$350`)
  - **2-Bosqichli Maydalash Sexi (Jaw Crusher + Pulverizer):** **Buzuq** (`broken`, ta'mirlash narxi `$500`)
- **Laboratoriya:** **Yo'q** (`ownsLab: false`). O'yinchi o'z Assay Laboratoriyasini sotib olgunga (`$12,500`) qadar tashqi laboratoriyalar bilan shartnoma (External Lab Contracts) tuzib, har bir partiya uchun haq to'laydi.
- **Kontora (Headquarters):** Barcha 4 ta bo'lim qulflangan (ochish va rivojlantirish kerak).

---

## 2. Asosiy O'yin Sikli (Core Gameplay Loop)

```
[1. Dala Razvedkasi & Burg'ulash]
        │  Xom kern namunalari (Raw Cores)
        ▼  (Logistika yuk mashinasi: Field -> Base)
[2. Markaziy Kern Ombori]
        │
        ├─► [Kern Kesish Sexi] ──► Kesilgan kernlar (Cut Cores)
        │                              │
        │                              ▼
        │                    [2-Bosqichli Maydalash Sexi]
        │                    (Jag'li maydalagich + Pulverizator)
        │                              │
        │                              ▼  Kukunli konvertlar (Assay Envelopes)
        │                    (Logistika: Base -> Lab)
        │                              │
        ▼                              ▼
[Favqulodda Xom Kern Sotish]   [3. Laboratoriya (Tashqi / O'z Lab)]
  (Soft-lock himoyasi)                 │  Oltin tarkibi hisoboti (g/t) + Daromad ($)
                                       ▼
                           [4. Oltin Karyeri Ochish]
                           Passiv daromad ($/s) + Yangi hududlar + Kontora
```

---

## 3. 5 ta Asosiy Ekran (9:16 Portrait, Bir Qo'l Boshqaruvi)

Barcha ekranlar **9:16 vertikal mobil format** (`max-w-[430px]`) uchun loyihalanadi. Ekranning yuqori qismida ixcham HUD (Naqd pul, Passiv `$/s`, Ombor sig'imi, Oltin kursi), markazda interaktiv 2.5D sahna, pastki 25–30% qismida esa **bosh barmoq bilan qulay boshqariladigan (one-hand thumb zone)** tugmalar va navigatsiya paneli joylashadi.

### 3.1. Ekran 1 — Asosiy Dunyo Xaritasi (`WorldMapScene`)
- **Markaziy maydon:** O'zbekistonning oltinli hududlarini aks ettiruvchi keng, interaktiv 2.5D xarita (pan/scroll yoki moslashuvchan vertikal xarita).
- **6 ta Qidiruv Nuqtasi (Exploration Points):**
  1. **Qizilqum Chekkasi** (Boshlang'ich, ochiq)
  2. **Zarafshon Terrasasi**
  3. **Nurota Tizmasi**
  4. **Olmaliq Kamarlari**
  5. **Chotqol Yoriqlari**
  6. **Muruntov Chuqurligi** (End-game mega kon)
- **Nuqta holatlari (State Machine):**
  `Locked` (Qulflangan) → `Purchased` (Sotib olingan) → `Surveying` / `Surveyed` (Razvedka qilingan) → `Drilling` (Burg'ulash: `0m .. targetDepth`) → `AssayPending` (Tahlil kutilmoqda) → `QuarryActive` (Oltin karyeri — passiv `$/s` daromad).
- **Jonli Logistika Animatsiyasi:** Xarita yo'llari bo'ylab `Field → Base → Lab` marshrutlarida harakatlanuvchi yuk mashinalari (trucks) va yuk holati indikatorlari.
- **Pastki 3 ta Shahar Markazi tugmalari (City Hub Pins):**
  1. **Baza** (Qayta ishlash bazasi)
  2. **Laboratoriya** (Tahlil markazi)
  3. **Kontora** (Bosh ofis)

### 3.2. Ekran 2 — Dala Qidiruv Uchastkasi (`FieldSiteScene`)
Xaritadagi har bir nuqta bosilganda ochiladigan modal/sahna:
- **Uchastkani sotib olish:** Qulflangan nuqtani naqd pulga ochish.
- **Geologik razvedka (Survey):** Vaqt talab qiluvchi skanerlash (Geologlar bo'limi tezlashtiradi va boy tomir — *Rich Vein* ehtimolini oshiradi).
- **Burg'ulash uskunasini biriktirish:** Bo'sh Drilling Rig biriktiriladi; chuqurlik (`0m` dan `targetDepth` gacha) real vaqtda ortib boradi. Har `5m` burg'ulashda 1 ta xom kern qutisi ishlab chiqariladi va logistika orqali Bazaga yuboriladi.
- **Oltin zaxirasi hisoboti (`g/t`):** Laboratoriya konvertlarni tahlil qilgandan so'ng uchastkaning aniq oltin tarkibi (`g/t`) e'lon qilinadi.
- **Oltin Karyerini ochish (Open Gold Quarry):** Burg'ulash tugab, tahlil tasdiqlangach, o'yinchi karyerni ochadi va doimiy passiv `$/s` daromad ola boshlaydi.

### 3.3. Ekran 3 — Shahar Markazi 1: Qayta Ishlash Bazasi (`ProcessingBaseScene`)
2.5D izometrik hovli ko'rinishi — markazda ombor, ikki yonida qayta ishlash sexlari:
- **Markazda: Markaziy Kern Ombori (Core Sample Warehouse)**
  - Xom kern (`rawCores`), kesilgan kern (`cutCores`) va maydalangan konvert (`envelopes`) zaxiralarini saqlaydi.
  - Sig'imni (Capacity) darajama-daraja oshirish mumkin.
  - **Favqulodda Sotish (Emergency Sell):** Agar naqd pul yetishmasa, xom kernlarni to'g'ridan-to'g'ri sotish tugmasi shu yerda joylashadi.
- **Chap tomonda: Kern Kesish Sexi (Core Cutting Workshop)**
  - Boshida **buzuq** (`$350` ga ta'mirlanadi).
  - Xom kernlarni ikkiga arralab, tahlilga tayyor kesilgan kernlarga aylantiradi.
  - 3 ta mustaqil yaxshilash yo'nalishi: **Tezlik (Speed)**, **Sig'im/Partiya (Capacity)**, **Sifat (Quality)**.
- **O'ng tomonda: 2-Bosqichli Maydalash Sexi (2-Stage Crushing Workshop)**
  - Boshida **buzuq** (`$500` ga ta'mirlanadi).
  - Ikki bosqichli jarayon: **1-bosqich: Jag'li maydalagich (Jaw Crusher)** → **2-bosqich: Pulverizator (Pulverizer)** → tayyor tahlil konverti (Assay Envelope).
  - 3 ta mustaqil yaxshilash yo'nalishi: **Tezlik (Speed)**, **Sig'im/Partiya (Capacity)**, **Sifat (Quality)**.

### 3.4. Ekran 4 — Shahar Markazi 2: Laboratoriya (`LaboratoryScene`)
Ikki bosqichli taraqqiyot ekrani:
- **1-bosqich: Tashqi Laboratoriya Shartnomalari (External Lab Contracts)**
  - O'yinchi o'z laboratoriyasini sotib olgunga qadar maydalangan konvertlarni tashqi laboratoriyalarga pullik shartnoma asosida topshiradi:
    1. **Arzon Ekspress-Tahlil** (`$120` / partiya, sekin, pastroq aniqlik)
    2. **Standart Geokimyo** (`$320` / partiya, o'rtacha tezlik va aniqlik)
    3. **Sertifikatlangan Oltin Tahlili** (`$750` / partiya, tez, yuqori aniqlik va mukofot koeffitsiyenti)
- **2-bosqich: Shaxsiy Assay Laboratoriyasi (Own Assay Lab)**
  - Sotib olish narxi: `$12,500`.
  - Sotib olingach: **tahlil mutlaqo bepul (`$0`)**, ancha tezroq va yuqori `g/t` aniqligi (+darajalar bo'yicha kuchaytirish mumkin).

### 3.5. Ekran 5 — Shahar Markazi 3: Kontora (`KontoraScene`)
Bino kesimi (cutaway building) ko'rinishida 4 ta ochiladigan va kuchaytiriladigan xona:
1. **Geologlar Bo'limi (Geologists):** Razvedka tezligini oshiradi (`+15%/lv`) va boy tomir (*Rich Vein*, `1.45x g/t`) topish ehtimolini ko'paytiradi.
2. **Menejerlar Bo'limi (Managers):** Stansiyalarni bosqichma-bosqich avtomatlashtiradi (Lv 1: Kern kesish, Lv 2: Maydalash, Lv 3: Logistika jo'natish, Lv 4: Laboratoriyaga topshirish, Lv 5: Karyer daromadini yig'ish, Lv 6: Global `+20%` unumdorlik).
3. **Savdo Bo'limi (Sales Dept):** Oltin sotish narxi multiplikatorini oshiradi (`+12%/lv`) va davriy maxsus shartnoma bonuslarini faollashtiradi.
4. **Logistika Bo'limi (Logistics):** Yuk mashinalari soni, harakat tezligi va sig'imini oshiradi (`Dala → Baza → Laboratoriya` tashish zanjiri).

---

## 4. Soft-Lock Himoyasi (Anti-Soft-Lock Mechanics)

O'yin boshida o'yinchi barcha pulini ta'mirlash yoki razvedkaga sarflab, tashqi laboratoriya shartnomasiga (`$120`) puli qolmasligi mumkin. Bunday "tupik" (soft-lock) holatining oldini olish uchun:
1. **Favqulodda Xom Kern Sotish:** Markaziy Kern Omborida xom kernlarni qayta ishlamasdan to'g'ridan-to'g'ri xomashyo bozoriga sotish imkoniyati har doim ochiq (`$18 / dona`, 5 talik partiyada `$90`).
2. **Avtomatik Ogohlantirish:** Agar naqd pul eng arzon laboratoriya shartnomasidan (`$120`) kam bo'lsa va omborda xom kern mavjud bo'lsa, HUD'da o'zbek tilida aniq maslahat ko'rsatiladi (*"Pul yetarli emas — xom kernlarni favqulodda sotishingiz mumkin"*).
3. **Bepul Burg'ulash:** 1-burg'ulash uskunasi ish haqi talab qilmaydi, shuning uchun o'yinchi har doim yangi xom kern qazib chiqarishi mumkin.

---

## 5. Offline Daromad va Saqlash (Idle & Persistence)

- **Offline hisob-kitob:** O'yinchi ilovadan chiqib qaytganda, maksimal `8 soat`gacha bo'lgan vaqt uchun `75%` samaradorlik bilan passiv karyer daromadi va faol avtomatlashtirilgan stansiya sikllari hisoblanadi.
- **Avtomatik saqlash:** O'yin holati `localStorage` (va Capacitor muhitida barqaror WebView storage) ga har 5 soniyada hamda muhim harakatlardan so'ng versiyalangan JSON formatida saqlanadi.

---

## 6. Vizual Yo'nalish va Audio (2.5D Isometric Style)

- **Badiiy uslub:** Iliq cho'l va sanoat rang palitrasi (oltin amber `#f59e0b`, chuqur slanets `#0f172a`, qum ocher, sanoat po'lati).
- **Spraytlar:** `src/assets/sprites/` katalogida shaffof fonli 2.5D izometrik PNG aktivlar. Barcha sahnalar CSS transform va GPU-tezlashtirilgan animatsiyalar bilan engine-free ishlaydi (WebGL/Unity yuklamasisiz 60 FPS mobil ishlash).
