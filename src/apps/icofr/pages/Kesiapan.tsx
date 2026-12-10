import { Navigate } from 'react-router'
import { useData } from '../data'
import { mapaOfProject, useProjectFilter } from '../project'

export function KesiapanList() {
  const d = useData()
  const { project } = useProjectFilter()
  const mapa = mapaOfProject(d, project?.id)
  return <Navigate to={mapa ? `/icofr/mapa/${mapa.id}?step=kesiapan` : '/icofr/mapa'} replace />
}
