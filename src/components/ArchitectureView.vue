<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import cytoscape, {
  type Collection,
  type Core,
  type EdgeCollection,
  type EdgeSingular,
  type NodeCollection,
  type NodeSingular,
} from 'cytoscape'
import navigator from 'cytoscape-navigator'

import { ancestorsOf, buildModel } from '../model/catalog'
import { C4_LEVELS, C4Projector, KIND_LABEL } from '../model/c4View'
import { c4Stylesheet } from '../model/c4Style'
import { computeC4Layout } from '../model/elkLayout'
import type { NeighborRef, Selection } from '../model/selection'
import DetailPanel from './DetailPanel.vue'
import SequenceView from './SequenceView.vue'
import { entryOperations } from '../model/sequence'
import C4Legend from './C4Legend.vue'

cytoscape.use(navigator)

const model = buildModel()
const projector = new C4Projector(model)

const INITIAL_LEVEL = 0
const expanded = shallowRef<Set<string>>(projector.expandedForLevel(INITIAL_LEVEL))
const activeLevel = ref<number | null>(INITIAL_LEVEL)
const selection = shallowRef<Selection | null>(null)
const showIssues = ref(false)
/** Colorear APIs y operaciones por capa de integración (por defecto, todo en la paleta azul C4). */
const showLayers = ref(false)
const busy = ref(false)
/** Code View: operación cuyo diagrama de secuencia se muestra (null = vista de grafo). */
const codeOperation = ref<string | null>(null)
/** Elemento desde el que se abrió Code View: la secuencia arranca en él si puede. */
const codeOrigin = ref<string | null>(null)
const query = ref('')

const container = ref<HTMLDivElement>()
let cy: Core | null = null
let nav: { destroy(): void } | null = null
let selectedId: string | null = null
let layoutRun = 0

// --- Búsqueda -----------------------------------------------------------------

const searchIndex = new Map<string, string>()
for (const node of model.nodes.values()) searchIndex.set(`${node.name} — ${KIND_LABEL[node.kind]}`, node.id)
const searchOptions = [...searchIndex.keys()].sort((a, b) => a.localeCompare(b))

function onSearch() {
  const id = searchIndex.get(query.value)
  if (!id) return
  codeOperation.value = null
  reveal(id)
  query.value = ''
}

// --- Render y layout ------------------------------------------------------------

interface RenderOptions {
  focus?: string
  fitAll?: boolean
}

function render(opts: RenderOptions = {}) {
  const c = cy!
  const previous = new Map<string, cytoscape.Position>()
  c.nodes().forEach((n) => {
    previous.set(n.id(), { ...n.position() })
  })

  c.batch(() => {
    c.elements().remove()
    c.add(projector.elements(expanded.value))
    // Los nodos nuevos nacen en la posición de su ancestro anterior: así la
    // transición parece una apertura/cierre y no un salto.
    c.nodes().forEach((n) => {
      if (n.isParent()) return
      let id: string | null = n.id()
      while (id && !previous.has(id)) id = model.nodes.get(id)?.parentId ?? null
      if (id) n.position(previous.get(id)!)
    })
    c.nodes('.has-issues').toggleClass('show-issues', showIssues.value)
    c.nodes().toggleClass('by-layer', showLayers.value)
  })

  const run = ++layoutRun
  const animate = previous.size > 0
  busy.value = true
  computeC4Layout(c)
    .then((positions) => {
      if (run !== layoutRun) return
      const layout = c.layout({
        name: 'preset',
        positions: Object.fromEntries(positions),
        fit: false,
        animate,
        animationDuration: 500,
        animationEasing: 'ease-in-out-cubic',
      } as cytoscape.PresetLayoutOptions)
      layout.one('layoutstop', () => {
        if (run !== layoutRun) return
        busy.value = false
        restoreSelection()
        if (opts.focus) focus(opts.focus)
        else if (opts.fitAll) fitAll()
      })
      layout.run()
    })
    .catch((err) => {
      busy.value = false
      console.error('Error al calcular el layout C4', err)
    })
}

// --- Selección y resaltado de relaciones -------------------------------------

/** El nodo y, si es una frontera expandida, todo su contenido. */
const coreOf = (n: NodeSingular): NodeCollection => n.union(n.descendants()) as NodeCollection

