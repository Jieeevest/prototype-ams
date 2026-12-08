import { useState, type ReactNode } from 'react'
import { FileTrigger } from 'react-aria-components'
import { ProposalNote } from '../../../../components/review/Annotations'
import { Button } from '../../../../components/ui/Button'
import { DataTable } from '../../../../components/ui/DataTable'
import { Dialog } from '../../../../components/ui/Dialog'
import { Icon } from '../../../../components/ui/Icon'
import { Callout } from '../../../../components/ui/Panels'
import { Select } from '../../../../components/ui/Select'
import { toast } from '../../../../components/ui/Toast'
import { currentRole } from '../../../../lib/store'
import { UPLOAD_RULES, uploadError } from '../../../../lib/workflow'
import type { Data } from '../../data'

export type UploadKind = 'au' | 'pat' | 'scope' | 'lini1' | 'lini2' | 'mapaScope' | 'mapaCtl'

const UPLOAD_CHECK: Record<UploadKind, { ok: number; rows: Array<[string, string, string]> }> = {
  au: {
    ok: 12,
    rows: [
      ['4', 'Business Cycle', 'Kosong. Wajib diisi dan harus ada di master Business Cycle.'],
      ['7', 'Business Cycle', '"KRD" tidak ada atau tidak aktif di master Business Cycle.'],
    ],
  },
  pat: {
    ok: 9,
    rows: [
      ['3', 'Rasio Bobot Rating Audit', 'Total bobot 90%, harus 100%.'],
      ['9', 'Sub-Cycle', 'KR-05 tidak ada di Audit Universe yang aktif.'],
    ],
  },
  scope: { ok: 3, rows: [['5', 'Sub-Cycle', 'KR-05 tidak ada di Audit Universe yang aktif.']] },
  lini1: { ok: 268, rows: [['41', 'Kode Kontrol', 'MC.KR.X999 tidak ada di ruang lingkup MAPA.'], ['77', 'Hasil CSA', '"Cukup" bukan nilai yang valid (Efektif/Tidak Efektif).']] },
  lini2: { ok: 299, rows: [['12', 'Klasifikasi', 'Kosong. Wajib diisi untuk key control.'], ['205', 'Status Remediasi', 'Gap tercatat tetapi status remediasi kosong.']] },
  mapaScope: { ok: 2, rows: [['4', 'Sub-Cycle', 'MAT-01 tidak ada di ruang lingkup PAT.']] },
  mapaCtl: { ok: 20, rows: [['9', 'Kode Kontrol', 'MC.KR.X410 tidak aktif di Master Data.'], ['15', 'In/Out Scope', 'Out Scope tanpa justifikasi.']] },
}

const TITLES: Record<UploadKind, string> = {
  au: 'Download & Upload Audit Universe',
  pat: 'Upload New PAT',
  scope: 'Upload File Scope Audit',
  lini1: 'Upload CSA Lini 1',
  lini2: 'Upload Hasil Lini 2',
  mapaScope: 'Upload File Ruang Lingkup',
  mapaCtl: 'Upload Daftar Kontrol',
}

const FILE_LABELS: Record<UploadKind, string> = {
  au: 'Upload Data Audit Universe',
  pat: 'Upload File PAT',
  scope: 'Upload File Scope Audit',
  lini1: 'Upload File CSA Lini 1',
  lini2: 'Upload File Hasil Lini 2',
  mapaScope: 'Upload File Ruang Lingkup',
  mapaCtl: 'Upload File Daftar Kontrol',
}

const TEMPLATES: Record<UploadKind, string[]> = {
  au: ['Download Template Create New', 'Download Template Revision'],
  pat: ['Download Template PAT'],
  scope: ['Download Template Scope Audit'],
  lini1: ['Download Template CSA Lini 1'],
  lini2: ['Download Template Hasil Lini 2'],
  mapaScope: ['Download Template Ruang Lingkup'],
  mapaCtl: ['Download Template Daftar Kontrol'],
}

export function canUpload(d: Data) {
  if (currentRole(d) === 'TLASQ') return true
  toast({ tone: 'err', message: 'The PIC Audit Universe (Team Leader ASQ) uploads. Switch role in the top bar.' })
  return false
}

