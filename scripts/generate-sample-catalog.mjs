/**
 * Genera `src/resources/api-catalog.json` con datos de ejemplo genéricos.
 *
 * Usa la taxonomía pública BIAN (Business Area → Business Domain → Service Domain)
 * y crea APIs ficticias en cuatro capas (RECEPTION, BUSINESS, DOMAIN, PROXY),
 * sus operaciones, las dependencias entre ellas y algunos incumplimientos de reglas
 * de nomenclatura para ejercitar el modo "⚠ Incumplimientos".
 *
 * Es determinista (semilla fija): ejecutarlo dos veces produce el mismo archivo.
 *
 *   node scripts/generate-sample-catalog.mjs
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// --- Aleatoriedad determinista -------------------------------------------------
let seed = 20261210
const rand = () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = (list) => list[Math.floor(rand() * list.length)]
const chance = (p) => rand() < p
const between = (min, max) => min + Math.floor(rand() * (max - min + 1))

const camel = (text) =>
  text
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i === 0 ? w[0].toLowerCase() : w[0].toUpperCase()) + w.slice(1))
    .join('')
const pascal = (text) => camel(text).replace(/^./, (c) => c.toUpperCase())
const kebab = (text) => camel(text).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

// --- Taxonomía BIAN (pública) y Service Domains del ejemplo -------------------
const AREAS = [
  {
    name: 'Sales and Service',
    composedOf: ['Channel Specific', 'Cross Channel', 'Customer Management', 'Sales', 'Marketing', 'Servicing'],
    backend: 'la plataforma de canales',
  },
  {
    name: 'Operations and Execution',
    composedOf: ['Loans and Deposits', 'Cards', 'Payments', 'Account Management', 'Operational Services'],
    backend: 'el core bancario',
  },
  {
    name: 'Reference Data',
    composedOf: ['Party', 'Product Management', 'Market Data', 'External Agency'],
    backend: 'el repositorio de datos maestros',
  },
  {
    name: 'Business Support',
    composedOf: ['Document Management and Archive', 'Finance', 'IT Management', 'Human Resource Management'],
    backend: 'el ERP corporativo',
  },
]

/** [Service Domain, Business Domain, ¿tiene API de recepción?, calificadores [nombre, descripción]] */
const SERVICE_DOMAINS = [
  ['Branch Location Operations', 'Channel Specific', true, [['Cash Drawer', 'la caja de la sucursal'], ['Teller Session', 'la sesión del cajero'], ['Branch Schedule', 'el horario de la sucursal']]],
  ['Contact Center Operations', 'Channel Specific', true, [['Call Record', 'el registro de la llamada'], ['Identity Check', 'la validación de identidad del cliente'], ['Callback Request', 'la solicitud de devolución de llamada']]],
  ['Customer Access Entitlement', 'Cross Channel', true, [['Access Profile', 'el perfil de acceso del cliente'], ['Device Binding', 'el enrolamiento del dispositivo'], ['Session Token', 'el token de sesión']]],
  ['Customer Workbench', 'Cross Channel', false, [['Customer Summary', 'el resumen del cliente'], ['Pending Task', 'las tareas pendientes del cliente']]],
  ['Customer Agreement', 'Customer Management', true, [['Agreement Terms', 'los términos del contrato'], ['Consent', 'el consentimiento del cliente'], ['Signature', 'la firma del contrato']]],
  ['Customer Credit Rating', 'Customer Management', false, [['Credit Score', 'la calificación crediticia'], ['Bureau Report', 'el reporte de buró'], ['Risk Profile', 'el perfil de riesgo']]],
  ['Customer Offer', 'Sales', true, [['Offer', 'la oferta comercial'], ['Pre Approval', 'la preaprobación de crédito'], ['Campaign Response', 'la respuesta a la campaña']]],
  ['Customer Case Management', 'Servicing', true, [['Complaint', 'la queja del cliente'], ['Service Request', 'la solicitud de servicio'], ['Case Resolution', 'la resolución del caso']]],
  ['Consumer Loan', 'Loans and Deposits', true, [['Loan Application', 'la solicitud de préstamo'], ['Disbursement', 'la disposición del préstamo'], ['Repayment Schedule', 'la tabla de amortización'], ['Early Payoff', 'la liquidación anticipada']]],
  ['Savings Account', 'Loans and Deposits', true, [['Account Opening', 'la apertura de la cuenta'], ['Interest Accrual', 'el devengo de intereses'], ['Withdrawal', 'el retiro']]],
  ['Term Deposit', 'Loans and Deposits', false, [['Deposit Placement', 'la constitución del depósito'], ['Maturity Instruction', 'la instrucción al vencimiento']]],
  ['Credit Card', 'Cards', true, [['Card Activation', 'la activación de la tarjeta'], ['Credit Limit', 'la línea de crédito'], ['Card Statement', 'el estado de cuenta de la tarjeta'], ['Card Block', 'el bloqueo de la tarjeta']]],
  ['Card Authorization', 'Cards', false, [['Authorization', 'la autorización de la compra'], ['Fraud Check', 'la validación antifraude']]],
  ['Payment Order', 'Payments', true, [['Transfer Order', 'la orden de transferencia'], ['Order Cancellation', 'la cancelación de la orden'], ['Beneficiary', 'el beneficiario']]],
  ['Payment Execution', 'Payments', false, [['Payment Instruction', 'la instrucción de pago'], ['Settlement', 'la liquidación del pago'], ['Payment Receipt', 'el comprobante de pago']]],
  ['Current Account', 'Account Management', true, [['Account Balance', 'el saldo de la cuenta'], ['Account Movements', 'los movimientos de la cuenta'], ['Overdraft', 'el sobregiro']]],
  ['Position Keeping', 'Account Management', false, [['Financial Booking', 'el asiento contable'], ['Position', 'la posición del producto']]],
  ['Party Reference Data Directory', 'Party', true, [['Party Profile', 'el perfil de la persona'], ['Contact Point', 'los datos de contacto'], ['Address', 'el domicilio']]],
  ['Product Directory', 'Product Management', false, [['Product Catalog', 'el catálogo de productos'], ['Product Fee', 'las comisiones del producto']]],
  ['Public Reference Data Management', 'Market Data', false, [['Exchange Rate', 'el tipo de cambio'], ['Holiday Calendar', 'el calendario de días inhábiles']]],
  ['Correspondence', 'Document Management and Archive', false, [['Notification', 'la notificación al cliente'], ['Email Message', 'el correo electrónico'], ['Sms Message', 'el mensaje SMS']]],
  ['Document Directory', 'Document Management and Archive', true, [['Document', 'el documento'], ['Document Metadata', 'los metadatos del documento']]],
  ['Financial Accounting', 'Finance', false, [['Ledger Entry', 'el asiento en el libro mayor'], ['Accounting Period', 'el periodo contable']]],
  ['Systems Operations', 'IT Management', false, [['Health Check', 'el estado del servicio'], ['Audit Log', 'la bitácora de auditoría']]],
]

