/**
 * Code View: diagrama de secuencia Mermaid de una operación.
 *
 * Parte de la operación elegida y:
 *  1. Antepone la cadena de quien la invoca, buscando hacia atrás un camino que
 *     empiece, de preferencia, en una persona (Cliente → App → API de recepción…).
 *  2. Recorre hacia adelante sus dependencias (dominio → proxy → sistema externo,
 *     base de datos, broker), con respuestas y activaciones.
 *
 * Cada participante es un contenedor (la API de la operación), una persona, un
 * contenedor que no es API o un sistema externo. En términos C4 equivale a un
 * diagrama dinámico; aquí se usa como vista de nivel código.
 */
import type { ArchModel, ArchNode, ArchRelation } from './catalog'
import { ancestorsOf, operationsUnder } from './catalog'

const MAX_MESSAGES = 120
const MAX_DEPTH = 8

export interface SequenceDiagram {
  code: string
  participants: number
  messages: number
  truncated: boolean
}

/** Índices de relaciones salientes y entrantes por id de nodo. */
function indexRelations(model: ArchModel) {
  const out = new Map<string, ArchRelation[]>()
  const inc = new Map<string, ArchRelation[]>()
  for (const r of model.relations) {
    if (!out.has(r.source)) out.set(r.source, [])
    if (!inc.has(r.target)) inc.set(r.target, [])
    out.get(r.source)!.push(r)
    inc.get(r.target)!.push(r)
  }
  return { out, inc }
}

const cache = new WeakMap<ArchModel, ReturnType<typeof indexRelations>>()
const relationsOf = (model: ArchModel) => {
  if (!cache.has(model)) cache.set(model, indexRelations(model))
  return cache.get(model)!
}

/**
 * Operaciones que sirven de punto de partida para un elemento seleccionado:
 * la propia operación, las de una API o frontera, o las que invoca una persona
 * o un contenedor (directamente o a través de una aplicación).
 */
export function entryOperations(model: ArchModel, id: string): ArchNode[] {
  const node = model.nodes.get(id)
  if (!node) return []
  if (node.kind === 'operation') return [node]
  if (node.kind === 'api' || node.kind === 'area' || node.kind === 'domain' || node.kind === 'serviceDomain') {
    return operationsUnder(model, id)
  }
  const { out } = relationsOf(model)
  const found = new Map<string, ArchNode>()
  const visit = (nodeId: string, hops: number) => {
    for (const r of out.get(nodeId) ?? []) {
      const t = model.nodes.get(r.target)!
      if (t.kind === 'operation') found.set(t.id, t)
      else if (hops < 2) visit(t.id, hops + 1)
    }
  }
  visit(id, 0)
  return [...found.values()]
}

/**
 * Camino de invocación hacia atrás hasta un origen: `originId` si se puede
 * llegar a él; si no, la persona más cercana; si no, cualquier nodo sin llamadores.
 */
function callerPath(model: ArchModel, opId: string, originId?: string): ArchNode[] {
  const { inc } = relationsOf(model)
  const parent = new Map<string, string | null>([[opId, null]])
  const queue = [opId]
  let fallback: string | null = null
  let nearestPerson: string | null = null
  while (queue.length) {
    const id = queue.shift()!
    const node = model.nodes.get(id)!
    if (id === originId && id !== opId) return unwind(model, parent, id)
    if (node.kind === 'person' && !nearestPerson) {
      nearestPerson = id
      if (!originId) break
    }
    const callers = inc.get(id) ?? []
    if (!callers.length && id !== opId && !fallback) fallback = id
    for (const r of callers) {
      if (parent.has(r.source)) continue
      parent.set(r.source, id)
      queue.push(r.source)
    }
  }
  const start = nearestPerson ?? fallback
  return start ? unwind(model, parent, start) : [model.nodes.get(opId)!]
}

function unwind(model: ArchModel, parent: Map<string, string | null>, from: string): ArchNode[] {
  const path: ArchNode[] = []
  for (let id: string | null = from; id; id = parent.get(id) ?? null) path.push(model.nodes.get(id)!)
  return path
}

