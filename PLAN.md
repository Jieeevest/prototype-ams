# Plan Clone — AMS ICoFR + AMS IT Prototype

Sumber: https://ams-icofr-it.noxus.co.id/ (analisis awal 4 Des 2026, analisis ulang 7 Des 2026 setelah situs di-deploy ulang).

Acuan port: snapshot bundle 7 Des 2026 (ICoFR `index-CyfANNoJ.js`, IT `/it/assets/index-BALh8TMa.js`). Kalau situs berubah lagi, sinkronisasinya dijadikan fase terpisah.

## 1. Temuan analisis

| Aspek | Temuan |
|---|---|
| Jenis aplikasi | Dua SPA client-side di satu domain, tanpa backend/API. Login disimulasikan, semua data fiktif. **AMS ICoFR** di `/` (juga melayani `/login`, `/apps`, `/app/:id`). **AMS IT** di `/it/` dengan bundle sendiri. Pindah aplikasi = full page load. AMS NON-IT tetap halaman preview. |
| Stack asli | React 19 + React Router 7 + React Aria Components + StyleX, build Vite. ICoFR: JS 2,1 MB + CSS 104 KB. IT: JS 1,3 MB + CSS 95 KB. Keduanya memakai framework yang sama (shell, ListView, workflow engine, review mode) dan token desain yang identik. |
| Source map | Tidak dipublikasikan, jadi source direkonstruksi dari bundle + screenshot. |
| Font | Inter Variable self-hosted (7 `@font-face`, pola nama file fontsource), tidak lagi Google Fonts. |
| Data | ICoFR: seed 43 koleksi (~226 KB) di `localStorage['ams-icofr-proto-v5']`. IT: seed 30 koleksi (~49 KB) di `ams-it-proto-v4`, sebagian dihitung saat load. Seed ICoFR hasil ekstraksi sudah dicocokkan dengan data live setelah reset: identik. |
| Peran | ICoFR 16 role / 24 user, IT 20 role / 20 user. Default `ATA` (ICoFR: Fajar Nugroho, IT: Dimas Pratama). |
| Fitur global | Header sidebar menampilkan aplikasi aktif, Quick search ⌘K di sidebar, menu bersubjudul, footer Reset data + collapse. Topbar: breadcrumb, Review mode, BRIDex mode, Switch application, notifikasi berbadge (ICoFR), role switcher. Toast, reset data. |

## 2. Perubahan sejak versi 4 Des

| Area | Perubahan | Dampak ke clone |
|---|---|---|
| Token | Warna tetap. Tinggi kontrol turun 4px (40→36, 36→32, 32→28 px), satu token 80→64 px, 1 shadow baru, font Inter Variable | Semua yang sudah dibangun |
| Shell | Header sidebar baru, Quick search pindah ke sidebar, subjudul menu, item baru Scoping Evaluation, footer Reset data + collapse; topbar breadcrumb, bell berbadge | Fase 1 |
| ListView | Toolbar jadi satu baris | Semua halaman list |
| Seed ICoFR | 34 → 43 koleksi (baru: `scoping`, `pegawai`, `lini`, `tema`, `processSummary`, `kkptLalu`, `baDefisiensi`, `lapmon`, `mdSync`); role 14→16, user 17→24, workflow 15→21, KKPA 2→5, KKPT 3→5, LOV 23→48 | Types, dashboard, semua halaman |
| Halaman ICoFR | 2 rute baru: Scoping Evaluation (list + detail) | #38–39 |
| Teks UI ICoFR | 2.717 → 3.924 string (+44%); 160 string lama dihapus, sebagian sudah terpakai di Login, Apps, AU dan PAT | Fase 2–3 |
| AMS IT | Dari halaman preview menjadi aplikasi live: 20 rute, ±1.650 string UI khusus IT | Fase 7–9 |

## 3. Pendekatan

