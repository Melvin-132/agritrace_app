import { Contract, JsonRpcProvider, Wallet, keccak256, randomBytes, toUtf8Bytes } from 'ethers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import type { AgriculturalLot, NewLotInput, TraceEvent } from '../src/features/lots/types'
import { canManageLot, canReceiveLot, classifyReceipt } from './workflow'

interface Env {
  DB: D1Database
  FIREBASE_PROJECT_ID: string
  FRONTEND_ORIGIN: string
  SEPOLIA_RPC_URL: string
  REGISTRY_ADDRESS: string
  REGISTRY_PRIVATE_KEY: string
}

type Identity = { uid: string; email: string; name: string }

class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

const registryAbi = [
  'function anchorProof(bytes32 lotKey, bytes32 proofHash) external',
  'function hasProof(bytes32 lotKey, bytes32 proofHash) view returns (bool)',
]
const firebaseKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))

function corsHeaders(request: Request, env: Env) {
  return {
    'Access-Control-Allow-Origin': env.FRONTEND_ORIGIN || '',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  }
}

function jsonResponse(request: Request, env: Env, status: number, value: unknown) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...corsHeaders(request, env), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

async function readJson(request: Request) {
  const contentLength = Number(request.headers.get('Content-Length') || 0)
  if (contentLength > 2 * 1024 * 1024) throw new ApiError(413, 'La requête est trop volumineuse.')
  const text = await request.text()
  if (text.length > 2 * 1024 * 1024) throw new ApiError(413, 'La requête est trop volumineuse.')
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Object required')
    return value as Record<string, unknown>
  } catch {
    throw new ApiError(400, 'Le contenu envoyé n’est pas un JSON valide.')
  }
}

async function requireIdentity(request: Request, env: Env): Promise<Identity> {
  const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
  if (!token || !env.FIREBASE_PROJECT_ID) throw new ApiError(401, 'Connecte-toi avec un compte vérifié.')

  try {
    const { payload } = await jwtVerify(token, firebaseKeys, {
      audience: env.FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      algorithms: ['RS256'],
    })
    if (payload.email_verified !== true || typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      throw new ApiError(403, 'Confirme ton adresse e-mail avant de modifier un lot.')
    }
    return { uid: payload.sub, email: payload.email.toLowerCase(), name: typeof payload.name === 'string' ? payload.name : 'Acteur vérifié' }
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(401, 'Session invalide ou expirée. Reconnecte-toi.')
  }
}

async function getLot(env: Env, lotId: string) {
  const row = await env.DB.prepare('SELECT data_json, holder_uid, recipient_uid, recipient_email, version FROM lots WHERE id = ?')
    .bind(lotId).first<{ data_json: string; holder_uid: string; recipient_uid: string | null; recipient_email: string | null; version: number }>()
  if (!row) throw new ApiError(404, 'Lot introuvable.')
  return { lot: JSON.parse(row.data_json) as AgriculturalLot, access: row, version: row.version }
}

async function getContract(env: Env) {
  if (!env.SEPOLIA_RPC_URL || !env.REGISTRY_ADDRESS || !env.REGISTRY_PRIVATE_KEY) {
    throw new ApiError(503, 'La blockchain publique n’est pas configurée sur le serveur.')
  }
  const provider = new JsonRpcProvider(env.SEPOLIA_RPC_URL)
  const network = await provider.getNetwork()
  if (network.chainId !== 11155111n) throw new ApiError(503, 'Le serveur blockchain doit être connecté à Sepolia.')
  return {
    provider,
    contract: new Contract(env.REGISTRY_ADDRESS, registryAbi, new Wallet(env.REGISTRY_PRIVATE_KEY, provider)),
  }
}