/** `originId`: elemento desde el que se abrió la vista (persona, aplicación…), si lo hay. */
export function buildSequence(model: ArchModel, opId: string, originId?: string): SequenceDiagram {
  const { out } = relationsOf(model)
  const focus = model.nodes.get(opId)!

  // --- Participantes ---------------------------------------------------------
  const participantOf = (n: ArchNode): ArchNode => (n.kind === 'operation' ? model.nodes.get(n.parentId!)! : n)
  const used = new Map<string, ArchNode>()
  const alias = (n: ArchNode) => {
    const p = participantOf(n)
    used.set(p.id, p)
    return `P_${p.id.replace(/[^A-Za-z0-9_]/g, '_')}`
  }

  // --- Mensajes --------------------------------------------------------------
  const lines: string[] = []
  let messages = 0
  let truncated = false
  const send = (line: string) => {
    if (messages >= MAX_MESSAGES) {
      truncated = true
      return false
    }
    lines.push(line)
    messages++
    return true
  }

  const callLabel = (target: ArchNode, rel: ArchRelation, source: ArchNode) => {
    if (target.kind === 'operation') return `${target.method} ${target.name}`
    if (target.kind === 'person') return 'Notifica'
    if (target.shape === 'database') return `${rel.protocol || 'SQL'} · ${/_Retrieve/.test(source.name) ? 'consulta' : 'escribe'}`
    if (target.shape === 'broker') return `${rel.protocol || 'Evento'} · publica evento`
    if (target.kind === 'externalSystem') return `${rel.protocol || 'Llamada'} · ${target.name}`
    return rel.protocol ? `Usa [${rel.protocol}]` : `Usa ${target.name}`
  }
  const replyLabel = (target: ArchNode) => {
    if (target.kind === 'operation') return target.method === 'POST' ? '201 Created' : '200 OK'
    if (target.shape === 'database') return 'Resultado'
    return 'Respuesta'
  }

  const deliveredEvents = new Set<string>()

  /** Llamadas que hace `node` (operación o contenedor), en profundidad. */
  const expand = (node: ArchNode, depth: number, stack: Set<string>) => {
    for (const rel of out.get(node.id) ?? []) {
      const target = model.nodes.get(rel.target)!
      const from = alias(node)
      const to = alias(target)
      if (target.shape === 'broker') {
        if (!send(`${from}-)${to}: ${clean(callLabel(target, rel, node))}`)) return
        if (!deliveredEvents.has(target.id)) {
          deliveredEvents.add(target.id)
          for (const d of out.get(target.id) ?? []) {
            const consumer = model.nodes.get(d.target)!
            if (!send(`${to}-)${alias(consumer)}: ${clean(`${d.protocol || 'Evento'} · entrega a ${consumer.name}`)}`)) return
          }
        }
        continue
      }
      const recurse = target.kind === 'operation' && !stack.has(target.id) && depth < MAX_DEPTH
      if (!send(`${from}->>+${to}: ${clean(callLabel(target, rel, node))}`)) return
      if (recurse) {
        stack.add(target.id)
        expand(target, depth + 1, stack)
        stack.delete(target.id)
      }
      lines.push(`${to}-->>-${from}: ${clean(replyLabel(target))}`)
    }
  }

  // 1. Cadena de invocación hasta la operación.
  const path = callerPath(model, opId, originId)
  const opened: [string, string, ArchNode][] = []
  for (let i = 0; i < path.length - 1; i++) {
    const source = path[i]!
    const target = path[i + 1]!
    const rel = (out.get(source.id) ?? []).find((r) => r.target === target.id)!
    const from = alias(source)
    const to = alias(target)
    send(`${from}->>+${to}: ${clean(callLabel(target, rel, source))}`)
    opened.push([from, to, target])
  }
  if (path.length === 1) alias(focus)

  // 2. Dependencias de la operación.
  lines.push(`Note over ${alias(focus)}: ${clean(focus.name)}`)
  expand(focus, 0, new Set([focus.id]))

  // 3. Respuestas de la cadena, en orden inverso.
  for (const [from, to, target] of opened.reverse()) lines.push(`${to}-->>-${from}: ${clean(replyLabel(target))}`)
  if (truncated) lines.push(`Note over ${alias(focus)}: Diagrama recortado a ${MAX_MESSAGES} mensajes`)

  // --- Declaración de participantes, ordenados como en C4 (de fuera hacia dentro).
  const order = (n: ArchNode) => {
    if (n.kind === 'person') return 0
    if (n.kind === 'container' && (n.shape === 'webView' || n.shape === 'mobileApp')) return 1
    if (n.kind === 'api') return 2 + ['RECEPTION', 'BUSINESS', 'DOMAIN', 'PROXY'].indexOf(n.layer ?? 'DOMAIN')
    if (n.kind === 'container') return 7
    return 8 // sistemas externos
  }
  const participants = [...used.values()].sort((a, b) => order(a) - order(b))
  const declare = (n: ArchNode) => {
    const id = `P_${n.id.replace(/[^A-Za-z0-9_]/g, '_')}`
    const label = clean(n.name)
    if (n.kind === 'person') return `actor ${id} as ${label}`
    if (n.shape === 'database') return `participant ${id}@{ "type": "database" } as ${label}`
    if (n.shape === 'broker') return `participant ${id}@{ "type": "queue" } as ${label}`
    return `participant ${id} as ${label}`
  }
  const internal = participants.filter((p) => p.kind !== 'externalSystem')
  const external = participants.filter((p) => p.kind === 'externalSystem')

  const area = ancestorsOf(model, focus.id)[0]?.name
  const header = [
    'sequenceDiagram',
    `  title ${clean(`${focus.name}${area ? ` · ${area}` : ''}`)}`,
    '  autonumber',
    ...internal.map((p) => `  ${declare(p)}`),
    ...(external.length ? ['  box rgb(236,238,241) Sistemas externos', ...external.map((p) => `    ${declare(p)}`), '  end'] : []),
  ]
  return {
    code: [...header, ...lines.map((l) => `  ${l}`)].join('\n'),
    participants: participants.length,
    messages: lines.filter((l) => /->>|-\)/.test(l)).length,
    truncated,
  }
}

/** Quita caracteres que rompen la sintaxis de Mermaid en etiquetas. */
const clean = (text: string) => text.replace(/[;#:]/g, ' ').replace(/\s+/g, ' ').trim()