1. Untuk tiap halaman, baca komponen minified di bundle + screenshot referensi, lalu tulis ulang sebagai TSX yang bersih.
2. Class atomic StyleX didekode ke deklarasi CSS lewat CSS asli, lalu diterjemahkan ke utility Tailwind supaya visualnya sama persis.
3. Seed data, anotasi gap/BRD dan icon SVG diekstrak dengan script, bukan diketik ulang.
4. Semua teks UI dipertahankan apa adanya (campuran Inggris/Indonesia seperti aslinya).
5. Snapshot bundle 7 Des (JS, CSS, font, kedua aplikasi) disimpan di project dan bisa dijalankan lokal sebagai pembanding QA, supaya acuan tidak ikut berubah kalau situs di-deploy ulang.

## 4. Stack

| Bagian | Pilihan | Status |
|---|---|---|
| Build | Vite, multi-page (2 entry HTML) | Vite disetujui; multi-page perlu persetujuan (lihat §5) |
| UI lib | React 19 + TypeScript | Disetujui |
| Routing | `react-router` | Disetujui |
| Komponen | `react-aria-components` | Disetujui |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) | Disetujui |
| State | Store `useSyncExternalStore` + localStorage, satu store per aplikasi | Disetujui |
| Tanggal | `@internationalized/date` | Disetujui |
| Font | `@fontsource-variable/inter` (sama dengan asli) | Dependency baru, perlu persetujuan |

Runner: bun (`bun run dev`, `bun run typecheck`).

## 5. Arsitektur dua aplikasi (usulan)

Mengikuti asli: satu project Vite, dua entry HTML, framework bersama.

```
prototype-ams/
├─ index.html          → src/apps/icofr/main.tsx   (/, /login, /apps, /app/:id, /icofr/*)
├─ it/index.html       → src/apps/it/main.tsx      (/it/*)
├─ src/
│  ├─ components/ lib/ styles/   framework bersama: UI, shell, ListView, workflow, review mode
│  ├─ pages/           halaman bersama: Login, Apps, AppPreview (dipasang entry ICoFR)
│  └─ apps/
│     ├─ icofr/        config (prefix, home, menu), data (seed, review, types), pages
│     └─ it/           config, data, pages
├─ tools/reverse/      decoder bundle + generator seed/icon/types
└─ docs/reference/     screenshot + snapshot bundle 7 Des
```

- Setiap entry mendaftarkan konfigurasi aplikasinya (id, prefix, home, inbox, menu) dan store-nya (key, seed) sebelum render, sama seperti `uH`/`cL` (ICoFR) dan `gV`/`DI` (IT) di asli.
- Link antar aplikasi = full page load. Key localStorage bersama: `ams-signed-in`, `ams-review`, `ams-bridex-mode`, `ams-lv-views`, `ams-lv-state`, `ams-side-mini`, `ams-side-closed`.
- Dev server: plugin kecil di `vite.config.ts` supaya deep link `/it/*` melayani `it/index.html`. Saat deploy, hosting perlu rewrite yang sama.
- Halaman ICoFR yang ada (`src/pages`, `src/data`) dipindah ke `src/apps/icofr/`; perubahannya hanya path import.

Alternatif: satu SPA dengan `/icofr` dan `/it` dalam satu router. Dev server lebih sederhana, tapi store dan config harus lewat React context, dan perpindahan aplikasi tidak lagi full page load seperti asli.

## 6. Model data (seed)

