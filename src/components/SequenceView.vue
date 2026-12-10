<script setup lang="ts">
/**
 * Code View: diagrama de secuencia (Mermaid) de una operación.
 * Mermaid se carga bajo demanda para no inflar la carga inicial del visor.
 */
import { computed, ref, watch } from 'vue'
import type { ArchModel, ArchNode } from '../model/catalog'
import { buildSequence } from '../model/sequence'

const props = defineProps<{ model: ArchModel; operationId: string; originId?: string | null }>()
const emit = defineEmits<{
  'update:operationId': [id: string]
  reveal: [id: string]
}>()

const tab = ref<'diagram' | 'code'>('diagram')
const svg = ref('')
const error = ref('')
const rendering = ref(false)
const copied = ref(false)
const scale = ref(1)

/** Operaciones agrupadas por API para el selector. */
const groups = computed(() => {
  const byApi = new Map<string, { api: ArchNode; ops: ArchNode[] }>()
  for (const n of props.model.nodes.values()) {
    if (n.kind !== 'operation') continue
    const api = props.model.nodes.get(n.parentId!)!
    if (!byApi.has(api.id)) byApi.set(api.id, { api, ops: [] })
    byApi.get(api.id)!.ops.push(n)
  }
  return [...byApi.values()].sort((a, b) => a.api.name.localeCompare(b.api.name))
})

const operation = computed(() => props.model.nodes.get(props.operationId))
const diagram = computed(() => buildSequence(props.model, props.operationId, props.originId ?? undefined))

type Mermaid = typeof import('mermaid').default
let mermaidPromise: Promise<Mermaid> | null = null
const loadMermaid = () =>
  (mermaidPromise ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif',
      themeVariables: {
        // Paleta azul C4 (como el resto del visor).
        actorBkg: '#438dd5',
        actorBorder: '#2a6fb5',
        actorTextColor: '#ffffff',
        actorLineColor: '#9aa4b1',
        signalColor: '#3d434b',
        signalTextColor: '#1b1f24',
        activationBkgColor: '#dce8fc',
        activationBorderColor: '#438dd5',
        noteBkgColor: '#fff6d8',
        noteBorderColor: '#e0c36a',
        noteTextColor: '#3d434b',
        labelBoxBkgColor: '#08427b',
        labelTextColor: '#ffffff',
        sequenceNumberColor: '#ffffff',
      },
      sequence: { mirrorActors: true, showSequenceNumbers: true, wrap: true, width: 170 },
    })
    return mermaid
  }))

let renderRun = 0
watch(
  diagram,
  async (d) => {
    const run = ++renderRun
    rendering.value = true
    error.value = ''
    try {
      const mermaid = await loadMermaid()
      const { svg: out } = await mermaid.render(`seq-${run}`, d.code)
      if (run === renderRun) svg.value = naturalSize(out)
    } catch (e) {
      if (run === renderRun) error.value = e instanceof Error ? e.message : String(e)
    } finally {
      if (run === renderRun) rendering.value = false
    }
  },
  { immediate: true },
)

/** Mermaid emite `width="100%"`: se fija el ancho natural para que el zoom sea predecible. */
function naturalSize(markup: string) {
  const width = markup.match(/max-width:\s*([\d.]+)px/)?.[1]
  return width ? markup.replace(/width="100%"/, `width="${width}"`) : markup
}

async function copyCode() {
  await navigator.clipboard.writeText(diagram.value.code)
  copied.value = true
  setTimeout(() => (copied.value = false), 1500)
}

