/**
 * Hoja de estilos de Cytoscape con la notación C4:
 * cajas con nombre, [tipo: tecnología] y descripción; fronteras punteadas
 * con la etiqueta al pie; relaciones punteadas con "Usa [protocolo]".
 *
 * Paleta por defecto, como el plugin C4 de draw.io: un azul que se aclara con
 * cada nivel (área → dominio → sistema → contenedor → componente), azul de
 * persona para los usuarios y gris para los sistemas externos. El interruptor
 * "Capas" (clase `by-layer`) colorea APIs y operaciones por capa de integración.
 */
import type { StylesheetJson } from 'cytoscape'
import type { Layer, NodeKind } from './catalog'
import { ELEMENT_SHAPES, SHAPE_KEYS, shapeImage } from './c4Shapes'

export const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif'

export const LAYER_COLORS: Record<Layer, { strong: string; tint: string; label: string; role: string }> = {
  RECEPTION: { strong: '#1f63c6', tint: '#dce8fc', label: 'Recepción', role: 'Entrada de canales y consumidores' },
  BUSINESS: { strong: '#13795b', tint: '#d4f0e4', label: 'Negocio', role: 'Orquestación de procesos' },
  DOMAIN: { strong: '#8a6100', tint: '#fbefc8', label: 'Dominio', role: 'Servicios del Service Domain BIAN' },
  PROXY: { strong: '#b4510f', tint: '#fde3d1', label: 'Proxy', role: 'Fachada hacia backend / terceros' },
}

/** Relleno de cada tipo de elemento (de más profundo a más tenue). */
export const KIND_COLORS: Record<NodeKind, string> = {
  person: '#08427b',
  externalSystem: '#7b8189',
  area: '#08305c',
  domain: '#0b4a8b',
  serviceDomain: '#1168bd',
  api: '#438dd5',
  container: '#438dd5',
  operation: '#85bbf0',
}

/** Texto sobre cada relleno: blanco salvo en los componentes, que son claros. */
const KIND_TEXT: Partial<Record<NodeKind, string>> = { operation: '#0b2e55' }

/** Las cajas de sistema (niveles altos) llevan letra más grande. */
const KIND_FONT: Partial<Record<NodeKind, number>> = { person: 13, externalSystem: 13, area: 13, domain: 13, serviceDomain: 13 }

const KINDS = Object.keys(KIND_COLORS) as NodeKind[]
const LAYERS = Object.keys(LAYER_COLORS) as Layer[]

const kindSelectors: StylesheetJson = KINDS.map((kind) => ({
  selector: `node.${kind}.box`,
  style: {
    'background-color': KIND_COLORS[kind],
    'border-color': KIND_COLORS[kind],
    color: KIND_TEXT[kind] ?? '#ffffff',
    ...(KIND_FONT[kind] ? { 'font-size': KIND_FONT[kind] } : {}),
  },
}))

/** Color por capa de integración, solo con el interruptor "Capas" activo. */
const layerSelectors: StylesheetJson = LAYERS.flatMap((layer): StylesheetJson => {
  const c = LAYER_COLORS[layer]
  const cls = `by-layer.layer-${layer.toLowerCase()}`
  return [
    { selector: `node.api.box.${cls}`, style: { 'background-color': c.strong, 'border-color': c.strong, color: '#ffffff' } },
    { selector: `node.operation.box.${cls}`, style: { 'background-color': c.tint, 'border-color': c.strong, color: '#1b1f24' } },
  ]
})

/**
 * Formas. Las nativas solo cambian `shape`; las de SVG quitan fondo y borde y
 * pintan la figura como imagen, con una variante por color.
 */
const shapeSelectors: StylesheetJson = SHAPE_KEYS.flatMap((shape): StylesheetJson => {
  const spec = ELEMENT_SHAPES[shape]
  const selector = `node.box.shape-${shape}`
  const text = { 'text-max-width': `${spec.textWidth}px`, 'text-margin-y': spec.textOffset }
  if (spec.native) return [{ selector, style: { shape: spec.native, ...text } }]
  const image = (color: string) => ({
    shape: 'rectangle',
    'background-opacity': 0,
    'border-width': 0,
    'background-image': shapeImage(shape, color)!,
    'background-width': '100%',
    'background-height': '100%',
    'background-clip': 'none',
    color: '#ffffff',
    ...text,
  })
  return [
    { selector, style: image(KIND_COLORS.container) },
    { selector: `node.person${selector.slice(4)}`, style: image(KIND_COLORS.person) },
    ...LAYERS.map((layer) => ({
      selector: `${selector}.by-layer.layer-${layer.toLowerCase()}`,
      style: image(LAYER_COLORS[layer].strong),
    })),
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
  ...kindSelectors,
  // Las cajas que se pueden expandir llevan un doble borde, como una "pila".
  {
    selector: 'node.box.expandable',
    style: { 'border-width': 4, 'border-style': 'double', 'border-color': '#ffffff', 'border-opacity': 0.6 },
  },
  ...layerSelectors,
  ...shapeSelectors,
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
  { selector: 'node.api.boundary', style: { 'border-color': KIND_COLORS.api, color: '#2a6fb5' } },
  // Con "Capas", las fronteras de API toman el color de su capa (va después de las fronteras).
  ...LAYERS.map((layer) => ({
    selector: `node.api.boundary.by-layer.layer-${layer.toLowerCase()}`,
    style: { 'border-color': LAYER_COLORS[layer].strong, color: LAYER_COLORS[layer].strong },
  })),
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