| Kelompok | ICoFR (43 koleksi) | AMS IT (29 koleksi + session) |
|---|---|---|
| Konfigurasi | roles 16, users 24, workflows 21, wfCollections 27, lov 48, lini 7, pegawai 16 | roles 20, users 20, workflows 16, wfCollections 22 |
| Master data | businessCycles 5, subCycles 14, businessProcesses 18, risks 19, controls 20, fsli 13, divisi 16, unitKerja 10, itAssets 13, mdSync 1, processSummary 5, tema 2 | risks 4, controls 8, businessProcesses 4, mdUsers 4, itAssets 6, regulasi 3, kebijakan 4, homogenitas 2, unitKerja 5, divisi 4, mdSync 0 |
| Planning | scoping 1, au 4, pat 2, removals 1, milestoneNames 12 | au 7, pat 1, patProjects 3, auLock 1 |
| Fieldwork | mapa 3, kkpa 5, todPoints 6, kke 9, kkpt 5, kkptLalu 2, ptd 1, kkpe 2, baDefisiensi 0, lha 2, meetings 2 | mapa 1, kkpa 2, kkpaSettings 2, kkpt 2, lha 0 |
| Follow-up | rekomendasi 4, ap 4, verif 1, ndpr 1, lapmon 0 | followUps 1, evaluations 0, negotiations 0, lhm 0, reminders 0 |
| Lain-lain | dashboards 3, loginLog 7, comments 3 | – |

Key localStorage khusus aplikasi: ICoFR `ams-icofr-proto-v5`, `ams-notif-seen`, `ams-trail-tab`, `ams-rpm-tab`; IT `ams-it-proto-v4`.

## 7. Rute approval (workflow engine)

**AMS ICoFR (21 rute)**

| Dokumen | Maker | Langkah approval |
|---|---|---|
| Master Data (Business Cycle, Kontrol) | ADM | KDASQ |
| Evaluasi Ruang Lingkup ICoFR | KTA | MA → KAI |
| Audit Universe | TLASQ | KDASQ |
| PAT | TLASQ | KDASQ → KDHOA (otomatis) → KDASQ → SKAI |
| Penghapusan Sub-Cycle PAT | TLASQ | KDASQ |
| MAPA | KTA / HOA | MA → KAI |
| Adendum Ruang Lingkup MAPA (`mapaScope`) | KTA | MA |
| Penghapusan Ruang Lingkup MAPA | KTA | MA |
| KKE ToD / ToE | ATA | KTA → MA |
| KKPA | ATA / KTA | KTA → MA |
| KKPT | ATA | KTA → MA |
| PTD | ATA | KTA → MA |
| KKPE | ATA | KTA → MA |
| Berita Acara Kesepakatan Defisiensi | ATA | KTA → MA → KAI |
| `lhaDraft` | ATA / KTA | KTA |
| `neg` | ATA | KTA → MA → KAI |
| LHA | ATA / KTA | KTA → MA → KAI → SKAI |
| Action Plan | MKC | CSC → SGC → L2 |
| Verifikasi Auditor | ATA | KTA → MA |
| NDPR | ATA | KTA → MA → KAI |
| Laporan Monitoring RPM | ATA | KTA → MA → KAI |

**AMS IT (16 rute)**

| Dokumen | Maker | Langkah approval |
|---|---|---|
| MD Risiko | ADM | RAMD |
| Audit Universe | PICAU | RAAU |
| PAT | ASQ | TLASQ → KDHOA (otomatis) → TLASQ → SKAI |
| Project MAPA | HOA | KDHOA |
| MAPA | KTA | MA → KAI |
| MAPA Perubahan | KTA | MA → KAI |
| KK TOD / TOE | ATA | KTA → MA |
| `kkpaKta` | KTA | MA |
| KKPT | ATA | KTA → MA |
| `kkptKta` | KTA | MA |
| LHA | KTA | MA → KAI |
| RPM negotiation | MKA | KTA → MA |
| RPM client follow-up | MKC | CKC → SGC |
| RPM auditor evaluation | MKA | CKA → SGA |
| Laporan Hasil Monitoring | MKA | KTA → MA |
| `reminder` | MKA | – |

## 8. Shell & fitur global