function highlight(target: NodeSingular | EdgeSingular | null) {
  const c = cy!
  c.elements().removeClass('faded highlight selected')
  if (!target || target.empty()) return
  const nodes = target.isNode() ? coreOf(target as NodeSingular) : c.collection().nodes()
  const edges: EdgeCollection = target.isNode() ? nodes.connectedEdges() : (target as EdgeSingular)
  const core = c.collection().union(nodes).union(target)
  const ends = edges.connectedNodes()
  const keep = core.union(edges).union(ends).union(ends.ancestors()).union(nodes.ancestors())
  c.elements().not(keep).addClass('faded')
  edges.addClass('highlight')
  target.addClass('selected')
}

function neighborsOf(n: NodeSingular, direction: 'out' | 'in'): NeighborRef[] {
  const core = coreOf(n)
  const grouped = new Map<string, NeighborRef>()
  core.connectedEdges().forEach((e: EdgeSingular) => {
    const from = e.source()
    const to = e.target()
    const inside = (x: NodeSingular) => core.contains(x)
    if (direction === 'out' && !(inside(from) && !inside(to))) return
    if (direction === 'in' && !(inside(to) && !inside(from))) return
    const other = direction === 'out' ? to : from
    const entry = grouped.get(other.id())
    if (entry) entry.count += e.data('count')
    else grouped.set(other.id(), { node: model.nodes.get(other.id())!, count: e.data('count'), edgeId: e.id() })
  })
  return [...grouped.values()].sort((a, b) => b.count - a.count)
}

function selectNode(id: string) {
  const c = cy!
  let n = c.getElementById(id)
  if (n.empty()) n = c.getElementById(projector.representative(id, expanded.value))
  if (n.empty()) return clearSelection()
  const node = model.nodes.get(n.id())!
  selectedId = node.id
  highlight(n as NodeSingular)
  selection.value = {
    type: 'node',
    node,
    ancestors: ancestorsOf(model, node.id),
    expanded: expanded.value.has(node.id),
    stats: projector.statsOf(node.id),
    outgoing: neighborsOf(n as NodeSingular, 'out'),
    incoming: neighborsOf(n as NodeSingular, 'in'),
  }
}

function selectEdge(edgeId: string) {
  const e = cy!.getElementById(edgeId) as EdgeSingular
  if (e.empty()) return clearSelection()
  selectedId = edgeId
  highlight(e)
  const source = e.source().id()
  const target = e.target().id()
  const calls = model.relations
    .filter(
      (r) =>
        projector.representative(r.source, expanded.value) === source &&
        projector.representative(r.target, expanded.value) === target,
    )
    .map((r) => ({ source: model.nodes.get(r.source)!, target: model.nodes.get(r.target)!, protocol: r.protocol }))
  selection.value = {
    type: 'edge',
    edgeId,
    source: model.nodes.get(source)!,
    target: model.nodes.get(target)!,
    calls,
  }
}

function clearSelection() {
  selectedId = null
  selection.value = null
  highlight(null)
}

function restoreSelection() {
  if (!selectedId) return
  if (selectedId.startsWith('rel:')) {
    if (cy!.getElementById(selectedId).nonempty()) selectEdge(selectedId)
    else clearSelection()
  } else selectNode(selectedId)
}

// --- Navegación ---------------------------------------------------------------

/** Ancho que ocupa el panel de detalle sobre el lienzo (panel + márgenes). */
const PANEL_INSET = 384
const FOCUS_PADDING = 60
const FOCUS_MAX_ZOOM = 1.3

/** Encuadra una colección en la zona del lienzo que no tapa el panel de detalle. */
function frame(eles: Collection, maxZoom = FOCUS_MAX_ZOOM) {
  const c = cy!
  if (eles.empty()) return
  const bb = eles.boundingBox()
  const inset = selection.value && c.width() > PANEL_INSET * 2 ? PANEL_INSET : 0
  const width = c.width() - inset
  const height = c.height()
  const zoom = Math.max(
    c.minZoom(),
    Math.min(maxZoom, (width - 2 * FOCUS_PADDING) / bb.w, (height - 2 * FOCUS_PADDING) / bb.h),
  )
  const pan = { x: width / 2 - zoom * (bb.x1 + bb.w / 2), y: height / 2 - zoom * (bb.y1 + bb.h / 2) }
  c.animate({ zoom, pan }, { duration: 550, easing: 'ease-in-out-cubic' })
}