async function anchor(env: Env, lotId: string, recordId: string, payload: unknown) {
  const payloadJson = JSON.stringify(payload)
  const lotHash = keccak256(toUtf8Bytes(lotId))
  const salt = Array.from(randomBytes(32), (byte) => byte.toString(16).padStart(2, '0')).join('')
  const recordHash = keccak256(toUtf8Bytes(`${salt}:${payloadJson}`))
  const { contract } = await getContract(env)
  const tx = await contract.anchorProof(lotHash, recordHash)
  const receipt = await tx.wait()
  await env.DB.prepare(`
    INSERT INTO trace_anchors (lot_id, record_id, record_hash, lot_hash, salt, payload_json, transaction_hash, block_number, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(lotId, recordId, recordHash, lotHash, salt, payloadJson, tx.hash, Number(receipt.blockNumber), new Date().toISOString()).run()
}

async function saveChangedLot(env: Env, previousVersion: number, lot: AgriculturalLot, identity: Identity, holderUid: string, recipientUid: string | null, recipientEmail: string | null) {
  const lastEvent = lot.events[lot.events.length - 1]
  await anchor(env, lot.id, `event:${lastEvent.id}`, lastEvent)
  await anchor(env, lot.id, `snapshot:${keccak256(toUtf8Bytes(JSON.stringify(lot)))}`, lot)
  const result = await env.DB.prepare(`
    UPDATE lots SET data_json = ?, holder_uid = ?, recipient_uid = ?, recipient_email = ?, version = version + 1, updated_at = ?
    WHERE id = ? AND version = ?
  `).bind(JSON.stringify(lot), holderUid, recipientUid, recipientEmail, new Date().toISOString(), lot.id, previousVersion).run()
  if (!result.meta.changes) throw new ApiError(409, 'Le lot a changé pendant cette opération. Recharge la page et réessaie.')
}

function makeEvent(identity: Identity, fields: Omit<TraceEvent, 'id' | 'actor' | 'role' | 'date' | 'actorUid'>): TraceEvent {
  return {
    ...fields,
    id: crypto.randomUUID(),
    actor: identity.name,
    role: 'Acteur avec e-mail vérifié',
    date: new Date().toISOString(),
    actorUid: identity.uid,
  }
}

function validQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

async function handleRequest(request: Request, env: Env) {
  const url = new URL(request.url)
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders(request, env) })
  if (url.pathname === '/api/health' && request.method === 'GET') {
    if (!env.SEPOLIA_RPC_URL || !env.REGISTRY_ADDRESS) {
      return jsonResponse(request, env, 200, { connected: false, network: 'sepolia', error: 'Configuration blockchain manquante.' })
    }
    const { provider } = await getContract(env)
    const network = await provider.getNetwork()
    return jsonResponse(request, env, 200, {
      connected: true,
      chainId: network.chainId.toString(),
      network: 'sepolia',
      contractAddress: env.REGISTRY_ADDRESS,
    })
  }
  if (url.pathname === '/api/actors/me' && request.method === 'POST') {
    const identity = await requireIdentity(request, env)
    const now = new Date().toISOString()
    await env.DB.prepare(`
      INSERT INTO actors (uid, email, display_name, created_at, last_seen_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET email = excluded.email, display_name = excluded.display_name, last_seen_at = excluded.last_seen_at
    `).bind(identity.uid, identity.email, identity.name, now, now).run()
    return jsonResponse(request, env, 200, { registered: true })
  }
  if (url.pathname === '/api/lots' && request.method === 'GET') {
    const result = await env.DB.prepare('SELECT data_json FROM lots ORDER BY created_at DESC').all<{ data_json: string }>()
    return jsonResponse(request, env, 200, result.results.map((row) => JSON.parse(row.data_json)))
  }
  if (url.pathname === '/api/lots' && request.method === 'POST') {
    const identity = await requireIdentity(request, env)
    const input = await readJson(request) as unknown as NewLotInput
    if (
      !isText(input.product) ||
      !isText(input.category) ||
      !isText(input.producer) ||
      !isText(input.country) ||
      !isText(input.region) ||
      !isText(input.unit) ||
      !validQuantity(input.quantity) ||
      !isText(input.firstStep)
    ) {
      throw new ApiError(400, 'Les informations obligatoires du lot sont invalides.')
    }
    if (!['Production', 'Récolte', 'Collecte', 'Réception', 'Transformation', 'Autre étape'].includes(input.firstStep)) {
      throw new ApiError(400, 'Le type de première étape n’est pas autorisé.')
    }
    if (input.firstNote !== undefined && typeof input.firstNote !== 'string') {
      throw new ApiError(400, 'La note de première étape est invalide.')
    }
    if (input.originCoordinates !== undefined && (
      typeof input.originCoordinates !== 'object' ||
      input.originCoordinates === null ||
      !Number.isFinite(input.originCoordinates.latitude) ||
      input.originCoordinates.latitude < -90 ||
      input.originCoordinates.latitude > 90 ||
      !Number.isFinite(input.originCoordinates.longitude) ||
      input.originCoordinates.longitude < -180 ||
      input.originCoordinates.longitude > 180 ||
      !Number.isFinite(input.originCoordinates.accuracyMeters) ||
      input.originCoordinates.accuracyMeters < 0
    )) throw new ApiError(400, 'Les coordonnées de la ferme sont invalides.')
    if (input.containerCount !== undefined && input.containerCount !== 0 && (!Number.isInteger(input.containerCount) || input.containerCount < 1)) {
      throw new ApiError(400, 'Le nombre de contenants doit être un entier positif.')
    }
    if (input.containerWeightKg !== undefined && input.containerWeightKg !== 0 && (!Number.isFinite(input.containerWeightKg) || input.containerWeightKg < 0)) {
      throw new ApiError(400, 'Le poids par contenant doit être positif.')
    }
    if (input.containerType && !['Sacs', 'Caisses', 'Cajots', 'Paniers', 'Sceaux'].includes(input.containerType)) {
      throw new ApiError(400, 'Le type de contenant n’est pas autorisé.')
    }
    const id = `AG-${new Date().getFullYear().toString().slice(-2)}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
    const now = new Date().toISOString()
    const event = makeEvent(identity, {
      type: input.firstStep || 'Production',
      location: `${input.region}, ${input.country}`,
      note: input.firstNote || 'Première étape enregistrée.',
      quantity: `${input.quantity} ${input.unit}`,
    })
    const lot: AgriculturalLot = {
      id,
      product: input.product.trim(),
      category: input.category.trim(),
      variety: input.variety?.trim() || '',
      producer: input.producer.trim(),
      country: input.country.trim(),
      region: input.region.trim(),
      quantity: input.quantity,
      unit: input.unit.trim(),
      status: 'À collecter',
      createdAt: now,
      events: [event],
      originCoordinates: input.originCoordinates,
      nextDestination: input.nextDestination?.trim() || undefined,
      containerType: input.containerType || undefined,
      containerWeightKg: input.containerWeightKg || undefined,
      containerCount: input.containerCount || undefined,
    }
    await anchor(env, id, `event:${event.id}`, event)
    await anchor(env, id, `snapshot:${keccak256(toUtf8Bytes(JSON.stringify(lot)))}`, lot)
    await env.DB.prepare('INSERT INTO lots (id, data_json, owner_uid, holder_uid, recipient_email, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, ?)')
      .bind(id, JSON.stringify(lot), identity.uid, identity.uid, now, now).run()
    return jsonResponse(request, env, 201, lot)
  }

  const permissionsMatch = url.pathname.match(/^\/api\/lots\/([^/]+)\/permissions$/)
  if (permissionsMatch && request.method === 'GET') {
    const identity = await requireIdentity(request, env)
    const { lot, access } = await getLot(env, decodeURIComponent(permissionsMatch[1]))
    const isHolder = canManageLot(access.holder_uid, identity.uid, lot.status)
    const canReceive = canReceiveLot(access.recipient_uid, access.recipient_email, identity.uid, identity.email, lot.status)
    return jsonResponse(request, env, 200, {
      canAddEvent: isHolder && lot.status !== 'En transit',
      canDispatch: isHolder && lot.status !== 'En transit',
      canReceive,
      expectedQuantity: canReceive ? lot.quantity : null,
    })
  }

  const match = url.pathname.match(/^\/api\/lots\/([^/]+)\/(events|dispatch|receipt|proofs)$/)
  if (match) {
    const lotId = decodeURIComponent(match[1])
    const action = match[2]
    if (action === 'proofs' && request.method === 'GET') return getProofs(request, env, lotId)
    const identity = await requireIdentity(request, env)
    const { lot, access, version } = await getLot(env, lotId)
    if (action === 'events' && request.method === 'POST') {
      if (!canManageLot(access.holder_uid, identity.uid, lot.status)) throw new ApiError(403, 'Seul le détenteur actuel peut ajouter une étape.')
      const body = await readJson(request)
      if (['Transport', 'Expédition', 'Réception'].includes(String(body.type))) throw new ApiError(400, 'Utilise les actions dédiées pour expédier ou accuser réception.')
      const eventTypes = ['Production', 'Récolte', 'Collecte', 'Contrôle qualité', 'Stockage', 'Transformation', 'Distribution', 'Autre étape']
      if (typeof body.type !== 'string' || !eventTypes.includes(body.type)) throw new ApiError(400, 'Le type d’étape sélectionné n’est pas autorisé.')
      if (!isText(body.note)) throw new ApiError(400, 'La note de l’étape est obligatoire.')
      const event = makeEvent(identity, {
        type: String(body.type || 'Autre étape'),
        location: typeof body.location === 'string' ? body.location : lot.region,
        note: body.note.trim(),
        nextDestination: typeof body.nextDestination === 'string' && body.nextDestination.trim() ? body.nextDestination.trim() : undefined,
      })
      const updated = { ...lot, events: [...lot.events, event] }
      await saveChangedLot(env, version, updated, identity, identity.uid, null, null)
      return jsonResponse(request, env, 200, updated)
    }
    if (action === 'dispatch' && request.method === 'POST') {
      if (!canManageLot(access.holder_uid, identity.uid, lot.status)) throw new ApiError(403, 'Seul le détenteur actuel peut expédier ce lot.')
      const body = await readJson(request)
      const recipientEmail = typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : ''
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail) || recipientEmail === identity.email) throw new ApiError(400, 'Saisis l’adresse vérifiée du prochain acteur.')
      if (!isText(body.nextDestination)) throw new ApiError(400, 'Indique la prochaine destination.')
      const recipient = await env.DB.prepare('SELECT uid FROM actors WHERE email = ?')
        .bind(recipientEmail).first<{ uid: string }>()
      if (!recipient) throw new ApiError(400, 'Le destinataire doit d’abord créer un compte et vérifier cette adresse e-mail.')
      if (typeof body.location !== 'string' || !body.location.trim()) throw new ApiError(400, 'Indique le lieu de départ.')
      const event = makeEvent(identity, {
        type: 'Transport',
        location: body.location.trim(),
        note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : `Lot expédié vers ${String(body.nextDestination || 'la destination indiquée')}.`,
        quantity: `${lot.quantity} ${lot.unit}`,
        nextDestination: typeof body.nextDestination === 'string' ? body.nextDestination.trim() : undefined,
      })
      const updated = { ...lot, status: 'En transit' as const, trackingActive: true, trackingDestination: String(body.nextDestination || body.location), events: [...lot.events, event] }
      await saveChangedLot(env, version, updated, identity, identity.uid, recipient.uid, recipientEmail)
      return jsonResponse(request, env, 200, updated)
    }
    if (action === 'receipt' && request.method === 'POST') {
      if (!canReceiveLot(access.recipient_uid, access.recipient_email, identity.uid, identity.email, lot.status)) throw new ApiError(403, 'Seul le destinataire désigné peut accuser réception.')
      const body = await readJson(request)
      if (!validQuantity(body.receivedQuantity)) throw new ApiError(400, 'Saisis une quantité reçue supérieure à zéro.')
      const receivedQuantity = body.receivedQuantity
      const receiptStatus = classifyReceipt(lot.quantity, receivedQuantity)
      const mismatch = receiptStatus === 'Reçu avec écart'
      const note = `Quantité expédiée : ${lot.quantity} ${lot.unit}. Quantité reçue : ${receivedQuantity} ${lot.unit}.${mismatch ? ' Écart signalé.' : ''}${typeof body.note === 'string' && body.note.trim() ? ` ${body.note.trim()}` : ''}`
      const event = makeEvent(identity, {
        type: 'Réception',
        location: typeof body.location === 'string' && body.location.trim() ? body.location.trim() : lot.region,
        note,
        quantity: `${receivedQuantity} ${lot.unit}`,
      })
      const updated = { ...lot, quantity: receivedQuantity, status: receiptStatus, trackingActive: false, trackingDestination: undefined, events: [...lot.events, event] }
      await saveChangedLot(env, version, updated, identity, identity.uid, null, null)
      return jsonResponse(request, env, 200, updated)
    }
  }
  throw new ApiError(404, 'Route introuvable.')
}

