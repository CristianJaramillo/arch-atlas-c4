<script setup lang="ts">
import { ref } from 'vue'
import { KIND_COLORS, LAYER_COLORS } from '../model/c4Style'
import { ELEMENT_SHAPES, SHAPE_KEYS, shapeImage } from '../model/c4Shapes'
import type { Layer } from '../model/catalog'

const open = ref(false)
const layers = Object.entries(LAYER_COLORS) as [Layer, (typeof LAYER_COLORS)[Layer]][]

/** Miniatura de cada forma: SVG propio o una caja CSS para las nativas. */
const shapes = SHAPE_KEYS.map((key) => {
  const spec = ELEMENT_SHAPES[key]
  const scale = 26 / Math.max(spec.w, spec.h)
  const w = Math.round(spec.w * scale)
  const h = Math.round(spec.h * scale)
  const color = key === 'person' ? KIND_COLORS.person : KIND_COLORS.container
  return { key, spec, w, h, image: shapeImage(key, color, w, h) }
})
</script>

<template>
  <aside class="legend" :class="{ closed: !open }">
    <button class="legend-toggle" type="button" @click="open = !open" :aria-expanded="open">
      Leyenda {{ open ? '▾' : '▸' }}
    </button>
    <div v-if="open" class="legend-body">
      <h4>Elementos C4</h4>
      <ul>
        <li><span class="sw" :style="{ background: KIND_COLORS.person }" />Persona <em>(usuario)</em></li>
        <li><span class="sw" :style="{ background: KIND_COLORS.externalSystem }" />Sistema externo</li>
        <li><span class="sw" :style="{ background: KIND_COLORS.area }" />Business Area <em>(frontera)</em></li>
        <li><span class="sw" :style="{ background: KIND_COLORS.domain }" />Business Domain <em>(frontera)</em></li>
        <li><span class="sw" :style="{ background: KIND_COLORS.serviceDomain }" />Service Domain <em>(sistema)</em></li>
        <li><span class="sw" :style="{ background: KIND_COLORS.api }" />API / contenedor</li>
        <li><span class="sw" :style="{ background: KIND_COLORS.operation }" />Operación <em>(componente)</em></li>
      </ul>

      <h4>Capas <em>(botón ◐ Capas)</em></h4>
      <ul>
        <li v-for="[key, c] in layers" :key="key" :title="c.role">
          <span class="sw" :style="{ background: c.strong }" />
          <span class="sw sw-tint" :style="{ background: c.tint, borderColor: c.strong }" />
          {{ c.label }} <code>{{ key }}</code>
        </li>
      </ul>

      <h4>Formas</h4>
      <ul>
        <li v-for="s in shapes" :key="s.key" :title="s.spec.hint">
          <span class="shape">
            <img v-if="s.image" :src="s.image" :width="s.w" :height="s.h" alt="" />
            <span v-else class="native" :class="s.spec.native" :style="{ width: `${s.w}px`, height: `${s.h}px` }" />
          </span>
          {{ s.spec.label }} <code>{{ s.key }}</code>
        </li>
      </ul>

      <h4>Notación</h4>
      <ul>
        <li><span class="sw sw-stack" />Doble borde: se puede expandir</li>
        <li><span class="sw sw-boundary" />Punteado: frontera expandida</li>
        <li><span class="line" />Relación (grosor = nº de llamadas)</li>
        <li><span class="sw sw-issue" />Incumplimiento de gobierno</li>
      </ul>
      <p class="hint">
        Clic: detalle y relaciones · Doble clic: expandir / colapsar · Rueda: zoom
      </p>
    </div>
  </aside>
</template>

<style scoped>
.legend {
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: var(--shadow);
  font-size: 12px;
  width: 250px;
}
.legend.closed {
  width: auto;
}
.legend-toggle {
  all: unset;
  cursor: pointer;
  display: block;
  padding: 8px 12px;
  font-weight: 600;
  width: calc(100% - 24px);
}
.legend-body {
  padding: 0 12px 10px;
  max-height: calc(100vh - 140px);
  overflow-y: auto;
}
h4 em {
  text-transform: none;
  letter-spacing: 0;
}
h4 {
  margin: 8px 0 4px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
}
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
li {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
}
em {
  color: var(--muted);
  font-style: normal;
}
code {
  font-size: 10px;
  color: var(--muted);
}
.sw {
  display: inline-block;
  width: 18px;
  height: 12px;
  border-radius: 3px;
  flex: none;
}
.sw-tint {
  border: 1.5px solid;
}
.sw-stack {
  background: #1168bd;
  outline: 3px double #1168bd;
  outline-offset: 1px;
}
.sw-boundary {
  border: 2px dashed #8b929c;
}
.sw-issue {
  background: #dce8fc;
  box-shadow: 0 0 0 4px rgba(214, 40, 40, 0.35);
}
.shape {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  flex: none;
}
.native {
  display: inline-block;
  background: #438dd5;
}
.native.round-rectangle {
  border-radius: 4px;
}
.native.hexagon {
  clip-path: polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%);
}
.line {
  display: inline-block;
  width: 18px;
  border-top: 2px dashed #6b7280;
}
.hint {
  margin: 8px 0 0;
  color: var(--muted);
  line-height: 1.4;
}
</style>
