# Booth3D AI Studio

Fondasi awal aplikasi web untuk desain booth pameran 3D berbantuan AI.

## Status saat ini

- [x] Kerangka aplikasi Next.js
- [x] Viewport 3D Three.js dengan komponen contoh terpisah
- [x] Endpoint pemeriksaan kesehatan server
- [x] Endpoint awal untuk status konfigurasi AI
- [ ] Analisis gambar booth dengan AI
- [ ] Konversi hasil analisis menjadi geometri 3D yang lebih detail
- [ ] Manipulasi komponen (move/rotate/scale/explode)
- [ ] Login, database proyek, kuota, dan paket berbayar
- [ ] Ekspor GLB/OBJ dan deployment publik

**Catatan penting:** model yang tampil saat ini hanya contoh geometri dasar. Ini belum merupakan konversi gambar-ke-3D AI yang akurat.

## Menjalankan secara lokal

Persyaratan: Node.js 20.9 atau lebih baru.

```bash
npm install
npm run dev
```

Buka http://localhost:3000.

## Konfigurasi AI

Salin `.env.example` menjadi `.env.local`, lalu isi `GEMINI_API_KEY` di sisi server setelah integrasi AI diimplementasikan. Jangan pernah menaruh API key di variabel `NEXT_PUBLIC_*` atau mengirimkannya ke browser.

## Arsitektur

- Next.js: aplikasi web dan server endpoint.
- Three.js: viewport 3D di browser.
- API route: tempat aman untuk integrasi AI di server.
- Tahap berikutnya: autentikasi dan database, lalu hosting publik.