export function UploadDialog({
  kind,
  onClose,
  onUpload,
  preview,
}: {
  kind: UploadKind
  onClose: () => void
  onUpload: (mode: string) => void
  preview: (mode: string) => ReactNode
}) {
  const [file, setFile] = useState<{ name: string; mb: number } | null>(null)
  const [result, setResult] = useState('ok')
  const [mode, setMode] = useState('new')
  const [checked, setChecked] = useState(false)
  const check = UPLOAD_CHECK[kind]
  const fileError = file
    ? uploadError(file.name, file.mb) ?? (/\.xlsx$/i.test(file.name) ? undefined : 'The template is an Excel .xlsx file.')
    : undefined
  const passed = checked && result === 'ok'
  return (
    <Dialog
      isOpen
      wide
      onOpenChange={(open) => !open && onClose()}
      title={TITLES[kind]}
      footer={(close) => (
        <>
          <Button variant="secondary" onPress={close}>
            Close
          </Button>
          <Button
            icon={<Icon name="upload" size={18} />}
            isDisabled={!passed}
            onPress={() => {
              onUpload(mode)
              close()
            }}
          >
            Upload
          </Button>
        </>
      )}
    >
      <p className="m-0">
        {kind === 'au'
          ? 'Unduh template, isi di Excel, lalu unggah kembali. Validasi berjalan sebelum data disimpan.'
          : 'Unduh template, isi di Excel, lalu unggah lagi. File dicek dulu sebelum datanya masuk.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {TEMPLATES[kind].map((t) => (
          <Button
            key={t}
            variant="secondary"
            icon={<Icon name="download" size={18} />}
            onPress={() => toast({ tone: 'info', message: `${t}: the Excel template is simulated in the prototype.` })}
          >
            {t}
          </Button>
        ))}
      </div>
      {kind === 'au' && (
        <Select
          label="Jenis unggahan"
          size="md"
          items={[
            { id: 'new', label: 'Create New (Audit Universe baru)' },
            { id: 'rev', label: 'Revision (Audit Universe terdaftar)' },
          ]}
          value={mode}
          onChange={(k) => {
            setMode(String(k ?? 'new'))
            setChecked(false)
          }}
        />
      )}
      <div className="flex flex-col gap-1 font-sans">
        <span className="text-14 leading-[20px] font-medium text-ink">{FILE_LABELS[kind]}</span>
        <div className="flex flex-wrap items-center gap-2">
          <FileTrigger
            acceptedFileTypes={['.xlsx']}
            onSelect={(files) => {
              const f = files?.[0]
              setFile(f ? { name: f.name, mb: Math.round((f.size / 1048576) * 10) / 10 } : null)
              setChecked(false)
            }}
          >
            <Button
              variant="secondary"
              size="sm"
              icon={<Icon name="upload" size={16} />}
              aria-label={`${FILE_LABELS[kind]}: choose file`}
            >
              Choose file
            </Button>
          </FileTrigger>
          <span className="text-14 text-gray-700">
            {file ? `${file.name} (${file.mb} MB)` : `No file chosen (.xlsx, at most ${UPLOAD_RULES.maxMb} MB)`}
          </span>
        </div>
      </div>
      {fileError && <Callout tone="error">{fileError}</Callout>}
      <Select
        label="Hasil validasi baris (simulasi prototipe)"
        size="md"
        items={[
          { id: 'ok', label: 'Semua baris lolos' },
          { id: 'bad', label: 'Ada baris yang perlu diperbaiki' },
        ]}
        value={result}
        onChange={(k) => {
          setResult(String(k ?? 'ok'))
          setChecked(false)
        }}
      />
      <div>
        <Button
          variant="secondary"
          icon={<Icon name="check" size={18} />}
          isDisabled={!file || !!fileError}
          onPress={() => setChecked(true)}
        >
          Check file
        </Button>
      </div>
      {checked && result !== 'ok' && (
        <>
          <Callout tone="warn">
            <b>{check.ok} baris lolos</b>, {check.rows.length} baris perlu diperbaiki. File tidak disimpan sampai semua baris lolos.
          </Callout>
          <DataTable
            label="Hasil cek file"
            rowKey={(r) => r[0]}
            rows={check.rows}
            columns={[
              { id: 'baris', header: 'Baris', align: 'end', cell: (r) => r[0] },
              { id: 'kolom', header: 'Kolom', cell: (r) => r[1] },
              { id: 'masalah', header: 'Masalah', cell: (r) => r[2] },
            ]}
          />
        </>
      )}
      {passed && (
        <>
          <Callout tone="ok">
            <b>Semua baris lolos.</b> Upload menyimpan data berikut:
          </Callout>
          {preview(mode)}
        </>
      )}
      <ProposalNote>
        Prototipe: isi file tidak dibaca. Batas tipe dan ukuran file berlaku; hasil cek baris dipilih di atas, dan file yang lolos
        menyimpan contoh data tetap. Template dari tender masih berbentuk Audit TI, jadi perlu versi ICoFR dulu (GAP_04 J-2).
      </ProposalNote>
    </Dialog>
  )
}