- **Sidebar ICoFR**: Workspace (Dashboard, My Approvals); Planning (Scoping Evaluation, Audit Universe, PAT); Fieldwork (MAPA, KKPA, KKPT, PTD, LHA, Meetings); Follow-up (Recommendations, Monitoring, LHA Auditee); Library and reference (Catalog, Traceability, ITGC Linkage, Master Data, Audit Trail).
- **Sidebar IT**: Workspace (Dashboard); Planning (Audit Universe, PAT); Fieldwork (MAPA, KKPA, KKPT, LHA); Follow-up (RPM); Library and reference (Master Data, Approval Chains).
- **Sidebar umum**: header aplikasi aktif, Quick search ⌘K, subjudul menu, mode mini, grup bisa ditutup, drawer di mobile, footer Reset data + collapse. Highlight aktif dipetakan (`/kke` → KKPA, `/kkpe` → PTD, `/ap` → Recommendations).
- **Topbar**: breadcrumb, Review mode, BRIDex mode, Switch application (`/apps`), notifikasi (ICoFR), role switcher.
- **Guard**: `/` → dashboard kalau sudah login, kalau belum ke `/login`; `*` → `/icofr/dashboard`; rute `/it/*` yang tidak dikenal → `/it/dashboard`.

## 9. Tabel halaman

Bobot: S = kecil, M = sedang, L = besar, XL = sangat besar. Status: **Sinkron** = sudah dibangun dari versi 4 Des, perlu disamakan dengan versi 7 Des; **Baru** = rute baru; **Belum** = belum dibangun.

**AMS ICoFR dan halaman bersama (39 halaman)**

