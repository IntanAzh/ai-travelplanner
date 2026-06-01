# AI Travel Planner

AI Travel Planner adalah prototype lokal untuk membuat itinerary perjalanan berbahasa Indonesia. Aplikasi ini menggabungkan input user, data destinasi dari OpenTripMap, data cuaca dari OpenWeather, dataset wisata CSV dari Kaggle yang disimpan ke SQLite, lalu mengirim konteks tersebut ke Gemini API.

Project ini tidak memakai login, payment, deploy, atau booking real. Fokusnya adalah perencanaan perjalanan berbasis data yang transparan.

## Tools yang Digunakan

- Backend: Node.js + Express
- Frontend: HTML, CSS, JavaScript
- AI: Gemini API melalui package `@google/genai`
- Data wisata nyata: OpenTripMap API
- Data cuaca nyata: OpenWeather API
- Dataset tambahan: Kaggle CSV
- Dataset hotel: CSV dan XLSX lokal
- Database lokal: SQLite
- Environment variable: dotenv

## Catatan React, shadcn, Tailwind, dan TypeScript

Project aktif saat ini masih memakai HTML, CSS, dan JavaScript biasa di folder `public/`, jadi belum menjalankan React, Tailwind CSS, TypeScript, atau shadcn/ui.

Komponen referensi React sudah disimpan di:

```text
components/ui/modern-hero-section.tsx
components/modern-hero-demo.tsx
lib/utils.ts
```

Default path komponen shadcn adalah:

```text
components/ui
```

Folder ini penting karena import shadcn umumnya memakai pola `@/components/ui/...`. Jika folder komponen berbeda, import alias harus diubah di `tsconfig.json` dan komponen shadcn akan lebih sulit dipakai ulang.

Styles aktif project sekarang ada di:

```text
public/style.css
```

