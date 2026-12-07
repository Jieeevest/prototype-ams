export interface WorkflowStep {
  role: string
  label?: string
  onApprove?: string
  auto?: boolean
}

export interface Workflow {
  maker: string[]
  makerLabel?: string
  steps: WorkflowStep[]
}

export interface HistoryEntry {
  at: string
  role: string
  user: string
  action: string
  note?: string
}

export interface Role {
  code: string
  name: string
  lini: string
}

export interface User {
  id: string
  name: string
  role: string
  unit: string
  jabatan: string
}

export interface WfCollection {
  coll: string
  type: string
  label: string
  href: string
  kind?: string
  hrefField?: string
}

export interface Comment {
  id: string
  coll: string
  rec: string
  seg: string
  at: string
  user: string
  role: string
  text: string
  done: boolean
}

export interface Session {
  loggedIn?: boolean
  role?: string
}

export interface BaseData {
  roles: Role[]
  users: User[]
  workflows: Record<string, Workflow>
  wfCollections: WfCollection[]
  comments?: Comment[]
  session?: Session
}