/** Acerca la vista al elemento y a todo lo que se relaciona con él. */
function focus(id: string) {
  const c = cy!
  const el = c.getElementById(id)
  if (el.empty()) return
  if (el.isEdge()) return frame(el.union((el as EdgeSingular).connectedNodes()))
  const core = coreOf(el as NodeSingular)
  frame(core.union(core.connectedEdges()).union(core.connectedEdges().connectedNodes()))
}

function fitAll() {
  if (cy) frame(cy.elements(), 1)
}

function zoomBy(factor: number) {
  const c = cy!
  c.animate(
    { zoom: { level: c.zoom() * factor, renderedPosition: { x: c.width() / 2, y: c.height() / 2 } } },
    { duration: 200 },
  )
}

function toggle(id: string) {
  const node = model.nodes.get(id)
  if (!node?.children.length) return
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
  activeLevel.value = null
  selectedId = id
  render({ focus: id })
}

/** Expande lo necesario para que el elemento sea visible, lo selecciona y lo enfoca. */
function reveal(id: string) {
  const next = new Set(expanded.value)
  ancestorsOf(model, id).forEach((a) => next.add(a.id))
  expanded.value = next
  activeLevel.value = null
  selectedId = id
  render({ focus: id })
}

function setLevel(level: number) {
  codeOperation.value = null
  clearSelection()
  expanded.value = projector.expandedForLevel(level)
  activeLevel.value = level
  render({ fitAll: true })
}

/** Abre Code View para un elemento (o para la selección actual, o un flujo de ejemplo). */
function openCodeView(id?: string) {
  const fromId = id ?? (selection.value?.type === 'node' ? selection.value.node.id : null)
  const firstPerson = [...model.nodes.values()].find((n) => n.kind === 'person')
  const candidates = [
    ...(fromId ? entryOperations(model, fromId) : []),
    ...(firstPerson ? entryOperations(model, firstPerson.id) : []),
    ...[...model.nodes.values()].filter((n) => n.kind === 'operation'),
  ]
  if (!candidates.length) return
  const origin = fromId ? model.nodes.get(fromId) : firstPerson
  codeOrigin.value = origin && (origin.kind === 'person' || origin.kind === 'container') ? origin.id : null
  codeOperation.value = candidates[0]!.id
}

/** Desde Code View: vuelve al grafo con la operación visible y seleccionada. */
function revealFromCode(id: string) {
  codeOperation.value = null
  reveal(id)
}

function toggleIssues() {
  showIssues.value = !showIssues.value
  cy?.nodes('.has-issues').toggleClass('show-issues', showIssues.value)
}

function toggleLayers() {
  showLayers.value = !showLayers.value
  cy?.nodes().toggleClass('by-layer', showLayers.value)
}

function exportPng() {
  const png = cy!.png({ full: true, scale: 2, bg: '#ffffff', maxWidth: 12000, maxHeight: 12000 })
  const a = document.createElement('a')
  a.href = png
  a.download = 'arquitectura-c4.png'
  a.click()
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') clearSelection()
}

// --- Ciclo de vida ---------------------------------------------------------------

onMounted(() => {
  cy = cytoscape({
    container: container.value,
    style: c4Stylesheet,
    minZoom: 0.02,
    maxZoom: 3,
    boxSelectionEnabled: false,
    autoungrabify: false,
  })

  cy.on('tap', 'node', (e) => selectNode(e.target.id()))
  cy.on('tap', 'edge', (e) => selectEdge(e.target.id()))
  cy.on('tap', (e) => {
    if (e.target === cy) clearSelection()
  })
  cy.on('dbltap', 'node', (e) => toggle(e.target.id()))
  cy.on('dbltap', (e) => {
    if (e.target === cy) fitAll()
  })

  // Solo en desarrollo: acceso a la instancia desde la consola para depurar.
  if (import.meta.env.DEV) (window as unknown as { __cy: Core }).__cy = cy

  render({ fitAll: true })
  nav =cy.navigator({ container: '#arch-minimap', removeCustomContainer: false, viewLiveFramerate: 0 })
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  nav?.destroy()
  cy?.destroy()
})

defineExpose({ reveal, setLevel })
</script>