Jika ingin migrasi ke React + shadcn + Tailwind + TypeScript, buat project frontend terpisah atau migrasikan frontend dengan perintah seperti:

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
npx shadcn@latest init
```

Setelah itu, salin `components/ui/modern-hero-section.tsx`, `components/modern-hero-demo.tsx`, dan `lib/utils.ts` ke project React tersebut. Pastikan alias `@/*` mengarah ke root source yang benar.

## Struktur Project

```text
ai-travel-planner/
├── server.js
├── package.json
├── .env.example
├── README.md
├── data/
│   ├── tourism_dataset.csv
│   ├── bali_tourist_destination.csv
│   ├── package_tourism.csv
│   ├── kayak_hotel_price_summary_ai_travelplanner.csv
│   ├── kayak_hotel_prices_ai_travelplanner.csv
│   ├── Hotel_Yogyakarta_Traveloka.csv
│   ├── data_hotel_lombok_2.csv
│   └── HotelFinalDataset.xlsx
├── database/
│   └── travel.db
├── public/
│   ├── index.html
│   ├── style.css
│   └── script.js
└── src/
    ├── services/
    │   ├── geminiService.js
    │   ├── openTripMapService.js
    │   ├── openWeatherService.js
    │   └── kaggleDataService.js
    ├── database/
    │   └── sqliteService.js
    └── utils/
        └── promptBuilder.js
```

## Cara Install

Pastikan Node.js sudah terpasang, lalu jalankan:

```bash
npm install
```

## Cara Mendapatkan API Key

1. Gemini API
   - Buka Google AI Studio.
   - Buat API key Gemini.
   - Masukkan ke `GEMINI_API_KEY`.

2. OpenTripMap API
   - Daftar di OpenTripMap.
   - Buat API key.
   - Masukkan ke `OPENTRIPMAP_API_KEY`.

3. OpenWeather API
   - Daftar di OpenWeather.
   - Buat API key untuk Current/Forecast API.
   - Masukkan ke `OPENWEATHER_API_KEY`.

## Cara Mengisi `.env`

Buat file `.env` di root project dengan menyalin isi `.env.example`:

```env
PORT=3000
GEMINI_API_KEY=isi_api_key_gemini
GEMINI_MODEL=gemini-3-flash-preview
OPENTRIPMAP_API_KEY=isi_api_key_opentripmap
OPENWEATHER_API_KEY=isi_api_key_openweather
DATABASE_URL=./database/travel.db
```

Jangan hardcode API key di file JavaScript. Semua key dibaca dari `.env`. Model Gemini juga bisa diganti lewat `GEMINI_MODEL`; default project memakai `gemini-3-flash-preview`.

## Cara Menaruh Dataset CSV

Letakkan dataset Kaggle pada folder:

```text
data/
```

Project ini sudah mendukung beberapa file CSV di folder `data/`. File yang saat ini dipakai:

```text
data/bali_tourist_destination.csv
data/package_tourism.csv
data/kayak_hotel_price_summary_ai_travelplanner.csv
data/kayak_hotel_prices_ai_travelplanner.csv
data/Hotel_Yogyakarta_Traveloka.csv
data/data_hotel_lombok_2.csv
data/HotelFinalDataset.xlsx
```

File template `data/tourism_dataset.csv` juga tersedia dengan header berikut:

```csv
city,name,category,description,estimated_cost,ideal_duration,interest_tags
```

Service CSV juga mencoba membaca beberapa nama kolom umum lain, seperti `Place_Name`, `Category`, `Description`, `Price`, `Kota`, `Nama`, `Kategori`, dan `Deskripsi`.

Untuk dataset Bali, service membaca kolom seperti `nama_tempat_wisata`, `kategori`, `kecamatan`, `kabupaten_kota`, `rating`, `jumlah_rating`, `latitude`, `longitude`, dan `link_google_maps`.

Untuk `package_tourism.csv`, service membaca kolom `City` dan `Place_Tourism1` sampai `Place_Tourism5`, lalu menyimpan setiap tempat sebagai data paket wisata di SQLite.

Jika file CSV belum tersedia atau hanya ada template kosong, aplikasi tetap berjalan, tetapi hasil AI akan menampilkan catatan bahwa dataset Kaggle belum tersedia.

## Dataset Hotel

Project membaca dataset hotel dari CSV dan XLSX di folder `data/`, lalu menyimpannya ke SQLite pada tabel hotel. Data ini dipakai untuk menambahkan nama hotel yang direkomendasikan dan kisaran harga hotel pada hasil itinerary.

File hotel yang didukung saat ini:

```text
data/kayak_hotel_price_summary_ai_travelplanner.csv
data/kayak_hotel_prices_ai_travelplanner.csv
data/Hotel_Yogyakarta_Traveloka.csv
data/data_hotel_lombok_2.csv
data/HotelFinalDataset.xlsx
```

Catatan penting:

- Harga hotel berasal dari dataset observasi, bukan harga booking real-time.
- Harga dapat berubah tergantung tanggal, platform, pajak, promo, dan ketersediaan.
- Jika kota tujuan tidak ada di dataset hotel, AI akan menjelaskan bahwa data hotel terbatas.
- Aplikasi tidak melakukan booking hotel.

## Cara Menjalankan Project

```bash
node server.js
```

Buka browser:

```text
http://localhost:3000
```

Saat server berjalan, SQLite akan membuat database lokal di:

```text
database/travel.db
```

## Contoh Input

- Tujuan perjalanan: Bandung
- Tanggal mulai: 2026-06-10
- Durasi perjalanan: 3
- Budget total: 3000000
- Jumlah orang: 2
- Minat wisata: alam, kuliner, budaya
- Gaya perjalanan: seimbang
- Transportasi pilihan: mobil pribadi

## Fitur yang Tersedia

- Homepage modern bertema AI Travel Planner.
- Form perjalanan lengkap.
- Generate itinerary dengan Gemini.
- Pengambilan destinasi dari OpenTripMap berdasarkan tujuan.
- Pengambilan prakiraan cuaca dari OpenWeather.
- Import dataset Kaggle CSV ke SQLite.
- Pencarian dataset relevan berdasarkan tujuan dan minat.
- Rekomendasi nama hotel dan kisaran harga dari dataset hotel lokal.
- Output AI berisi:
  - Ringkasan perjalanan
  - Analisis kebutuhan user
  - Rekomendasi destinasi
  - Rekomendasi aktivitas
  - Itinerary harian
  - Rekomendasi hotel dan kisaran harga
  - Estimasi budget
  - Saran berdasarkan cuaca
  - Tips perjalanan
- Chatbot diskusi setelah itinerary dibuat.
- Loading state dan error handling.
- Tampilan responsive desktop dan mobile.

## Batasan Project

- Prototype ini berjalan lokal dan belum memiliki autentikasi.
- Tidak melakukan booking real, pembayaran, atau pengecekan ketersediaan tiket/hotel.
- Estimasi budget dari AI bersifat perencanaan, bukan harga real-time.
- Data cuaca dari OpenWeather forecast terbatas pada periode yang didukung API.
- OpenTripMap bisa mengembalikan data terbatas untuk kota tertentu.
- Dataset Kaggle harus disediakan sendiri dalam `data/tourism_dataset.csv`.
- Dataset hotel adalah data observasi lokal, bukan inventori penuh hotel dan bukan harga real-time.
- Jika API key tidak diisi, bagian data terkait akan gagal dan error akan ditampilkan dengan jelas.

## Cara Testing Manual

1. Jalankan `npm install`.
2. Buat file `.env` dan isi API key.
3. Letakkan dataset Kaggle CSV di `data/tourism_dataset.csv`.
4. Jalankan `node server.js`.
5. Buka `http://localhost:3000`.
6. Isi form perjalanan dan klik `Generate Travel Planner`.
7. Periksa status sumber data di panel hasil.
8. Setelah itinerary muncul, coba chatbot dengan pertanyaan seperti:

```text
Bisa ubah itinerary agar lebih hemat dan cocok kalau hujan?
```
