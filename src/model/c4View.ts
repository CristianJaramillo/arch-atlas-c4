/**
 * Proyección del modelo a una vista C4 según qué nodos están expandidos.
 *
 * - Un nodo es visible si todos sus ancestros están expandidos.
 * - Un nodo expandido con hijos se dibuja como frontera (nodo compuesto).
 * - Las relaciones entre operaciones se "elevan" al ancestro visible más
 *   cercano de cada extremo y se agrupan, de modo que al colapsar un nodo
 *   sus relaciones siguen viéndose (con el número de llamadas que agrupan).
 */
import type { ElementDefinition } from 'cytoscape'
import type { ArchModel, ArchNode, NodeKind } from './catalog'
import { ELEMENT_SHAPES } from './c4Shapes'

export const KIND_LABEL: Record<NodeKind, string> = {
  person: 'Persona',
  externalSystem: 'Sistema externo',
  area: 'Business Area',
  domain: 'Business Domain',
  serviceDomain: 'Service Domain',
  api: 'Contenedor: API',
  container: 'Contenedor',
  operation: 'Componente: Operación',
}

/** Nivel C4 de cada tipo de elemento: se ve cuando el nivel activo lo supera. */
export const KIND_LEVEL: Record<NodeKind, number> = {
  person: 0,
  externalSystem: 0,
  area: 0,
  domain: 1,
  serviceDomain: 2,
  api: 3,
  container: 3,
  operation: 4,
}

/**
 * Los cuatro diagramas del modelo C4 (https://c4model.com/diagrams).
 * Los tres primeros son niveles del grafo (cuánto se expande); Code View cambia
 * a un diagrama de secuencia Mermaid de una operación. Los niveles intermedios
 * (Business Domain, Service Domain) siguen disponibles con doble clic.
 */
export const C4_LEVELS = [
  { id: 'system', label: 'System View', title: 'Contexto: personas, sistemas (Business Areas) y sistemas externos', level: 0 },
  { id: 'container', label: 'Container View', title: 'Contenedores: APIs, bases de datos, brokers y aplicaciones', level: 3 },
  { id: 'component', label: 'Component View', title: 'Componentes: operaciones de cada API', level: 4 },
  { id: 'code', label: 'Code View', title: 'Código: diagrama de secuencia (Mermaid) de una operación', level: null },
] as const

export const LEAF_SIZE: Record<NodeKind, { w: number; h: number }> = {
  person: { w: 210, h: 190 },
  externalSystem: { w: 260, h: 120 },
  area: { w: 260, h: 120 },
  domain: { w: 250, h: 115 },
  serviceDomain: { w: 240, h: 115 },
  api: { w: 250, h: 125 },
  container: { w: 250, h: 125 },
  operation: { w: 240, h: 120 },
}

interface Stats {
  apis: number
  operations: number
  issues: number
}

export class C4Projector {
  private stats = new Map<string, Stats>()

  constructor(private readonly model: ArchModel) {
    model.roots.forEach((r) => this.computeStats(r))
  }

  /**
   * Nodos a expandir para mostrar el modelo hasta un nivel C4. Se decide por
   * tipo de elemento y no por profundidad, porque algunas APIs cuelgan
   * directamente de una Business Area.
   */
  expandedForLevel(level: number): Set<string> {
    const expanded = new Set<string>()
    for (const node of this.model.nodes.values()) {
      if (node.children.length && KIND_LEVEL[node.kind] < level) expanded.add(node.id)
    }
    return expanded
  }

  isVisible(id: string, expanded: Set<string>): boolean {
    let parent = this.model.nodes.get(id)?.parentId
    while (parent) {
      if (!expanded.has(parent)) return false
      parent = this.model.nodes.get(parent)!.parentId
    }
    return true
  }

  /** Ancestro visible más cercano (o el propio nodo) que representa a `id` en la vista. */
  representative(id: string, expanded: Set<string>): string {
    const chain: string[] = []
    let current: string | null = id
    while (current) {
      chain.unshift(current)
      current = this.model.nodes.get(current)!.parentId
    }
    for (const nodeId of chain) {
      if (!expanded.has(nodeId) || !this.model.nodes.get(nodeId)!.children.length) return nodeId
    }
    return id
  }

  statsOf(id: string): Stats {
    return this.stats.get(id)!
  }