| # | Route | Halaman | Tipe | Isi utama | Bobot | Fase | Status |
|---|---|---|---|---|---|---|---|
| 1 | `/login` | Login | Khusus | Panel brand + 3 fase audit, form PN/password simulasi, layar loading | M | S2 | Sinkron |
| 2 | `/apps` | Pilih aplikasi | Khusus | 3 kartu: AMS IT (live), AMS ICoFR, AMS NON-IT (preview); shortcut "Waiting on you" | S | S2 | Sinkron |
| 3 | `/app/:id` | Preview NON-IT | Khusus | Halaman "not part of the prototype" | S | S2 | Sinkron |
| 4 | `/icofr/dashboard` | Dashboard (Audit cycle 2027) | Dashboard | Pipeline 9 tahap (termasuk Scoping) + KPI manning, Waiting on you per role, uji kontrol ToD/ToE, temuan per severity, timeline remediasi | L | S2 | Sinkron |
| 5 | `/icofr/inbox` | My Approvals | Khusus | Tab per role + jumlah antrean, cari/filter/urut, approve/return dengan catatan | L | S2 | Sinkron |
| 6 | `/icofr/au` | Audit Universe | List | ListView, Download & Upload, Create New | M | S2 | Sinkron |
| 7 | `/icofr/au/:id` | Detail Audit Universe | Detail | 3 step: Informasi · Ruang Lingkup · Indikasi Risiko | M | S2 | Sinkron |
| 8 | `/icofr/pat` | PAT | List | ListView, Upload / Create PAT | S | S2 | Sinkron |
| 9 | `/icofr/pat/:id` | Detail PAT | Detail | 4 step: Informasi (rasio bobot) · Ruang Lingkup (4 tab + penghapusan sub-cycle) · Proyek MAPA · Manning Analysis | XL | S2 | Sinkron |
| 10 | `/icofr/mapa` | MAPA | List | ListView, filter PAT | S | 4 | Belum |
| 11 | `/icofr/mapa/:id` | Detail MAPA | Detail | 8 step: Informasi · Ruang Lingkup · Kontrol · KKPA · Jadwal dan Sumber Daya · Surat Tugas · Meeting · Temuan dan Laporan | XL | 4 | Belum |
| 12 | `/icofr/kkpa` | KKPA | List | ListView, filter MAPA | S | 4 | Belum |
| 13 | `/icofr/kkpa/:id` | Detail KKPA | Detail | 4 step: Informasi · Ruang Lingkup · Pengujian · Dokumen KKPA | L | 4 | Belum |
| 14 | `/icofr/kke/:id` | KKE ToD / ToE | Detail | Kontrol, Walkthrough, Persiapan Pengujian (populasi & sampel), Lokasi Sampel, Pengujian ToE (Interim/Year-End), Reviu, Kertas Kerja DCP, Temuan | XL | 4 | Belum |
| 15 | `/icofr/kkpt` | KKPT | List | ListView, filter MAPA + KKPA, status dokumen vs remediasi | M | 4 | Belum |
| 16 | `/icofr/kkpt/:id` | Detail KKPT | Detail | 4 step: Temuan · Analisis · Rekomendasi · Monitoring | XL | 4 | Belum |
| 17 | `/icofr/ptd` | PTD | List | ListView, Create New PTD | S | 4 | Belum |
| 18 | `/icofr/ptd/:id` | Detail PTD | Detail | 4 step: Informasi · Eksposur (KKPE) · Tingkat Defisiensi KKPE · Tingkat Defisiensi FSLI | L | 4 | Belum |
| 19 | `/icofr/kkpe/:id` | Detail KKPE | Detail | 4 step: Informasi · Eksposur · Kuantifikasi · Tingkat Defisiensi | L | 4 | Belum |
| 20 | `/icofr/lha` | LHA | List | ListView, Create LHA | S | 4 | Belum |
| 21 | `/icofr/lha/:id` | Detail LHA | Detail | Informasi s.d. Exit Meeting + pratinjau dokumen laporan, Send to DiO | XL | 4 | Belum |
| 22 | `/icofr/meeting` | Meetings | List | ListView, catat meeting (ATA/KTA) | S | 4 | Belum |
| 23 | `/icofr/meeting/:id` | Detail Meeting | Detail | Informasi, notulen & tindak lanjut, daftar hadir, cetak | S | 4 | Belum |
| 24 | `/icofr/rpm` | Recommendations & Action Plans | List | 3 tab: Recommendations · Action Plans · Inbox Klien | M | 5 | Belum |
| 25 | `/icofr/rpm/rek/:id` | Detail Rekomendasi | Detail | 3 step: Rekomendasi · Stakeholders · Action Plan | M | 5 | Belum |
| 26 | `/icofr/rpm/ap/:id` | Detail Action Plan | Detail | 5 step: Action Plan · Tindak Lanjut · Negosiasi · Pemantauan · Verifikasi Auditor | L | 5 | Belum |
| 27 | `/icofr/rpm/monitoring` | Remediation Monitoring | List | AP terbuka (sisa hari), Generate NDPR, histori NDPR/NDTPR, Laporan Monitoring RPM | M | 5 | Belum |
| 28 | `/icofr/auditee` | LHA Auditee | List | ListView LHA terkirim via DiO (sesuai role) | S | 5 | Belum |
| 29 | `/icofr/auditee/:id` | Detail LHA Auditee | Detail | Info pengiriman, laporan read-only, disposisi, unduh watermark | M | 5 | Belum |
| 30 | `/icofr/catalog` | Catalog | List | ListView dokumen final (PAT/EWP/RPM) + retensi | S | 6 | Belum |
| 31 | `/icofr/trace` | Traceability | Khusus | Pilih KKPT, rantai Business Cycle s.d. Action Plan (timeline + tabel) | M | 6 | Belum |
| 32 | `/icofr/itgc` | ITGC Linkage | Khusus | KPI, cakupan ITGC per aplikasi, dampak ke kontrol ICoFR | M | 6 | Belum |
| 33 | `/icofr/ref` · `/icofr/ref/:type` | Master Data | List | Tab per entitas master data; Sync from IRMS | L | 6 | Belum |
| 34 | `/icofr/ref/:type/:id` | Detail Master Data | Detail | Record master data + approval | M | 6 | Belum |
| 35 | `/icofr/audit-trail` | Audit Trail | List | 2 tab: Aktivitas · Login & perangkat | M | 6 | Belum |
| 36 | `/icofr/dashboards` | Manage Dashboards | Khusus | Tabel dashboard (sumber, embed ID, pembaca, aktif/nonaktif). Tidak ada di sidebar | S | 6 | Belum |
| 37 | `/icofr/playground` | Playground | Khusus | Query SQL preset, Run and log, tabel hasil + bar. Tidak ada di sidebar | S | 6 | Belum |
| 38 | `/icofr/scoping` | Scoping Evaluation | List | ListView: nomor, nama evaluasi, tahun buku, observasi (berulang), status, tanggapan Lini 2 | S | S2 | Baru |
| 39 | `/icofr/scoping/:id` | Detail Evaluasi Ruang Lingkup | Detail | Informasi (KK penentuan ruang lingkup Lini 2, evaluator KTA, reviewer MA, nota dinas) · Overall Materiality · Performance Materiality; approval KTA → MA → KAI | L | S2 | Baru |

