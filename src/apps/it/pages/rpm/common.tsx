import { StatusPill } from '../../../../components/ui/StatusPill'

export const monitoringPill = (status: string) => (
  <StatusPill label={status} tone={status === 'Memadai' ? 'green' : status === 'Tidak Memadai' ? 'red' : 'blue'} size="sm" />
)
