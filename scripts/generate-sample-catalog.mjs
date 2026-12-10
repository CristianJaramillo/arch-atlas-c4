/**
 * Genera `src/resources/api-catalog.json` con datos de ejemplo genéricos.
 *
 * Usa la taxonomía pública BIAN (Business Area → Business Domain → Service Domain)
 * y crea APIs ficticias en cuatro capas (RECEPTION, BUSINESS, DOMAIN, PROXY),
 * sus operaciones, las dependencias entre ellas y algunos incumplimientos de reglas
 * de nomenclatura para ejercitar el modo "⚠ Incumplimientos".
 *
 * También crea contenedores que no son APIs, para mostrar todas las formas C4:
 * bases de datos, un broker de eventos y aplicaciones web y móviles; las personas
 * que usan esas plataformas y los sistemas externos a los que llegan los proxies.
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
    external: 'crm',
  },
  {
    name: 'Operations and Execution',
    composedOf: ['Loans and Deposits', 'Cards', 'Payments', 'Account Management', 'Operational Services'],
    external: 'core',
  },
  {
    name: 'Reference Data',
    composedOf: ['Party', 'Product Management', 'Market Data', 'External Agency'],
    external: 'mdm',
  },
  {
    name: 'Business Support',
    composedOf: ['Document Management and Archive', 'Finance', 'IT Management', 'Human Resource Management'],
    external: 'erp',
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

/** Sistemas externos: [clave, nombre, tecnología, descripción, protocolo con que lo llaman los proxies]. */
const EXTERNAL_SYSTEMS = [
  ['core', 'Core bancario', 'Mainframe', 'Sistema de registro de cuentas, préstamos y depósitos.', 'IBM MQ'],
  ['cards', 'Procesador de tarjetas', 'Servicio de terceros', 'Emisión, autorización y compensación de tarjetas.', 'ISO 8583'],
  ['bureau', 'Buró de crédito', 'Servicio de terceros', 'Historial y calificación crediticia de las personas.', 'HTTPS'],
  ['payments', 'Red de pagos interbancaria', 'Cámara de compensación', 'Liquidación de transferencias entre bancos.', 'ISO 20022'],
  ['messaging', 'Proveedor de mensajería', 'SaaS', 'Envío de SMS y correo electrónico.', 'HTTPS'],
  ['idp', 'Proveedor de identidad', 'SaaS', 'Autenticación y emisión de tokens.', 'OIDC'],
  ['crm', 'Plataforma CRM', 'SaaS', 'Gestión comercial y de la relación con el cliente.', 'HTTPS'],
  ['mdm', 'Repositorio de datos maestros', 'MDM', 'Datos de referencia de personas y productos.', 'HTTPS'],
  ['erp', 'ERP corporativo', 'ERP', 'Contabilidad, finanzas y operación interna.', 'SOAP'],
]

/** Sistema externo de cada Service Domain; si no aparece, el de su Business Area. */
const SD_EXTERNAL = {
  'Customer Access Entitlement': 'idp',
  'Customer Credit Rating': 'bureau',
  'Credit Card': 'cards',
  'Card Authorization': 'cards',
  'Payment Order': 'payments',
  'Payment Execution': 'payments',
  Correspondence: 'messaging',
}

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

/** Forma de cada capa: los microservicios de dominio son hexagonales y los proxies, cajas C4 clásicas. */
const LAYER_SHAPE = { RECEPTION: 'default', BUSINESS: 'default', DOMAIN: 'hexagonal', PROXY: 'container' }

const DATABASES = [['PostgreSQL', 'JDBC'], ['Oracle Database', 'JDBC'], ['MongoDB', 'MongoDB Wire'], ['Redis', 'RESP']]
/** Acciones de dominio que leen o escriben en la base de datos del Service Domain. */
const PERSISTENT_ACTIONS = new Set(['Retrieve', 'Register', 'Update', 'Initiate', 'Capture'])
/** Acciones de dominio que publican eventos en el broker. */
const EVENT_ACTIONS = new Set(['Execute', 'Control', 'Notify'])

// --- Construcción del catálogo -------------------------------------------------
const stereotypes = []
const apis = []
const apiOperations = []
const edges = []
const containers = []
const people = []
const externalSystems = []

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
  if (LAYER_SHAPE[layer] !== 'default') api.shape = LAYER_SHAPE[layer]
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

const link = (source, target, protocol = 'HTTPS') => {
  if (!edges.some((e) => e.data.source === source.data.id && e.data.target === target.data.id))
    edges.push({ data: { source: source.data.id, target: target.data.id, label: protocol } })
}

let containerSeq = 0
function createContainer(shape, name, technology, description, parent, repo) {
  const id = `CNT${String(containerSeq++).padStart(4, '0')}`
  const container = { name, shape, technology, description, data: { id, parent } }
  if (repo) container.repositories = [{ url: `https://git.example.com/arch-demo/${repo}` }]
  containers.push(container)
  return container
}

const unique = (list, count) => {
  const pool = [...list]
  const out = []
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0])
  return out
}