/** Orquestaciones de la capa BUSINESS, una API por Business Area. */
const ORCHESTRATIONS = {
  'Sales and Service': [['Execute', 'Customer Onboarding', 'orquestar el alta de un cliente nuevo'], ['Execute', 'Product Sale', 'orquestar la contratación de un producto'], ['Retrieve', 'Customer Overview', 'consolidar la vista 360 del cliente'], ['Initiate', 'Case Escalation', 'escalar un caso de servicio']],
  'Operations and Execution': [['Initiate', 'Loan Origination', 'orquestar la originación de un préstamo'], ['Execute', 'Bill Payment', 'orquestar el pago de un servicio'], ['Execute', 'Card Replacement', 'orquestar la reposición de una tarjeta'], ['Retrieve', 'Account Dashboard', 'consolidar saldos y movimientos del cliente']],
  'Reference Data': [['Retrieve', 'Product Eligibility', 'determinar los productos a los que el cliente es elegible'], ['Update', 'Party Data', 'sincronizar los datos maestros del cliente']],
  'Business Support': [['Execute', 'Statement Delivery', 'orquestar la entrega de estados de cuenta'], ['Notify', 'Customer Alert', 'enviar alertas multicanal al cliente'], ['Execute', 'Daily Closing', 'orquestar el cierre contable diario']],
}

const ACTIONS = {
  Initiate: ['POST', 'iniciar'],
  Register: ['POST', 'registrar'],
  Evaluate: ['POST', 'evaluar'],
  Request: ['POST', 'solicitar'],
  Notify: ['POST', 'notificar'],
  Retrieve: ['GET', 'consultar'],
  Update: ['PUT', 'actualizar'],
  Execute: ['PUT', 'ejecutar'],
  Control: ['PUT', 'controlar'],
  Capture: ['PATCH', 'capturar'],
  Exchange: ['PATCH', 'intercambiar'],
}
const DOMAIN_ACTIONS = ['Retrieve', 'Retrieve', 'Register', 'Update', 'Evaluate', 'Initiate', 'Execute', 'Control', 'Capture']
const PROXY_ACTIONS = ['Retrieve', 'Register', 'Update', 'Execute']
const RECEPTION_ACTIONS = ['Retrieve', 'Initiate', 'Request', 'Update', 'Evaluate']

