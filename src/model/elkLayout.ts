/**
 * Layout C4 con ELK (Eclipse Layout Kernel).
 *
 * Cada frontera se distribuye por separado: los elementos sin relación entre sí
 * se empaquetan en rejilla y los relacionados se ordenan en capas de izquierda
 * a derecha (Recepción → Negocio/Dominio → Proxy).
 *
 * ELK solo ordena por relaciones que conectan hijos directos de una misma
 * frontera. Por eso cada relación visible se proyecta, solo para el layout,
 * sobre los dos ancestros que son hermanos dentro de su ancestro común.
 */
import ELK, { type ElkNode, type ElkExtendedEdge, type LayoutOptions } from 'elkjs/lib/elk.bundled.js'
import type { Core, NodeSingular, Position } from 'cytoscape'

const elk = new ELK()

/** Espacio que reserva cada frontera; el inferior aloja su etiqueta C4. */
export const BOUNDARY_PADDING = { top: 30, left: 30, right: 30, bottom: 80 }

const GROUP_OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.aspectRatio': '1.6',
  'elk.separateConnectedComponents': 'true',
  'elk.spacing.nodeNode': '30',
  'elk.spacing.componentComponent': '40',
  'elk.layered.spacing.nodeNodeBetweenLayers': '150',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
}

const ROOT = '__root__'

export async function computeC4Layout(cy: Core): Promise<Map<string, Position>> {
  const elkNodes = new Map<string, ElkNode>()
  const root: ElkNode = { id: ROOT, layoutOptions: GROUP_OPTIONS, children: [], edges: [] }
  elkNodes.set(ROOT, root)

  const padding = `[top=${BOUNDARY_PADDING.top},left=${BOUNDARY_PADDING.left},bottom=${BOUNDARY_PADDING.bottom},right=${BOUNDARY_PADDING.right}]`
  cy.nodes().forEach((n) => {
    elkNodes.set(
      n.id(),
      n.isParent()
        ? { id: n.id(), children: [], edges: [], layoutOptions: { ...GROUP_OPTIONS, 'elk.padding': padding } }
        : { id: n.id(), width: n.data('w'), height: n.data('h') },
    )
  })
  cy.nodes().forEach((n) => {
    const parent = n.parent().first()
    const container = elkNodes.get(parent.nonempty() ? parent.id() : ROOT)!
    container.children!.push(elkNodes.get(n.id())!)
  })

  // Relación visible → arista entre hermanos dentro del ancestro común.
  const chain = (n: NodeSingular) => {
    const ids = [n.id()]
    for (let p = n.parent().first(); p.nonempty(); p = p.parent().first()) ids.unshift(p.id())
    return [ROOT, ...ids]
  }
  const seen = new Set<string>()
  cy.edges().forEach((e) => {
    const s = chain(e.source())
    const t = chain(e.target())
    let i = 0
    while (i < s.length && i < t.length && s[i] === t[i]) i++
    if (i >= s.length || i >= t.length) return // uno contiene al otro
    const lca = s[i - 1]
    const key = `${s[i]}->${t[i]}`
    if (seen.has(key)) return
    seen.add(key)
    const edge: ElkExtendedEdge = { id: `layout:${key}`, sources: [s[i]], targets: [t[i]] }
    elkNodes.get(lca)!.edges!.push(edge)
  })

  const result = await elk.layout(root)

  // Coordenadas de ELK (esquina superior izquierda, relativas al padre) →
  // centros absolutos, que es lo que usa Cytoscape.
  const positions = new Map<string, Position>()
  const walk = (node: ElkNode, offsetX: number, offsetY: number) => {
    for (const child of node.children ?? []) {
      const x = offsetX + (child.x ?? 0)
      const y = offsetY + (child.y ?? 0)
      if (child.children?.length) walk(child, x, y)
      else positions.set(child.id, { x: x + (child.width ?? 0) / 2, y: y + (child.height ?? 0) / 2 })
    }
  }
  walk(result, 0, 0)
  return positions
}
