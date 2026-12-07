export interface TemaNode {
  kode: string
  label: string
}

export interface TemaL2 extends TemaNode {
  l3: TemaNode[]
}

export interface TemaL1 extends TemaNode {
  l2: TemaL2[]
}

const l2 = (kode: string, label: string, l3: string[]): TemaL2 => ({
  kode,
  label,
  l3: l3.map((x, i) => ({ kode: `${kode}.${i + 1}`, label: x })),
})

export const TEMA_TREE: TemaL1[] = [
  {
    kode: '1',
    label: 'People',
    l2: [
      l2('1.1', 'Kompetensi & Pengetahuan', [
        'TNA tidak dilakukan/tidak sesuai',
        'Kurikulum tidak tersedia',
        'Kurikulum tidak update/tidak sesuai DUJ',
        'Gap hardcompetency',
        'Gap softcompetency',
        'Frekuensi training tidak memadai',
        'Belum mendapat training sesuai kebutuhan',
        'Metode training tidak memadai',
        'Pelaksanaan training tidak efektif',
        'Penempatan tidak sesuai kompetensi',
        'Tidak mengakses kebijakan & prosedur',
        'Salah menafsirkan kebijakan & prosedur',
      ]),
      l2('1.2', 'Budaya Kerja', [
        'Peran Culture Leader/Agent tidak optimal',
        'Kurang kesadaran melayani nasabah',
        'Ketidakpedulian atas perbaikan',
        'Kurang motivasi berprestasi',
      ]),
      l2('1.3', 'Ketersediaan SDM', [
        'Transfer knowledge tidak memadai',
        'Kurang pekerja dengan keahlian spesifik',
        'Pemenuhan formasi belum optimal',
        'Turnover tinggi',
      ]),
      l2('1.4', 'Reward dan Punishment', [
        'Ketidakpuasan mekanisme kompensasi',
        'Punishment tidak menimbulkan efek jera',
      ]),
      l2('1.5', 'Human Error', ['Inkonsistensi implementasi kebijakan & prosedur', 'Beban kerja tinggi']),
      l2('1.6', 'Efektivitas Tugas dan Tanggung Jawab (DUJ)', [
        'Ketidakjelasan wewenang & tanggung jawab',
        'Manning analysis tidak memadai',
      ]),
      l2('1.7', 'Komunikasi', ['Komunikasi antar pekerja kurang baik']),
      l2('1.8', 'Integritas Pekerja', [
        'Pelanggaran karena kurangnya integritas atasan',
        'Pelanggaran karena kurangnya integritas pekerja',
        'Kebocoran user dan password',
      ]),
      l2('1.9', 'Peran dan Supervisi Atasan', [
        'Kurangnya supervisi atasan langsung',
        'Kurangnya verifikasi atasan langsung',
      ]),
    ],
  },
  {
    kode: '2',
    label: 'Process',
    l2: [
      l2('2.1', 'Design Kebijakan dan Prosedur', [
        'Belum terdapat kebijakan/prosedur',
        'Tidak jelas/multitafsir',
        'Belum dikinikan/tidak sesuai kompleksitas',
        'Kurang applicable/over control',
        'Ketidakcukupan desain internal control dalam kebijakan',
        'Kebijakan saling bertentangan',
        'Tidak sesuai ketentuan regulator',
      ]),
      l2('2.2', 'Produk/Jasa/Proses Bisnis', [
        'Dokumentasi pengembangan produk tidak memadai',
        'Belum izin regulator',
        'Tidak sesuai izin regulator',
        'Tidak/terlambat dilaporkan ke regulator',
        'Tanpa feasibility study',
        'Belum ada risk assessment',
        'Belum ada kebijakan pencatatan/akuntansi produk',
        'Belum ada aspek perlindungan konsumen',
        'Tidak sesuai perencanaan bisnis',
        'Tidak sesuai pasar sasaran/market timing',
        'Perangkat pendukung belum mengakomodir kebutuhan',
      ]),
      l2('2.3', 'Implementasi Kebijakan dan Prosedur', [
        'Kurang disosialisasikan',
        'Monitoring/evaluasi implementasi tidak memadai',
      ]),
      l2('2.4', 'Legal Aspek', [
        'Belum ada dokumen perjanjian',
        'Posisi BRI dalam PKS tidak mempertimbangkan kepatuhan',
        'Perjanjian tidak update/tidak memadai',
        'Kewenangan penandatangan counterpart tidak sesuai',
        'Pengikatan agunan tidak memadai',
      ]),
      l2('2.5', 'Pelaporan & Monitoring', [
        'Pelaporan tidak tersedia/update/akurat/lengkap',
        'Rekonsiliasi kurang memadai',
        'Monitoring kinerja mitra tidak memadai',
        'Monitoring proses internal tidak memadai',
        'Monitoring distribusi data tidak memadai',
      ]),
      l2('2.6', 'Proses Manajemen Perubahan', [
        'Desain manajemen perubahan kurang memadai',
        'Tidak teridentifikasi/tersinkronisasi oleh pengelola perubahan',
      ]),
      l2('2.7', 'Governance Failure', ['Ketidakcukupan desain mekanisme tata kelola']),
    ],
  },
  {
    kode: '3',
    label: 'System',
    l2: [
      l2('3.1', 'Software', [
        'Pendefinisian kebutuhan',
        'Perencanaan pengembangan',
        'Pengembangan tidak sesuai design',
        'Testing tidak memadai',
        'Variation testing tidak memadai',
        'Maintenance tidak memadai',
        'Perencanaan disposal',
        'Versioning tidak update',
        'Interface kompleks',
        'Kegagalan backup/restore',
        'Kegagalan operasional sistem (otomasi)',
        'Ketidaksesuaian versioning saat deploy',
        'Perbedaan konfigurasi antar environment',
      ]),
      l2('3.2', 'Hardware', [
        'Kebutuhan',
        'Perencanaan implementasi',
        'Implementasi tidak sesuai design',
        'Testing (POC)',
        'Maintenance',
        'Disposal',
        'HVAC failure',
        'Kerusakan hardware',
        'Tidak tersedia/memadai',
        'Kesalahan konfigurasi',
        'Single point of failure',
        'Monitoring kurang memadai',
        'Capacity planning',
      ]),
      l2('3.3', 'Security', [
        'Kesalahan konfigurasi perangkat security',
        'Vulnerability',
        'Aset informasi belum terklasifikasi',
        'Standar keamanan belum diterapkan',
        'Unauthorized access',
        'Perencanaan design security tidak memadai',
      ]),
      l2('3.4', 'Jaringan Komunikasi', [
        'Perangkat tidak tersedia/memadai',
        'Konfigurasi tidak memadai',
        'Capacity planning',
      ]),
      l2('3.5', 'Infrastruktur Pendukung IT', [
        'Kebutuhan',
        'Perencanaan',
        'Implementasi',
        'Testing',
        'Maintenance',
        'Capacity planning',
        'Backup',
        'Kesalahan konfigurasi',
        'Tidak tersedia',
        'Monitoring',
      ]),
      l2('3.6', 'Data dan Informasi', [
        'Validasi input',
        'Assessment data privacy',
        'Pengamanan data',
        'Backup/restore data',
        'Pengolahan data',
        'Arsitektur data',
      ]),
    ],
  },
]

export function temaLabel(kode?: string | null) {
  if (!kode) return ''
  for (const top of TEMA_TREE)
    for (const mid of top.l2) {
      if (mid.kode === kode) return `${mid.kode} ${mid.label}`
      const leaf = mid.l3.find((x) => x.kode === kode)
      if (leaf) return `${leaf.kode} ${leaf.label}`
    }
  return kode
}