  elements(expanded: Set<string>): ElementDefinition[] {
    const nodes: ElementDefinition[] = []
    for (const node of this.model.nodes.values()) {
      if (!this.isVisible(node.id, expanded)) continue
      const isCompound = expanded.has(node.id) && node.children.length > 0
      const stats = this.statsOf(node.id)
      // Los contenedores colapsados toman el tamaño de su forma.
      const shape = !isCompound && node.shape ? node.shape : undefined
      const size = shape ? ELEMENT_SHAPES[shape] : LEAF_SIZE[node.kind]
      const classes = [
        node.kind,
        isCompound ? 'boundary' : 'box',
        node.children.length ? 'expandable' : '',
        node.layer ? `layer-${node.layer.toLowerCase()}` : '',
        stats.issues ? 'has-issues' : '',
        shape ? `shape-${shape}` : '',
      ]
      nodes.push({
        group: 'nodes',
        data: {
          id: node.id,
          parent: node.parentId ?? undefined,
          label: isCompound ? this.boundaryLabel(node) : this.boxLabel(node, stats),
          kind: node.kind,
          layer: node.layer,
          issues: stats.issues,
          w: size.w,
          h: size.h,
        },
        classes: classes.filter(Boolean).join(' '),
      })
    }

    // Relaciones elevadas y agrupadas por par de nodos visibles.
    const grouped = new Map<string, { source: string; target: string; count: number; protocols: Set<string> }>()
    for (const rel of this.model.relations) {
      const source = this.representative(rel.source, expanded)
      const target = this.representative(rel.target, expanded)
      if (source === target) continue
      const key = `${source}->${target}`
      const entry = grouped.get(key) ?? { source, target, count: 0, protocols: new Set<string>() }
      entry.count++
      entry.protocols.add(rel.protocol)
      grouped.set(key, entry)
    }

    const edges: ElementDefinition[] = [...grouped.entries()].map(([key, e]) => {
      const protocols = [...e.protocols].filter(Boolean).join(', ')
      return {
        group: 'edges',
        data: {
          id: `rel:${key}`,
          source: e.source,
          target: e.target,
          count: e.count,
          label: relationLabel(e.count, protocols),
        },
        classes: e.count > 1 ? 'aggregated' : '',
      }
    })

    return [...nodes, ...edges]
  }

  private boundaryLabel(node: ArchNode): string {
    return `⊖ ${breakable(node.name)}\n[${KIND_LABEL[node.kind]}]`
  }

  private boxLabel(node: ArchNode, stats: Stats): string {
    const lines = [breakable(node.name)]
    switch (node.kind) {
      case 'operation':
        lines.push(`[Componente: ${node.method} · ${node.layer}]`, '', truncate(node.description ?? '', 110))
        break
      case 'person':
        lines.push(`[${KIND_LABEL.person}]`, '', truncate(node.description ?? '', 80))
        break
      case 'externalSystem':
        lines.push(`[${KIND_LABEL.externalSystem}${node.technology ? `: ${node.technology}` : ''}]`, '', truncate(node.description ?? '', 90))
        break
      case 'container':
        lines.push(`[Contenedor: ${node.technology ?? ELEMENT_SHAPES[node.shape ?? 'default'].label}]`, '', truncate(node.description ?? '', 90))
        break
      case 'api':
        lines.push(
          `[Contenedor: ${node.specification} ${node.version} · ${node.layer}]`,
          '',
          breakable(node.basePath ?? '').replace(/\//g, '\u200b/'),
          `⊕ ${plural(stats.operations, 'operación', 'operaciones')}`,
        )
        break
      default:
        lines.push(
          `[${KIND_LABEL[node.kind]}]`,
          '',
          `⊕ ${plural(stats.apis, 'API', 'APIs')} · ${plural(stats.operations, 'operación', 'operaciones')}`,
        )
    }
    if (stats.issues) lines.push(`⚠ ${plural(stats.issues, 'incumplimiento', 'incumplimientos')}`)
    return lines.join('\n')
  }

  private computeStats(id: string): Stats {
    const node = this.model.nodes.get(id)!
    const stats: Stats = {
      apis: node.kind === 'api' ? 1 : 0,
      operations: node.kind === 'operation' ? 1 : 0,
      issues: node.issues ? 1 : 0,
    }
    for (const child of node.children) {
      const s = this.computeStats(child)
      stats.apis += s.apis
      stats.operations += s.operations
      stats.issues += s.issues
    }
    this.stats.set(id, stats)
    return stats
  }
}

/**
 * Inserta espacios de ancho cero en los cambios de palabra de identificadores
 * como `Bus_RetrieveCreditDataDocumentV1`, para que Cytoscape pueda partirlos
 * en varias líneas sin cortar palabras por la mitad.
 */
const breakable = (text: string) =>
  text.replace(/_/g, '_\u200b').replace(/([a-z0-9])([A-Z])/g, '$1\u200b$2')

/** "Usa [HTTPS]" / "3 llamadas [HTTPS]"; sin protocolo (p. ej. una persona) solo "Usa". */
const relationLabel = (count: number, protocols: string) => {
  const tech = protocols ? ` [${protocols}]` : ''
  return count === 1 ? `Usa${tech}` : `${count} llamadas${tech}`
}

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