function download(name: string, content: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
const fileBase = computed(() => `secuencia-${operation.value?.name ?? 'operacion'}`)
</script>

<template>
  <section class="code-view" aria-label="Code View: diagrama de secuencia">
    <header class="bar">
      <label class="picker">
        <span>Operación</span>
        <select :value="operationId" @change="emit('update:operationId', ($event.target as HTMLSelectElement).value)">
          <optgroup v-for="g in groups" :key="g.api.id" :label="g.api.name">
            <option v-for="op in g.ops" :key="op.id" :value="op.id">{{ op.method }} {{ op.name }}</option>
          </optgroup>
        </select>
      </label>
      <span class="meta">
        {{ diagram.participants }} participantes · {{ diagram.messages }} mensajes
        <template v-if="diagram.truncated"> · recortado</template>
      </span>

      <div class="tabs" role="tablist">
        <button type="button" role="tab" :aria-selected="tab === 'diagram'" :class="{ active: tab === 'diagram' }" @click="tab = 'diagram'">
          Diagrama
        </button>
        <button type="button" role="tab" :aria-selected="tab === 'code'" :class="{ active: tab === 'code' }" @click="tab = 'code'">
          Código Mermaid
        </button>
      </div>

      <div class="actions">
        <template v-if="tab === 'diagram'">
          <button type="button" title="Alejar" @click="scale = Math.max(0.3, scale / 1.2)">−</button>
          <button type="button" title="Tamaño real" @click="scale = 1">{{ Math.round(scale * 100) }}%</button>
          <button type="button" title="Acercar" @click="scale = Math.min(3, scale * 1.2)">+</button>
        </template>
        <button type="button" @click="copyCode">{{ copied ? '✓ Copiado' : 'Copiar código' }}</button>
        <button type="button" @click="download(`${fileBase}.mmd`, diagram.code, 'text/plain')">.mmd</button>
        <button type="button" :disabled="!svg" @click="download(`${fileBase}.svg`, svg, 'image/svg+xml')">SVG</button>
        <button v-if="operation" type="button" title="Mostrar la operación en el diagrama C4" @click="emit('reveal', operation.id)">
          Ver en el diagrama
        </button>
      </div>
    </header>

    <p v-if="operation?.description" class="desc">
      <strong>{{ operation.name }}</strong> · {{ operation.fullPath }} — {{ operation.description }}
    </p>

    <div class="body">
      <p v-if="error" class="error">No se pudo dibujar el diagrama: {{ error }}</p>
      <template v-else-if="tab === 'diagram'">
        <p v-if="rendering && !svg" class="loading">Dibujando diagrama…</p>
        <!-- SVG generado por Mermaid con securityLevel "strict" a partir de datos del catálogo. -->
        <div class="svg" :style="{ transform: `scale(${scale})` }" v-html="svg" />
      </template>
      <pre v-else class="code"><code>{{ diagram.code }}</code></pre>
    </div>
  </section>
</template>

<style scoped>
.code-view {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: #f7f8fa;
  z-index: 1;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid var(--border);
}
.picker {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}
.picker select {
  font: inherit;
  font-size: 13px;
  color: #1b1f24;
  padding: 5px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  max-width: 420px;
}
.meta {
  font-size: 12px;
  color: var(--muted);
}
.tabs,
.actions {
  display: flex;
  gap: 4px;
}
.tabs {
  margin-left: auto;
}
.tabs button,
.actions button {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 8px;
  padding: 5px 10px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.tabs button.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.actions button:hover:not(:disabled),
.tabs button:hover:not(.active) {
  background: var(--hover);
}
.actions button:disabled {
  opacity: 0.5;
  cursor: default;
}
.desc {
  margin: 0;
  padding: 8px 16px;
  font-size: 12px;
  color: #3d434b;
  background: #fff;
  border-bottom: 1px solid var(--border);
}
.body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 20px;
}
.svg {
  transform-origin: top left;
  width: max-content;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 16px;
  box-shadow: var(--shadow);
}
.svg :deep(svg) {
  max-width: none !important;
  height: auto;
}
/* Personas: figura y nombre en el azul de persona C4, legibles sobre fondo blanco. */
.svg :deep(.actor-man circle),
.svg :deep(.actor-man line) {
  stroke: #08427b !important;
  fill: #08427b !important;
}
.svg :deep(text.actor-man),
.svg :deep(text.actor-man tspan) {
  fill: #08427b !important;
  font-weight: 600;
}
.code {
  margin: 0;
  padding: 16px;
  background: #0f1720;
  color: #e6edf3;
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.5;
  overflow: auto;
}
.loading,
.error {
  font-size: 13px;
  color: var(--muted);
}
.error {
  color: #b42318;
}
</style>