// Sistemas externos (elementos raíz).
const externals = new Map()
EXTERNAL_SYSTEMS.forEach(([key, name, technology, description, protocol], i) => {
  const ext = { name, technology, description, data: { id: `EXT${String(i).padStart(3, '0')}` } }
  externalSystems.push(ext)
  externals.set(key, { ext, protocol })
})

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

  const backend = externals.get(SD_EXTERNAL[name] ?? area.external)
  const proxyApi = createApi('PROXY', name, sd.slug, `/system${basePath}`)
  for (const [q, qEs] of qualifiers) {
    const action = pick(PROXY_ACTIONS)
    const proxy = createOperation(proxyApi, 'PROXY', action, q, `Fachada hacia ${backend.ext.name} para ${ACTIONS[action][1]} ${qEs}.`)
    entry.proxyOps.push(proxy)
    link(proxy.op, backend.ext, backend.protocol)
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

// Contenedores que no son APIs ------------------------------------------------

// Bases de datos: una por Service Domain con persistencia propia.
for (const [name] of SERVICE_DOMAINS) {
  const entry = bySd.get(name)
  const persistent = entry.domainOps.filter((d) => PERSISTENT_ACTIONS.has(d.op.operationId.match(/^Dom_([A-Z][a-z]+)/)[1]))
  if (!persistent.length || chance(0.25)) continue
  const [technology, protocol] = pick(DATABASES)
  const db = createContainer('database', `BD ${name}`, technology, `Almacena la información del Service Domain ${name}.`, sdNodes.get(name).slug)
  for (const d of persistent) link(d.op, db, protocol)
}

// Broker de eventos corporativo: los dominios publican y Correspondence consume.
const broker = createContainer(
  'broker',
  'Event Broker',
  'Apache Kafka',
  'Bus de eventos corporativo para la comunicación asíncrona entre Service Domains.',
  camel('Business Support'),
  'platform-event-broker',
)
for (const d of allDomainOps) {
  if (EVENT_ACTIONS.has(d.op.operationId.match(/^Dom_([A-Z][a-z]+)/)[1])) link(d.op, broker, 'Kafka')
}
for (const d of bySd.get('Correspondence').domainOps) link(broker, d.op, 'Kafka')

// Canales digitales: consumen la capa de recepción.
const allReceptionOps = [...bySd.values()].flatMap((e) => e.receptionOps)
const channels = [
  [createContainer('webView', 'Banca en línea', 'React SPA', 'Portal web de autoservicio para clientes.', camel('Sales and Service'), 'channel-web-banking'), 0.7],
  [createContainer('mobileApp', 'App móvil', 'Flutter', 'Aplicación móvil para clientes en iOS y Android.', camel('Sales and Service'), 'channel-mobile-app'), 0.55],
]
for (const [channel, share] of channels) {
  for (const rec of allReceptionOps) if (chance(share)) link(channel, rec.op)
}

// Backoffice interno: usa las orquestaciones de negocio.
const backoffice = createContainer('webView', 'Portal de backoffice', 'Angular', 'Herramienta interna para operaciones y soporte.', camel('Business Support'), 'backoffice-portal')
for (const ops of businessOpsByArea.values()) for (const bus of ops) if (chance(0.5)) link(backoffice, bus.op)

// Personas que usan las plataformas -------------------------------------------
let personSeq = 0
function createPerson(name, description) {
  const person = { name, description, data: { id: `PER${String(personSeq++).padStart(3, '0')}` } }
  people.push(person)
  return person
}
const customer = createPerson('Cliente', 'Persona que consulta y opera sus productos desde los canales digitales.')
for (const [channel] of channels) link(customer, channel, '')

const teller = createPerson('Ejecutivo de sucursal', 'Atiende a los clientes en ventanilla.')
for (const rec of bySd.get('Branch Location Operations').receptionOps) link(teller, rec.op, '')

const agent = createPerson('Agente de contact center', 'Atiende llamadas y casos de servicio de los clientes.')
for (const name of ['Contact Center Operations', 'Customer Case Management'])
  for (const rec of bySd.get(name).receptionOps) link(agent, rec.op, '')

const analyst = createPerson('Analista de operaciones', 'Opera procesos internos y da soporte desde el backoffice.')
link(analyst, backoffice, '')

const catalog = {
  people,
  externalSystems,
  apiOperations,
  stereotypes,
  apis,
  containers,
  edges,
  numberOfApis: apis.length,
  numberOfOperations: apiOperations.length,
}

const target = fileURLToPath(new URL('../src/resources/api-catalog.json', import.meta.url))
writeFileSync(target, JSON.stringify(catalog, null, 2) + '\n')
console.log(`api-catalog.json: ${people.length} personas, ${externalSystems.length} sistemas externos, ${apis.length} APIs, ${containers.length} contenedores, ${apiOperations.length} operaciones, ${edges.length} dependencias, ${apiOperations.filter((o) => o.errors).length} con incumplimientos`)
