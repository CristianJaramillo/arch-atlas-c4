/**
 * Formas C4 (contenedores y personas), al estilo de la librería C4 de draw.io.
 *
 * - `default`, `container` y `hexagonal` usan formas nativas de Cytoscape.
 * - `database`, `broker`, `webView` y `mobileApp` se dibujan con un SVG de fondo
 *   del tamaño exacto del nodo (por eso cada forma fija su tamaño).
 */
import type { ElementShape } from './catalog'

interface ShapeSpec {
  label: string
  /** Uso típico, para la leyenda. */
  hint: string
  w: number
  h: number
  /** Ancho útil para el texto dentro de la forma. */
  textWidth: number
  /** Desplazamiento vertical del texto (p. ej. bajo la barra del navegador). */
  textOffset: number
  /** Forma nativa de Cytoscape, si no se dibuja con SVG. */
  native?: 'round-rectangle' | 'rectangle' | 'hexagon'
  svg?: (w: number, h: number, color: string) => string
}

const WHITE_LINE = 'stroke="#ffffff" stroke-opacity="0.65" stroke-width="1.5"'

export const ELEMENT_SHAPES: Record<ElementShape, ShapeSpec> = {
  default: { label: 'Por defecto', hint: 'Caja C4 redondeada', w: 250, h: 125, textWidth: 216, textOffset: 0, native: 'round-rectangle' },
  container: { label: 'Contenedor', hint: 'Caja C4 clásica', w: 250, h: 125, textWidth: 216, textOffset: 0, native: 'rectangle' },
  hexagonal: { label: 'Hexagonal', hint: 'Microservicio (puertos y adaptadores)', w: 280, h: 135, textWidth: 190, textOffset: 0, native: 'hexagon' },
  database: {
    label: 'Base de datos',
    hint: 'Almacén de datos',
    w: 220,
    h: 150,
    textWidth: 190,
    textOffset: 10,
    svg: (w, h, c) => {
      const ry = Math.max(4, Math.round(h * 0.1))
      const rx = w / 2 - 1
      return (
        `<path d="M1 ${ry} A${rx} ${ry} 0 0 1 ${w - 1} ${ry} V${h - ry} A${rx} ${ry} 0 0 1 1 ${h - ry} Z" fill="${c}"/>` +
        `<ellipse cx="${w / 2}" cy="${ry}" rx="${rx}" ry="${ry - 1}" fill="${c}" ${WHITE_LINE}/>`
      )
    },
  },
  broker: {
    label: 'Broker',
    hint: 'Bus de mensajes / cola de eventos',
    w: 280,
    h: 110,
    textWidth: 220,
    textOffset: 0,
    svg: (w, h, c) => {
      const rx = Math.max(4, Math.round(w * 0.06))
      const ry = h / 2 - 1
      return (
        `<path d="M${rx} 1 H${w - rx} A${rx} ${ry} 0 0 1 ${w - rx} ${h - 1} H${rx} A${rx} ${ry} 0 0 1 ${rx} 1 Z" fill="${c}"/>` +
        `<ellipse cx="${w - rx}" cy="${h / 2}" rx="${rx - 1}" ry="${ry}" fill="${c}" ${WHITE_LINE}/>`
      )
    },
  },
  webView: {
    label: 'Web',
    hint: 'Aplicación web / navegador',
    w: 260,
    h: 150,
    textWidth: 224,
    textOffset: 12,
    svg: (w, h, c) => {
      const bar = Math.max(6, Math.round(h * 0.15))
      const r = bar * 0.16
      const dots = [0.5, 1, 1.5].map((k) => `<circle cx="${bar * k + r}" cy="${bar / 2}" r="${r}" fill="#ffffff" fill-opacity="0.9"/>`).join('')
      return (
        `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="6" fill="${c}"/>` +
        `<path d="M1 7 A6 6 0 0 1 7 1 H${w - 7} A6 6 0 0 1 ${w - 1} 7 V${bar} H1 Z" fill="#000000" fill-opacity="0.28"/>` +
        dots +
        `<rect x="${bar * 2.2}" y="${bar * 0.25}" width="${w - bar * 2.2 - bar * 0.5}" height="${bar * 0.5}" rx="${bar * 0.25}" fill="#ffffff" fill-opacity="0.85"/>`
      )
    },
  },
  person: {
    label: 'Persona',
    hint: 'Usuario de las plataformas',
    w: 210,
    h: 190,
    textWidth: 180,
    textOffset: 30,
    svg: (w, h, c) => {
      const r = Math.round(h * 0.2)
      const top = Math.round(r * 1.6)
      return (
        `<rect x="1" y="${top}" width="${w - 2}" height="${h - top - 1}" rx="${Math.round(w * 0.14)}" fill="${c}"/>` +
        `<circle cx="${w / 2}" cy="${r + 1}" r="${r}" fill="${c}" ${WHITE_LINE}/>`
      )
    },
  },
  mobileApp: {
    label: 'App móvil',
    hint: 'Aplicación móvil',
    w: 170,
    h: 250,
    textWidth: 128,
    textOffset: -4,
    svg: (w, h, c) => {
      const pad = Math.max(2, Math.round(w * 0.06))
      const top = Math.round(h * 0.12)
      const bottom = Math.round(h * 0.14)
      return (
        `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${w * 0.13}" fill="#2b3137"/>` +
        `<rect x="${pad}" y="${top}" width="${w - pad * 2}" height="${h - top - bottom}" rx="3" fill="${c}"/>` +
        `<rect x="${w / 2 - w * 0.12}" y="${top / 2 - h * 0.01}" width="${w * 0.24}" height="${h * 0.02}" rx="${h * 0.01}" fill="#8b929c"/>` +
        `<circle cx="${w / 2}" cy="${h - bottom / 2}" r="${bottom * 0.28}" fill="none" stroke="#8b929c" stroke-width="1.5"/>`
      )
    },
  },
}

export const SHAPE_KEYS = Object.keys(ELEMENT_SHAPES) as ElementShape[]

/** SVG completo de una forma como data URI, listo para `background-image` o `<img>`. */
export function shapeImage(shape: ElementShape, color: string, w = ELEMENT_SHAPES[shape].w, h = ELEMENT_SHAPES[shape].h): string | null {
  const draw = ELEMENT_SHAPES[shape].svg
  if (!draw) return null
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${draw(w, h, color)}</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