async function getProofs(request: Request, env: Env, lotId: string) {
  const { lot } = await getLot(env, lotId)
  const { contract } = await getContract(env)
  const lotKey = keccak256(toUtf8Bytes(lotId))
  const rows = await env.DB.prepare('SELECT record_id, record_hash, salt, payload_json, transaction_hash, block_number FROM trace_anchors WHERE lot_id = ? ORDER BY created_at')
    .bind(lotId).all<{ record_id: string; record_hash: string; salt: string; payload_json: string; transaction_hash: string; block_number: number }>()
  const currentSnapshotId = `snapshot:${keccak256(toUtf8Bytes(JSON.stringify(lot)))}`
  const eventMap = new Map(lot.events.map((event) => [`event:${event.id}`, event]))
  const selectedRows = rows.results.filter((row) => row.record_id === currentSnapshotId || eventMap.has(row.record_id))
  const proofs: Array<{ recordId: string; transactionHash: string | null; blockNumber: number | null; verified: boolean }> = await Promise.all(selectedRows.map(async (row) => {
    const currentPayload = row.record_id === currentSnapshotId
      ? JSON.stringify(lot)
      : JSON.stringify(eventMap.get(row.record_id))
    const payloadMatches = currentPayload === row.payload_json
    const hashMatches = keccak256(toUtf8Bytes(`${row.salt}:${row.payload_json}`)) === row.record_hash
    return {
      recordId: row.record_id,
      transactionHash: row.transaction_hash,
      blockNumber: row.block_number,
      verified: payloadMatches && hashMatches && await contract.hasProof(lotKey, row.record_hash),
    }
  }))
  if (!selectedRows.some((row) => row.record_id === currentSnapshotId)) {
    proofs.push({ recordId: currentSnapshotId, transactionHash: null, blockNumber: null, verified: false })
  }
  return jsonResponse(request, env, 200, { chainId: '11155111', network: 'sepolia', contractAddress: env.REGISTRY_ADDRESS, proofs })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const origin = request.headers.get('Origin')
      if (origin && origin !== env.FRONTEND_ORIGIN) throw new ApiError(403, 'Origine web non autorisée.')
      return await handleRequest(request, env)
    } catch (error) {
      console.error('AgriTrace Worker request failed.', error)
      const status = error instanceof ApiError ? error.status : 500
      const message = error instanceof Error ? error.message : 'Erreur serveur inconnue.'
      return jsonResponse(request, env, status, { error: message })
    }
  },
}
