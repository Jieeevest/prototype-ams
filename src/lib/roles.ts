const ROLE_EN: Record<string, string> = {
  ATA: 'Audit Team Member (ATA)',
  KTA: 'Audit Team Leader (KTA)',
  MA: 'Audit Manager (MA)',
  KAI: 'Internal Audit Head',
  HOA: 'HOA Admin',
  KDHOA: 'Head of HOA Division',
  ASQ: 'ASQ Division',
  TLASQ: 'ASQ Team Leader',
  KDASQ: 'Head of ASQ Division',
  SKAI: 'SEVP SKAI',
  ADM: 'BRISMA Admin',
  KONS: 'Testing Team (Consultant)',
  PICAU: 'Audit Universe PIC',
  RAAU: 'Audit Universe Reviewer',
  RAMD: 'BRISMA Reviewer',
  PICO: 'Client Owner PIC',
  MKC: 'Client Maker',
  CKC: 'Client Checker',
  SGC: 'Client Signer',
  MKA: 'Auditor Maker',
  CKA: 'Auditor Checker',
  SGA: 'Auditor Signer',
}

const STEP_WORD_EN: Record<string, string> = {
  Persetujuan: 'Approval',
  Validasi: 'Validation',
  Reviu: 'Review',
  Verifikasi: 'Verification',
  Finalisasi: 'Finalization',
  Pengesahan: 'Endorsement',
  'KTA Inisiator': 'Initiating KTA',
}

export const roleNameEn = (code: string, fallback: string) => ROLE_EN[code] ?? fallback

export const stepWordEn = (word: string) => STEP_WORD_EN[word] ?? word