const LAYER_PREFIX = { RECEPTION: 'Rec', BUSINESS: 'Bus', DOMAIN: 'Dom', PROXY: 'Prx' }

// --- Construcción del catálogo -------------------------------------------------
const stereotypes = []
const apis = []
const apiOperations = []
const edges = []

const areaBySlug = new Map()
for (const area of AREAS) {
  const slug = camel(area.name)
  const node = {
    name: area.name,
    stereotype: 'BusinessArea',
    composedOf: area.composedOf,
    slug,
    data: { id: slug, name: `${area.name} \n <<BusinessArea>>`, description: 'BusinessArea', active: true, type: 'BusinessArea', width: 200 },
  }
  areaBySlug.set(slug, { ...area, node })
  stereotypes.push(node)
}

const sdNodes = new Map()
for (const [name, businessDomain] of SERVICE_DOMAINS) {
  const slug = camel(name)
  const node = {
    name,
    stereotype: 'ServiceDomain',
    isPartOf: businessDomain,
    slug,
    data: { id: slug, name: `${name} \n <<ServiceDomain>>`, description: 'ServiceDomain', active: true, type: 'ServiceDomain', width: 200 },
  }
  sdNodes.set(name, node)
  stereotypes.push(node)
}

const areaOf = (businessDomain) => AREAS.find((a) => a.composedOf.includes(businessDomain))

let apiSeq = 0
let opSeq = 0

function createApi(layer, displayName, parent, basePath) {
  const name = `${LAYER_PREFIX[layer]} ${displayName}`
  const id = `API${String(apiSeq++).padStart(4, '0')}`
  const repo = `${LAYER_PREFIX[layer].toLowerCase()}-${kebab(displayName)}`
  const api = {
    name,
    type: layer,
    specification: chance(0.35) ? 'OAS' : 'RAML',
    version: `${between(1, 2)}.${between(0, 4)}.${between(0, 9)}`,
    basePath,
    repositories: [
      { url: `https://git.example.com/arch-demo/api-${repo}` },
      { url: `https://git.example.com/arch-demo/svc-${repo}` },
    ],
    data: { id, name: `${name} \n <<${layer}>>`, description: layer, active: true, type: 'API', width: 300, parent },
  }
  apis.push(api)
  return api
}

/** Incumplimientos de gobierno: algunos se reflejan en el método o la ruta generados. */
function governanceIssues(action, qualifier, method) {
  const issues = []
  const actionLower = action.toLowerCase()
  // Método equivocado: un término de acción GET/PUT/PATCH publicado como POST.
  if (method !== 'POST' && chance(0.1)) {
    issues.push(`Invalid Action Term "${actionLower}" for HTTP method "POST". For Action Term "${actionLower}" use "${method === 'GET' ? 'GET' : 'PUT,PATCH'}"`)
    method = 'POST'
  }
  if (chance(0.05)) {
    issues.push(`The Behavior Qualifier cannot include the action term value "${actionLower}". Remove the Action Term of "${actionLower}${pascal(qualifier)}".`)
    qualifier = `${actionLower} ${qualifier}`
  }
  if (chance(0.06)) issues.push(`This operation requires changing the description response "Success" to "${method === 'POST' ? 'Created' : 'OK'}".`)
  if (chance(0.03)) issues.push('This operation requires changing the description response "Not content" to "No Content".')
  return { issues, method, qualifier }
}

function createOperation(api, layer, action, qualifierName, description) {
  const base = ACTIONS[action][0]
  const { issues, method, qualifier } = governanceIssues(action, qualifierName, base)
  const operationId = `${LAYER_PREFIX[layer]}_${action}${pascal(qualifier)}V1`
  const operationPath = `/v1/${camel(qualifier)}/${action.toLowerCase()}`
  const id = `OP${String(opSeq++).padStart(5, '0')}`
  const op = {
    type: layer,
    operationId,
    method,
    basePath: api.basePath,
    operationVersionPath: 'v1',
    operationPath,
    fullPath: `${method} ${api.basePath}${operationPath}`,
    description,
    errors: issues.join('\n'),
    data: { id, name: `${operationId} \n <<Operation>>`, description, active: false, type: layer, width: 300, parent: api.data.id },
  }
  apiOperations.push(op)
  return { op, qualifier: qualifierName }
}

