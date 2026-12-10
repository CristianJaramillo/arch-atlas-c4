<script setup lang="ts">
import { computed } from 'vue'
import type { Selection } from '../model/selection'
import { KIND_LABEL } from '../model/c4View'
import { LAYER_COLORS } from '../model/c4Style'
import { ELEMENT_SHAPES } from '../model/c4Shapes'
import type { ArchNode } from '../model/catalog'

const props = defineProps<{ selection: Selection }>()
const emit = defineEmits<{
  select: [id: string]
  selectEdge: [id: string]
  toggle: [id: string]
  focus: [id: string]
  reveal: [id: string]
  sequence: [id: string]
  close: []
}>()

const node = computed(() => (props.selection.type === 'node' ? props.selection : null))
const edge = computed(() => (props.selection.type === 'edge' ? props.selection : null))

const layerStyle = (n: ArchNode) =>
  n.layer ? { background: LAYER_COLORS[n.layer].tint, color: LAYER_COLORS[n.layer].strong, borderColor: LAYER_COLORS[n.layer].strong } : {}

const issuesList = (text: string) => text.split(/\.\s+|\n/).map((s) => s.trim()).filter(Boolean)
</script>

<template>
  <aside class="panel" aria-label="Detalle del elemento seleccionado">
    <header>
      <span class="eyebrow">{{ node ? KIND_LABEL[node.node.kind] : 'Relación' }}</span>
      <button class="close" type="button" title="Cerrar (Esc)" @click="emit('close')">✕</button>
    </header>

    <!-- Nodo -->
    <template v-if="node">
      <nav v-if="node.ancestors.length" class="crumbs" aria-label="Ruta en la jerarquía">
        <template v-for="(a, i) in node.ancestors" :key="a.id">
          <button type="button" class="link" @click="emit('select', a.id)">{{ a.name }}</button>
          <span v-if="i < node.ancestors.length - 1" class="sep">›</span>
        </template>
      </nav>

      <h2>{{ node.node.name }}</h2>
      <div class="chips">
        <span v-if="node.node.layer" class="chip" :style="layerStyle(node.node)">{{ node.node.layer }}</span>
        <span v-if="node.node.method" class="chip method">{{ node.node.method }}</span>
        <span v-if="node.node.specification" class="chip">{{ node.node.specification }} {{ node.node.version }}</span>
        <span v-if="node.node.technology" class="chip">{{ node.node.technology }}</span>
        <span v-if="node.node.shape && node.node.shape !== 'default'" class="chip">◇ {{ ELEMENT_SHAPES[node.node.shape].label }}</span>
      </div>

      <div class="actions">
        <button type="button" class="btn primary" @click="emit('focus', node.node.id)" title="Acercar a este elemento y a sus relaciones">
          ⌖ Enfocar
        </button>
        <button
          v-if="['operation', 'api', 'person', 'container'].includes(node.node.kind)"
          type="button"
          class="btn"
          title="Ver el diagrama de secuencia (Code View)"
          @click="emit('sequence', node.node.id)"
        >
          ⇄ Secuencia
        </button>
        <button v-if="node.node.children.length" type="button" class="btn" @click="emit('toggle', node.node.id)">
          {{ node.expanded ? '⊖ Colapsar' : '⊕ Expandir' }}
        </button>
      </div>

      <p v-if="node.node.description" class="desc">{{ node.node.description }}</p>
      <dl>
        <template v-if="node.node.fullPath">
          <dt>Ruta</dt>
          <dd><code>{{ node.node.fullPath }}</code></dd>
        </template>
        <template v-if="node.node.basePath">
          <dt>Base path</dt>
          <dd><code>{{ node.node.basePath }}</code></dd>
        </template>
        <template v-if="['area', 'domain', 'serviceDomain', 'api'].includes(node.node.kind)">
          <dt>Contenido</dt>
          <dd>
            <template v-if="node.node.kind !== 'api'">{{ node.stats.apis }} APIs · </template>{{ node.stats.operations }} operaciones
          </dd>
        </template>
        <template v-if="node.node.repositories?.length">
          <dt>Repositorios</dt>
          <dd>
            <a v-for="r in node.node.repositories" :key="r" :href="r" target="_blank" rel="noopener" class="repo">{{ r.replace(/^https?:\/\/[^/]+\//, '') }}</a>
          </dd>
        </template>
      </dl>

      <section v-if="node.node.issues" class="issues">
        <h3>⚠ Incumplimientos de gobierno</h3>
        <ul>
          <li v-for="(i, k) in issuesList(node.node.issues)" :key="k">{{ i }}</li>
        </ul>
      </section>
      <p v-else-if="node.stats.issues" class="issues-summary">
        ⚠ {{ node.stats.issues }} operaciones con incumplimientos de gobierno.
      </p>

      <section class="rels">
        <h3>Usa ({{ node.outgoing.length }})</h3>
        <p v-if="!node.outgoing.length" class="empty">Sin dependencias salientes en esta vista.</p>
        <ul>
          <li v-for="r in node.outgoing" :key="r.edgeId">
            <button type="button" class="link" @click="emit('select', r.node.id)">→ {{ r.node.name }}</button>
            <button type="button" class="count" title="Ver llamadas" @click="emit('selectEdge', r.edgeId)">{{ r.count }}</button>
          </li>
        </ul>
        <h3>Es usado por ({{ node.incoming.length }})</h3>
        <p v-if="!node.incoming.length" class="empty">Sin consumidores en esta vista.</p>
        <ul>
          <li v-for="r in node.incoming" :key="r.edgeId">
            <button type="button" class="link" @click="emit('select', r.node.id)">← {{ r.node.name }}</button>
            <button type="button" class="count" title="Ver llamadas" @click="emit('selectEdge', r.edgeId)">{{ r.count }}</button>
          </li>
        </ul>
      </section>
    </template>

    <!-- Relación -->
    <template v-else-if="edge">
      <h2 class="edge-title">
        <button type="button" class="link" @click="emit('select', edge.source.id)">{{ edge.source.name }}</button>
        <span class="arrow">→</span>
        <button type="button" class="link" @click="emit('select', edge.target.id)">{{ edge.target.name }}</button>
      </h2>
      <p class="desc">
        {{ edge.calls.length }} {{ edge.calls.length === 1 ? 'llamada' : 'llamadas' }} entre operaciones y contenedores.
        Pulsa una para mostrarla expandida en el diagrama.
      </p>
      <ul class="calls">
        <li v-for="(c, k) in edge.calls" :key="k">
          <button type="button" class="call" @click="emit('reveal', c.source.id)">
            <span v-if="c.source.method" class="chip small" :style="layerStyle(c.source)">{{ c.source.method }}</span>
            {{ c.source.name }}
          </button>
          <span class="arrow">↓ {{ c.protocol }}</span>
          <button type="button" class="call" @click="emit('reveal', c.target.id)">
            <span v-if="c.target.method" class="chip small" :style="layerStyle(c.target)">{{ c.target.method }}</span>
            {{ c.target.name }}
          </button>
        </li>
      </ul>
    </template>
  </aside>
</template>

<style scoped>
.panel {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--shadow);
  width: 360px;
  max-height: 100%;
  overflow: auto;
  padding: 14px 16px 18px;
  font-size: 13px;
  box-sizing: border-box;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.eyebrow {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
  font-weight: 600;
}
.close {
  all: unset;
  cursor: pointer;
  color: var(--muted);
  padding: 2px 6px;
  border-radius: 6px;
}
.close:hover {
  background: var(--hover);
}
h2 {
  font-size: 17px;
  margin: 6px 0 8px;
  word-break: break-word;
}
h3 {
  font-size: 12px;
  margin: 14px 0 6px;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.crumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 4px;
  font-size: 12px;
  margin-top: 6px;
}
.sep {
  color: var(--muted);
}
.link {
  all: unset;
  cursor: pointer;
  color: var(--accent);
  word-break: break-word;
}
.link:hover {
  text-decoration: underline;
}
.chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.chip {
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 11px;
  font-weight: 600;
  background: #f4f5f7;
}
.chip.small {
  padding: 0 6px;
  font-size: 10px;
  margin-right: 4px;
}
.actions {
  display: flex;
  gap: 8px;
  margin: 12px 0 4px;
}
.btn {
  border: 1px solid var(--border);
  background: #fff;
  border-radius: 8px;
  padding: 6px 12px;
  cursor: pointer;
  font: inherit;
}
.btn:hover {
  background: var(--hover);
}
.btn.primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.desc {
  color: #3d434b;
  line-height: 1.45;
}
dl {
  display: grid;
  grid-template-columns: 90px 1fr;
  gap: 6px 8px;
  margin: 8px 0;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
  word-break: break-word;
}
code {
  font-size: 12px;
}
.repo {
  display: block;
  color: var(--accent);
  font-size: 12px;
}
.issues {
  background: #fdecec;
  border: 1px solid #f3b4b4;
  border-radius: 8px;
  padding: 2px 12px 8px;
  margin-top: 10px;
}
.issues h3 {
  color: #b42318;
}
.issues ul {
  margin: 0;
  padding-left: 16px;
  color: #7a1b14;
}
.issues-summary {
  color: #b42318;
}
.rels ul,
.calls {
  list-style: none;
  margin: 0;
  padding: 0;
}
.rels li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 0;
  border-bottom: 1px solid #f0f1f3;
}
.count {
  all: unset;
  cursor: pointer;
  font-size: 11px;
  background: #eef2f7;
  border-radius: 999px;
  padding: 0 8px;
  height: 18px;
  line-height: 18px;
  flex: none;
}
.empty {
  color: var(--muted);
  margin: 0;
}
.edge-title {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.arrow {
  color: var(--muted);
}
.calls li {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f1f3;
}
.calls .arrow {
  font-size: 11px;
  padding-left: 8px;
}
.call {
  all: unset;
  cursor: pointer;
  word-break: break-word;
}
.call:hover {
  color: var(--accent);
}
</style>
