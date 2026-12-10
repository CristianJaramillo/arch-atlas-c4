<script setup lang="ts">
import { ref } from 'vue'
import { KIND_COLORS, LAYER_COLORS } from '../model/c4Style'
import type { Layer } from '../model/catalog'

const open = ref(false)
const layers = Object.entries(LAYER_COLORS) as [Layer, (typeof LAYER_COLORS)[Layer]][]
</script>

<template>
  <aside class="legend" :class="{ closed: !open }">
    <button class="legend-toggle" type="button" @click="open = !open" :aria-expanded="open">
      Leyenda {{ open ? '▾' : '▸' }}
    </button>
    <div v-if="open" class="legend-body">
      <h4>Jerarquía BIAN → C4</h4>
      <ul>
        <li><span class="sw" :style="{ background: KIND_COLORS.area }" />Business Area <em>(frontera)</em></li>
        <li><span class="sw" :style="{ background: KIND_COLORS.domain }" />Business Domain <em>(frontera)</em></li>
        <li><span class="sw" :style="{ background: KIND_COLORS.serviceDomain }" />Service Domain <em>(sistema)</em></li>
        <li><span class="sw sw-api" />API <em>(contenedor)</em></li>
        <li><span class="sw sw-op" />Operación <em>(componente)</em></li>
      </ul>

      <h4>Capa de integración</h4>
      <ul>
        <li v-for="[key, c] in layers" :key="key" :title="c.role">
          <span class="sw" :style="{ background: c.strong }" />
          <span class="sw sw-tint" :style="{ background: c.tint, borderColor: c.strong }" />
          {{ c.label }} <code>{{ key }}</code>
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
.sw-api {
  background: linear-gradient(90deg, #1f63c6 25%, #13795b 25% 50%, #8a6100 50% 75%, #b4510f 75%);
}
.sw-op {
  background: #dce8fc;
  border: 1.5px solid #1f63c6;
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