<template>
  <div class="arch">
    <header class="toolbar">
      <div class="brand">
        <strong>Arquitectura de APIs</strong>
        <span>Vista C4 · taxonomía BIAN</span>
      </div>

      <div class="group" role="group" aria-label="Nivel de detalle C4">
        <span class="group-label">Nivel</span>
        <button
          v-for="level in C4_LEVELS"
          :key="level.id"
          type="button"
          class="seg"
          :class="{ active: level.level === null ? codeOperation !== null : !codeOperation && activeLevel === level.level }"
          :title="level.title"
          @click="level.level === null ? openCodeView() : setLevel(level.level)"
        >
          {{ level.label }}
        </button>
      </div>

      <label class="search">
        <span class="sr-only">Buscar</span>
        <input
          v-model="query"
          list="arch-search"
          type="search"
          placeholder="Buscar API, operación o dominio…"
          @change="onSearch"
        />
        <datalist id="arch-search">
          <option v-for="o in searchOptions" :key="o" :value="o" />
        </datalist>
      </label>

      <div v-show="!codeOperation" class="group" role="group" aria-label="Zoom y exportación">
        <button type="button" class="icon" title="Alejar" @click="zoomBy(1 / 1.3)">−</button>
        <button type="button" class="icon" title="Acercar" @click="zoomBy(1.3)">+</button>
        <button type="button" class="icon" title="Ajustar todo a la pantalla" @click="fitAll">⤢</button>
        <button
          type="button"
          class="seg"
          :class="{ active: showLayers }"
          title="Colorear APIs y operaciones por capa de integración"
          @click="toggleLayers"
        >
          ◐ Capas
        </button>
        <button
          type="button"
          class="seg"
          :class="{ active: showIssues, danger: showIssues }"
          title="Resaltar operaciones que incumplen reglas de gobierno"
          @click="toggleIssues"
        >
          ⚠ Incumplimientos
        </button>
        <button type="button" class="seg" title="Descargar el diagrama completo como PNG" @click="exportPng">PNG</button>
      </div>
    </header>

    <div class="stage">
      <div ref="container" class="canvas" />
      <div v-if="busy" class="busy">Calculando diagrama…</div>
      <C4Legend v-show="!codeOperation" class="legend-pos" />
      <div v-show="!codeOperation" id="arch-minimap" class="minimap" title="Mapa general: arrastra el recuadro para navegar" />
      <DetailPanel
        v-if="selection"
        class="panel-pos"
        :selection="selection"
        @select="(id) => { selectNode(id); focus(id) }"
        @select-edge="(id) => { selectEdge(id); focus(id) }"
        @toggle="toggle"
        @focus="focus"
        @reveal="reveal"
        @sequence="openCodeView"
        @close="clearSelection"
      />
      <SequenceView
        v-if="codeOperation"
        v-model:operation-id="codeOperation"
        :model="model"
        :origin-id="codeOrigin"
        @reveal="revealFromCode"
      />
    </div>
  </div>
</template>

<style scoped>
.arch {
  display: flex;
  flex-direction: column;
  height: 100vh;
  width: 100vw;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 18px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid var(--border);
  z-index: 2;
}
.brand {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
  margin-right: auto;
}
.brand strong {
  font-size: 15px;
}
.brand span {
  font-size: 12px;
  color: var(--muted);
}
.group {
  display: flex;
  align-items: center;
  gap: 4px;
}
.group-label {
  font-size: 12px;
  color: var(--muted);
  margin-right: 4px;
}
.seg,
.icon {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 8px;
  padding: 5px 10px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  color: inherit;
}
.icon {
  width: 32px;
  padding: 5px 0;
  font-size: 15px;
}
.seg:hover,
.icon:hover {
  background: var(--hover);
}
.seg.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.seg.danger {
  background: #d62828;
  border-color: #d62828;
}
.search input {
  width: 280px;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 6px 10px;
  font: inherit;
  font-size: 13px;
}
.stage {
  position: relative;
  flex: 1;
  min-height: 0;
}
.canvas {
  position: absolute;
  inset: 0;
  background-color: #f7f8fa;
  background-image: radial-gradient(#d3d7dd 1px, transparent 0);
  background-size: 20px 20px;
}
.busy {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: #1b1f24;
  color: #fff;
  font-size: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  box-shadow: var(--shadow);
}
.legend-pos {
  position: absolute;
  left: 12px;
  bottom: 12px;
}
.minimap {
  position: absolute;
  right: 12px;
  bottom: 12px;
  width: 220px;
  height: 150px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.panel-pos {
  position: absolute;
  top: 12px;
  right: 12px;
  bottom: 176px;
  height: fit-content;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
