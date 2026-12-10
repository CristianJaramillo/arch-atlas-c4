/**
 * Modelo de arquitectura construido a partir de `api-catalog.json`.
 *
 * Jerarquía (BIAN → C4):
 *   Business Area    → frontera empresarial  (C4: Enterprise boundary)
 *   Business Domain  → frontera              (C4: boundary)
 *   Service Domain   → sistema               (C4: Software System)
 *   API              → contenedor            (C4: Container)
 *   Operación        → componente            (C4: Component)
 */
import rawCatalog from '../resources/api-catalog.json'

export type Layer = 'RECEPTION' | 'BUSINESS' | 'DOMAIN' | 'PROXY'
export type NodeKind = 'area' | 'domain' | 'serviceDomain' | 'api' | 'operation'

export interface ArchNode {
  id: string
  kind: NodeKind
  name: string
  parentId: string | null
  children: string[]
  depth: number
  layer?: Layer
  description?: string
  /** Operaciones: método HTTP, ruta completa y reglas de gobierno incumplidas. */
  method?: string
  fullPath?: string
  issues?: string
  /** APIs: especificación, versión, basePath y repositorios. */
  specification?: string
  version?: string
  basePath?: string
  repositories?: string[]
}

export interface ArchRelation {
  source: string
  target: string
  protocol: string
}

export interface ArchModel {
  nodes: Map<string, ArchNode>
  roots: string[]
  relations: ArchRelation[]
}

// --- Forma del JSON de entrada (solo los campos que se usan) -----------------

interface RawStereotype {
  name: string
  stereotype: 'BusinessArea' | 'ServiceDomain'
  isPartOf?: string
  composedOf?: string[]
  slug: string
}

interface RawApi {
  name: string
  type: Layer
  specification: string
  version: string
  basePath: string
  repositories?: { url: string }[]
  data: { id: string; parent: string }
}

interface RawOperation {
  type: Layer
  operationId: string
  method: string
  fullPath: string
  description: string
  errors: string
  data: { id: string; parent: string }
}

interface RawCatalog {
  apis: RawApi[]
  apiOperations: RawOperation[]
  stereotypes: RawStereotype[]
  edges: { data: { source: string; target: string; label?: string } }[]
}

const UNASSIGNED_AREA_ID = 'area:unassigned'

const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

export function buildModel(catalog: RawCatalog = rawCatalog as unknown as RawCatalog): ArchModel {
  const nodes = new Map<string, ArchNode>()

  const add = (node: Omit<ArchNode, 'children' | 'depth'>) => {
    if (nodes.has(node.id)) return nodes.get(node.id)!
    const created: ArchNode = { ...node, children: [], depth: 0 }
    nodes.set(node.id, created)
    return created
  }

  // El catálogo repite cada estereotipo una vez por API: se deduplica por slug.
  const stereotypes = new Map<string, RawStereotype>()
  for (const s of catalog.stereotypes) stereotypes.set(s.slug, s)

  // 1. Business Areas y el índice Business Domain → Business Area.
  const domainToArea = new Map<string, string>()
  for (const s of stereotypes.values()) {
    if (s.stereotype !== 'BusinessArea') continue
    add({ id: s.slug, kind: 'area', name: s.name, parentId: null })
    for (const domain of s.composedOf ?? []) domainToArea.set(domain, s.slug)
  }

  // 2. Business Domains (derivados de `isPartOf`) y Service Domains.
  for (const s of stereotypes.values()) {
    if (s.stereotype !== 'ServiceDomain') continue
    const domainName = s.isPartOf ?? 'Sin Business Domain'
    let areaId = domainToArea.get(domainName)
    if (!areaId) {
      // Business Domain cuya Business Area no viene en el catálogo.
      areaId = UNASSIGNED_AREA_ID
      add({ id: areaId, kind: 'area', name: 'Sin Business Area en catálogo', parentId: null })
    }
    const domainId = `domain:${slugify(domainName)}`
    add({ id: domainId, kind: 'domain', name: domainName, parentId: areaId })
    add({ id: s.slug, kind: 'serviceDomain', name: s.name, parentId: domainId })
  }

  // 3. APIs (contenedores).
  for (const api of catalog.apis) {
    add({
      id: api.data.id,
      kind: 'api',
      name: api.name,
      parentId: api.data.parent,
      layer: api.type,
      specification: api.specification,
      version: api.version,
      basePath: api.basePath,
      repositories: (api.repositories ?? []).map((r) => r.url),
    })
  }

  // 4. Operaciones (componentes).
  for (const op of catalog.apiOperations) {
    add({
      id: op.data.id,
      kind: 'operation',
      name: op.operationId,
      parentId: op.data.parent,
      layer: op.type,
      description: op.description,
      method: op.method,
      fullPath: op.fullPath,
      issues: op.errors || undefined,
    })
  }

  // Enlazar hijos y calcular profundidad.
  const roots: string[] = []
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    if (parent) parent.children.push(node.id)
    else {
      node.parentId = null
      roots.push(node.id)
    }
  }
  const setDepth = (id: string, depth: number) => {
    const node = nodes.get(id)!
    node.depth = depth
    node.children.forEach((c) => setDepth(c, depth + 1))
  }
  roots.forEach((r) => setDepth(r, 0))

  const relations = catalog.edges
    .map((e) => ({ source: e.data.source, target: e.data.target, protocol: e.data.label ?? 'HTTPS' }))
    .filter((r) => nodes.has(r.source) && nodes.has(r.target))

  return { nodes, roots, relations }
}

/** Cadena de ancestros, de la raíz al padre directo. */
export function ancestorsOf(model: ArchModel, id: string): ArchNode[] {
  const chain: ArchNode[] = []
  let current = model.nodes.get(id)?.parentId
  while (current) {
    const node = model.nodes.get(current)!
    chain.unshift(node)
    current = node.parentId
  }
  return chain
}

/** Todas las operaciones (hojas) bajo un nodo, incluido él mismo si es operación. */
export function operationsUnder(model: ArchModel, id: string): ArchNode[] {
  const node = model.nodes.get(id)!
  if (node.kind === 'operation') return [node]
  return node.children.flatMap((c) => operationsUnder(model, c))
}