**AMS IT (19 halaman)**

| # | Route | Halaman | Tipe | Isi utama | Bobot | Fase |
|---|---|---|---|---|---|---|
| IT-1 | `/it/dashboard` | Dashboard | Dashboard | Posisi dokumen per modul (jumlah record/approved), Waiting on you per role, tenggat remediasi, temuan approved per kategori (Major/Moderate/Minor), temuan berulang | M | 7 |
| IT-2 | `/it/chains` | Approval Chains | Khusus | Rute approval per dokumen, tanda "Differs from SOP" | S | 7 |
| IT-3 | `/it/au` | Audit Universe | List | ListView (tipe, MARCI, next year, approval, status aktif) + matriks MARCI | M | 7 |
| IT-4 | `/it/au/:id` | Detail Audit Universe | Detail | 4 step: Informasi · Ruang Lingkup (business process + IT asset) · Parameter (penilaian risiko bank) · Skor dan MARCI | L | 7 |
| IT-5 | `/it/pat` | PAT | List | ListView | S | 7 |
| IT-6 | `/it/pat/:id` | Detail PAT | Detail | Persiapan, rasio bobot rating audit, Audit Universe, Informasi PAT, project MAPA | XL | 7 |
| IT-7 | `/it/mapa` | MAPA | List | Project MAPA dari PAT + ListView, timeline elapsed | S | 8 |
| IT-8 | `/it/mapa/:id` | Detail MAPA | Detail | 7 step: Informasi · Objek Audit · Kontrol · Homogenitas · Anggaran dan Manning · KKPA · Entrance Meeting | XL | 8 |
| IT-9 | `/it/kkpa` | KKPA | List | ListView + aturan pengujian (BRD vs SOP Modul 4: model TOD, kapan TOE) | M | 8 |
| IT-10 | `/it/kkpa/:id` | Detail KKPA | Detail | Informasi, penugasan audit, ringkasan kemajuan (kontrol, TOD/TOE efektif), langkah KKPA | L | 8 |
| IT-11 | `/it/kkpt` | KKPT | List | ListView (tahun, kategori, status), kelengkapan KKPT | S | 8 |
| IT-12 | `/it/kkpt/:id` | Detail KKPT | Detail | 3 step: Analisis · Dampak dan Kemungkinan · Rekomendasi | L | 8 |
| IT-13 | `/it/lha` | LHA | List | MAPA siap dilaporkan + ListView LHA | S | 8 |
| IT-14 | `/it/lha/:id` | Detail LHA | Detail | Informasi, dari pengujian ke temuan, tim audit, kesiapan dokumen, realisasi anggaran, Surat Hasil Audit | L | 8 |
| IT-15 | `/it/rpm` | RPM | List | Action plan (Memadai / Dalam Pemantauan / Tidak Memadai), outstanding ≤30 hari atau lewat tenggat, Laporan Hasil Monitoring, pemilik temuan terbuka | M | 9 |
| IT-16 | `/it/rpm/:id` | Detail RPM (temuan) | Detail | Action plan, rekomendasi, tanggapan klien vs auditor | M | 9 |
| IT-17 | `/it/rpm/lhm/:id` | Detail LHM | Detail | Laporan Hasil Monitoring: pemilik kontrol, rute persetujuan, isi laporan | S | 9 |
| IT-18 | `/it/ref` · `/it/ref/:type` | Master Data | List | Tab: Risiko · Kontrol · Business Process · User · IT Asset · Regulasi · Kebijakan · Homogenitas · Unit Kerja · Divisi | L | 9 |
| IT-19 | `/it/ref/:type/:id` | Detail Master Data | Detail | Record master data + approval | M | 9 |

