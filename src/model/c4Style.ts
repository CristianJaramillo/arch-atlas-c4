/**
 * Hoja de estilos de Cytoscape con la notación C4:
 * cajas con nombre, [tipo: tecnología] y descripción; fronteras punteadas
 * con la etiqueta al pie; relaciones punteadas con "Usa [protocolo]".
 * El color de contenedores y componentes codifica la capa de integración.
 */
import type { StylesheetJson } from 'cytoscape'
import type { Layer, NodeKind } from './catalog'

export const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif'

export const LAYER_COLORS: Record<Layer, { strong: string; tint: string; label: string; role: string }> = {
  RECEPTION: { strong: '#1f63c6', tint: '#dce8fc', label: 'Recepción', role: 'Entrada de canales y consumidores' },
  BUSINESS: { strong: '#13795b', tint: '#d4f0e4', label: 'Negocio', role: 'Orquestación de procesos' },
  DOMAIN: { strong: '#8a6100', tint: '#fbefc8', label: 'Dominio', role: 'Servicios del Service Domain BIAN' },
  PROXY: { strong: '#b4510f', tint: '#fde3d1', label: 'Proxy', role: 'Fachada hacia backend / terceros' },
}

export const KIND_COLORS: Record<Exclude<NodeKind, 'api' | 'operation'>, string> = {
  area: '#08305c',
  domain: '#0b4a8b',
  serviceDomain: '#1168bd',
}

const layerSelectors = (Object.keys(LAYER_COLORS) as Layer[]).flatMap((layer) => {
  const c = LAYER_COLORS[layer]
  const cls = `layer-${layer.toLowerCase()}`
  return [
    {
      selector: `node.api.box.${cls}`,
      style: { 'background-color': c.strong, 'border-color': c.strong, color: '#ffffff' },
    },
    {
      selector: `node.operation.${cls}`,
      style: { 'background-color': c.tint, 'border-color': c.strong, color: '#1b1f24' },
    },
    { selector: `node.api.boundary.${cls}`, style: { 'border-color': c.strong, color: c.strong } },
  ]
})

export const c4Stylesheet: StylesheetJson = [
  {
    selector: 'node',
    style: {
      shape: 'round-rectangle',
      width: 'data(w)',
      height: 'data(h)',
      label: 'data(label)',
      'font-family': FONT,
      'font-size': 11,
      'line-height': 1.3,
      'text-wrap': 'wrap',
      'text-max-width': '216px',
      'text-overflow-wrap': 'whitespace',
      'text-valign': 'center',
      'text-halign': 'center',
      'border-width': 1.5,
      'min-zoomed-font-size': 5,
      'transition-property': 'opacity',
      'transition-duration': 200,
    },
  },
  // Cajas colapsadas de la jerarquía BIAN (sistemas C4).
  ...(Object.keys(KIND_COLORS) as (keyof typeof KIND_COLORS)[]).map((kind) => ({
    selector: `node.${kind}.box`,
    style: { 'background-color': KIND_COLORS[kind], 'border-color': KIND_COLORS[kind], color: '#ffffff', 'font-size': 13 },
  })),
  // Las cajas que se pueden expandir llevan un doble borde, como una "pila".
  {
    selector: 'node.box.expandable',
    style: { 'border-width': 4, 'border-style': 'double', 'border-color': '#ffffff', 'border-opacity': 0.6 },
  },
  ...layerSelectors,
  // Fronteras (nodos expandidos).
  {
    selector: 'node.boundary',
    style: {
      shape: 'round-rectangle',
      'background-color': '#ffffff',
      'background-opacity': 0.55,
      'border-style': 'dashed',
      'border-width': 2,
      'border-color': '#8b929c',
      color: '#3d434b',
      'font-size': 13,
      'font-weight': 600,
      'text-valign': 'bottom',
      'text-halign': 'center',
      'text-margin-y': 8,
      'text-max-width': '640px',
      padding: '30px',
      'corner-radius': '10',
    },
  },
  { selector: 'node.area.boundary', style: { 'border-width': 3, 'border-color': KIND_COLORS.area, color: KIND_COLORS.area, 'font-size': 16, 'background-color': '#f3f6fa' } },
  { selector: 'node.domain.boundary', style: { 'border-color': KIND_COLORS.domain, color: KIND_COLORS.domain, 'font-size': 14 } },
  { selector: 'node.serviceDomain.boundary', style: { 'border-color': KIND_COLORS.serviceDomain, color: KIND_COLORS.serviceDomain } },
  // Relaciones.
  {
    selector: 'edge',
    style: {
      width: 1.5,
      'curve-style': 'bezier',
      'line-color': '#6b7280',
      'line-style': 'dashed',
      'line-dash-pattern': [6, 4],
      'target-arrow-shape': 'vee',
      'target-arrow-color': '#6b7280',
      'arrow-scale': 1.1,
      label: 'data(label)',
      'font-family': FONT,
      'font-size': 10,
      color: '#3d434b',
      'text-rotation': 'autorotate',
      'text-background-color': '#ffffff',
      'text-background-opacity': 0.9,
      'text-background-padding': '2px',
      'text-background-shape': 'roundrectangle',
      'min-zoomed-font-size': 7,
    },
  },
  { selector: 'edge.aggregated', style: { width: 'mapData(count, 2, 40, 2, 7)' } },
  // Selección y resaltado de relaciones.
  { selector: '.faded', style: { opacity: 0.12 } },
  { selector: 'node.boundary.faded', style: { opacity: 0.35 } },
  {
    selector: 'edge.highlight',
    style: { 'line-color': '#0b63ce', 'target-arrow-color': '#0b63ce', 'line-style': 'solid', color: '#0b63ce', 'z-index': 99 },
  },
  {
    selector: 'node.selected',
    style: { 'outline-width': 4, 'outline-color': '#ff8a00', 'outline-offset': 3, 'outline-opacity': 1 },
  },
  { selector: 'edge.selected', style: { 'line-color': '#ff8a00', 'target-arrow-color': '#ff8a00', width: 4 } },
  // Incumplimientos de gobierno.
  {
    selector: 'node.box.has-issues.show-issues',
    style: { 'underlay-color': '#d62828', 'underlay-opacity': 0.35, 'underlay-padding': 8, 'underlay-shape': 'round-rectangle' },
  },
]