const link = (source, target) => {
  if (!edges.some((e) => e.data.source === source.data.id && e.data.target === target.data.id))
    edges.push({ data: { source: source.data.id, target: target.data.id, label: 'HTTPS' } })
}

const unique = (list, count) => {
  const pool = [...list]
  const out = []
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0])
  return out
}

// Capas DOMAIN y PROXY de cada Service Domain; RECEPTION cuando aplica.
const bySd = new Map()
for (const [name, businessDomain, hasReception, qualifiers] of SERVICE_DOMAINS) {
  const sd = sdNodes.get(name)
  const area = areaOf(businessDomain)
  const basePath = `/${camel(businessDomain)}/${sd.slug}`
  const entry = { area: area.name, domainOps: [], proxyOps: [], receptionOps: [] }

  const domainApi = createApi('DOMAIN', name, sd.slug, basePath)
  for (const [q, qEs] of qualifiers) {
    for (const action of unique(DOMAIN_ACTIONS, between(1, 2))) {
      entry.domainOps.push(createOperation(domainApi, 'DOMAIN', action, q, `Operación encargada de ${ACTIONS[action][1]} ${qEs}.`))
    }
  }

  const proxyApi = createApi('PROXY', name, sd.slug, `/system${basePath}`)
  for (const [q, qEs] of qualifiers) {
    const action = pick(PROXY_ACTIONS)
    entry.proxyOps.push(createOperation(proxyApi, 'PROXY', action, q, `Fachada hacia ${area.backend} para ${ACTIONS[action][1]} ${qEs}.`))
  }

  if (hasReception) {
    const receptionApi = createApi('RECEPTION', name, sd.slug, `/channel${basePath}`)
    for (const [q, qEs] of unique(qualifiers, between(2, qualifiers.length))) {
      const action = pick(RECEPTION_ACTIONS)
      entry.receptionOps.push(createOperation(receptionApi, 'RECEPTION', action, q, `Punto de entrada de los canales digitales para ${ACTIONS[action][1]} ${qEs}.`))
    }
  }
  bySd.set(name, entry)
}

// Capa BUSINESS: una API de orquestación por Business Area.
const businessOpsByArea = new Map()
for (const area of AREAS) {
  const api = createApi('BUSINESS', area.name, camel(area.name), `/${camel(area.name)}`)
  const ops = ORCHESTRATIONS[area.name].map(([action, q, es]) => createOperation(api, 'BUSINESS', action, q, `Operación encargada de ${es}.`))
  businessOpsByArea.set(area.name, ops)
}

// Dependencias.
const allDomainOps = [...bySd.values()].flatMap((e) => e.domainOps)
const allProxyOps = [...bySd.values()].flatMap((e) => e.proxyOps)

for (const entry of bySd.values()) {
  // RECEPTION → DOMAIN del mismo calificador (o BUSINESS en algunos casos).
  for (const rec of entry.receptionOps) {
    if (chance(0.2)) link(rec.op, pick(businessOpsByArea.get(entry.area)).op)
    const sameQualifier = entry.domainOps.filter((d) => d.qualifier === rec.qualifier)
    link(rec.op, pick(sameQualifier.length ? sameQualifier : entry.domainOps).op)
  }
  // DOMAIN → PROXY del mismo calificador; a veces también hacia otro Service Domain.
  for (const dom of entry.domainOps) {
    const proxy = entry.proxyOps.find((p) => p.qualifier === dom.qualifier)
    if (proxy && chance(0.85)) link(dom.op, proxy.op)
    if (chance(0.15)) link(dom.op, pick(allProxyOps).op)
  }
}

// BUSINESS → DOMAIN: cada orquestación usa varios Service Domains.
for (const [areaName, ops] of businessOpsByArea) {
  const local = [...bySd.values()].filter((e) => e.area === areaName).flatMap((e) => e.domainOps)
  for (const bus of ops) {
    for (const dom of unique(local, between(2, 3))) link(bus.op, dom.op)
    if (chance(0.5)) link(bus.op, pick(allDomainOps).op)
  }
}

const catalog = {
  apiOperations,
  stereotypes,
  apis,
  edges,
  numberOfApis: apis.length,
  numberOfOperations: apiOperations.length,
}

const target = fileURLToPath(new URL('../src/resources/api-catalog.json', import.meta.url))
writeFileSync(target, JSON.stringify(catalog, null, 2) + '\n')
console.log(`api-catalog.json: ${apis.length} APIs, ${apiOperations.length} operaciones, ${edges.length} dependencias, ${apiOperations.filter((o) => o.errors).length} con incumplimientos`)