Redirect IT: rute lain di `/it/*` → `/it/dashboard`. Modul yang ditandai belum dibangun memakai halaman "Not built yet" (saat ini semua modul sudah dibangun).

Ringkasan: 58 halaman = 39 ICoFR/bersama + 19 IT. Halaman XL: detail PAT, MAPA, KKE, KKPT, LHA (ICoFR) serta detail PAT dan MAPA (IT).

## 10. Fase pengerjaan

| Fase | Isi | Output yang bisa dicek | Status |
|---|---|---|---|
| 0. Persiapan | Init Vite + TS + Tailwind, ekstraksi seed/gaps/icon/token | Project jalan | Selesai (versi 4 Des) |
| 1. Fondasi | UI primitives, store/session/workflow, AppShell, ListView, DetailLayout | Shell lengkap | Selesai (versi 4 Des) |
| 2. Entry & Workspace | Halaman #1–5 | Login sampai approval desk | Selesai (versi 4 Des) |
| 3. Planning ICoFR | Halaman #6–9 | AU & PAT + approval | Kode selesai (versi 4 Des); QA digabung ke S2 |
| S1. Sinkron fondasi | Snapshot bundle + tool ke project; restruktur multi-app + Vite multi-page; ekstraksi ulang seed/review/icon/types ICoFR dan IT; token + font; shell baru; ListView dan komponen bersama | Shell ICoFR identik dengan versi 7 Des; `/it/` jalan dengan shell IT | Berikutnya |
| S2. Sinkron halaman | #1–9 ke versi 7 Des + Scoping Evaluation #38–39 | #1–9 dan #38–39 identik | |
| 4. Fieldwork ICoFR | #10–23 | Alur MAPA → KKPA → KKE → KKPT → PTD/KKPE → LHA | |
| 5. Follow-up ICoFR | #24–29 | Rekomendasi, action plan, monitoring, auditee | |
| 6. Library ICoFR | #30–37 | Katalog, trace, ITGC, master data, audit trail | |
| 7. AMS IT Planning | IT-1 s.d. IT-6 | Dashboard, Approval Chains, AU, PAT | |
| 8. AMS IT Fieldwork | IT-7 s.d. IT-14 | MAPA → KKPA → KKPT → LHA | |
| 9. AMS IT Follow-up & Library | IT-15 s.d. IT-19 | RPM, LHM, Master Data | |
| 10. QA paritas | Kedua aplikasi: screenshot per route vs snapshot 7 Des, responsive (drawer mobile), keyboard | Daftar selisih visual yang tersisa | |

Setiap akhir fase berhenti untuk review sebelum lanjut.

## 11. Keputusan yang perlu dikonfirmasi

Sudah disetujui: stack, clone penuh (termasuk Review mode dan semua alur approval), TypeScript, `@internationalized/date`, acuan versi terbaru + AMS IT.

1. **Arsitektur**: Vite multi-page + pindah halaman ICoFR ke `src/apps/icofr/` (rekomendasi, §5), atau satu SPA.
2. **Font**: tambah dependency `@fontsource-variable/inter` supaya render teks sama dengan asli.
3. **Arsip acuan**: simpan snapshot bundle 7 Des (±3,6 MB kode minified + font) di `docs/reference/bundles/` dan tool decoder di `tools/reverse/` dalam project.
4. **Lockfile**: tetap `package-lock.json` dengan bun sebagai runner, atau pindah ke `bun.lock`.
