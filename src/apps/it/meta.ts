export const IT_STORE_KEY = 'ams-it-proto-v4'

export const IT_WORKFLOW_KEYS = {
  kkpa: (rec: { id: string; byKta?: unknown }) => (rec.byKta ? 'kkpaKta' : 'kkpa'),
  kkpt: (rec: { id: string; byKta?: unknown }) => (rec.byKta ? 'kkptKta' : 'kkpt'),
}
