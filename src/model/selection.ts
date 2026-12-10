import type { ArchNode } from './catalog'

export interface NeighborRef {
  node: ArchNode
  count: number
  edgeId: string
}

export interface NodeSelection {
  type: 'node'
  node: ArchNode
  ancestors: ArchNode[]
  expanded: boolean
  stats: { apis: number; operations: number; issues: number }
  outgoing: NeighborRef[]
  incoming: NeighborRef[]
}

export interface EdgeSelection {
  type: 'edge'
  edgeId: string
  source: ArchNode
  target: ArchNode
  /** Llamadas reales (operación → operación) que agrupa la relación visible. */
  calls: { source: ArchNode; target: ArchNode; protocol: string }[]
}

export type Selection = NodeSelection | EdgeSelection
