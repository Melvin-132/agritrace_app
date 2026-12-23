import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Contract, JsonRpcProvider, Wallet, keccak256, randomBytes, toUtf8Bytes } from 'ethers'

const root = process.cwd()
if (existsSync(resolve(root, '.env'))) process.loadEnvFile(resolve(root, '.env'))
const dataDirectory = resolve(root, 'server/data')
const databasePath = resolve(dataDirectory, 'agritrace.sqlite')
const deploymentPath = resolve(dataDirectory, 'deployment.json')
const artifactPath = resolve(root, 'artifacts/contracts/AgriTraceRegistry.sol/AgriTraceRegistry.json')
const port = Number(process.env.AGRITRACE_API_PORT || 3001)
const configuredDeployment = existsSync(deploymentPath)
  ? JSON.parse(readFileSync(deploymentPath, 'utf8'))
  : null
const rpcUrl =
  process.env.AGRITRACE_RPC_URL ||
  (configuredDeployment?.chainId === '11155111'
    ? process.env.AGRITRACE_SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
    : 'http://127.0.0.1:8545')
const maxBodyBytes = 2 * 1024 * 1024

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

await mkdir(dataDirectory, { recursive: true })
const database = new DatabaseSync(databasePath)
database.exec(`
  CREATE TABLE IF NOT EXISTS app_data (
    resource TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS trace_anchors (
    lot_id TEXT NOT NULL,
    record_id TEXT NOT NULL,
    record_hash TEXT NOT NULL UNIQUE,
    lot_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL,
    transaction_hash TEXT,
    block_number INTEGER,
    error_message TEXT,
    created_at TEXT NOT NULL,
    PRIMARY KEY (lot_id, record_id)
  );
`)

const provider = new JsonRpcProvider(rpcUrl)

function sendJson(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(value))
}

async function readJson(request) {
  let size = 0
  const chunks = []
  for await (const chunk of request) {
    size += chunk.length
    if (size > maxBodyBytes) throw new HttpError(413, 'La requête est trop volumineuse.')
    chunks.push(chunk)
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'Le contenu envoyé n’est pas un JSON valide.')
  }
}

async function getRegistry() {
  let deployment
  let artifact
  try {
    ;[deployment, artifact] = await Promise.all([
      readFile(deploymentPath, 'utf8').then(JSON.parse),
      readFile(artifactPath, 'utf8').then(JSON.parse),
    ])
  } catch {
    throw new HttpError(503, 'Le contrat AgriTrace n’est pas déployé. Redémarre le mode local.')
  }

  const network = await provider.getNetwork().catch(() => {
    throw new HttpError(503, 'La blockchain Hardhat ne répond pas. Redémarre le mode local.')
  })
  if (network.chainId.toString() !== deployment.chainId) {
    throw new HttpError(503, 'Le contrat déployé ne correspond pas au réseau Hardhat actif.')
  }

  let signer
  if (network.chainId === 31337n) {
    signer = await provider.getSigner().catch(() => {
      throw new HttpError(503, 'Aucun compte de développement Hardhat n’est disponible.')
    })
  } else if (network.chainId === 11155111n) {
    if (!process.env.AGRITRACE_DEPLOYER_PRIVATE_KEY) {
      throw new HttpError(503, 'AGRITRACE_DEPLOYER_PRIVATE_KEY manque dans le fichier .env du serveur.')
    }
    signer = new Wallet(process.env.AGRITRACE_DEPLOYER_PRIVATE_KEY, provider)
  } else {
    throw new HttpError(503, `Réseau blockchain non configuré : ${network.chainId}.`)
  }
  return {
    contract: new Contract(deployment.address, artifact.abi, signer),
    chainId: network.chainId.toString(),
    network: deployment.network || (network.chainId === 31337n ? 'hardhat-local' : 'sepolia'),
    contractAddress: deployment.address,
  }
}

function validLotList(value) {
  return Array.isArray(value) && value.every((lot) =>
    typeof lot === 'object' &&
    lot !== null &&
    typeof lot.id === 'string' &&
    lot.id.length > 0 &&
    typeof lot.product === 'string' &&
    Array.isArray(lot.events) &&
    lot.events.every((event) =>
      typeof event === 'object' &&
      event !== null &&
      typeof event.id === 'string' &&
      typeof event.type === 'string' &&
      typeof event.date === 'string',
    ),
  )
}

function getStoredLots() {
  const row = database.prepare('SELECT value_json FROM app_data WHERE resource = ?').get('lots')
  if (!row) return []
  const value = JSON.parse(row.value_json)
  if (!validLotList(value)) throw new HttpError(500, 'Les lots sauvegardés dans SQLite sont invalides.')
  return value
}

async function anchorRecord(contract, lotId, recordId, payload) {
  const payloadJson = JSON.stringify(payload)
  const lotHash = keccak256(toUtf8Bytes(lotId))
  const current = database.prepare(
    'SELECT record_hash, payload_json, status, transaction_hash, block_number FROM trace_anchors WHERE lot_id = ? AND record_id = ?',
  ).get(lotId, recordId)

  if (current && current.payload_json !== payloadJson) {
    throw new HttpError(409, `La preuve « ${recordId} » existe déjà et ne peut pas être modifiée.`)
  }
  if (current?.status === 'anchored' && await contract.hasProof(lotHash, current.record_hash)) {
    return { recordId, transactionHash: current.transaction_hash, blockNumber: current.block_number }
  }

  const salt = current?.salt || `0x${Buffer.from(randomBytes(32)).toString('hex')}`
  const recordHash = current?.record_hash || keccak256(toUtf8Bytes(`${salt}:${payloadJson}`))
  database.prepare(`
    INSERT INTO trace_anchors (
      lot_id, record_id, record_hash, lot_hash, salt, payload_json, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
    ON CONFLICT(lot_id, record_id) DO UPDATE SET status = 'pending', error_message = NULL
  `).run(lotId, recordId, recordHash, lotHash, salt, payloadJson, new Date().toISOString())

  try {
    if (await contract.hasProof(lotHash, recordHash)) {
      database.prepare(
        "UPDATE trace_anchors SET status = 'anchored' WHERE lot_id = ? AND record_id = ?",
      ).run(lotId, recordId)
      return { recordId, transactionHash: current?.transaction_hash ?? null, blockNumber: current?.block_number ?? null }
    }

    const transaction = await contract.anchorProof(lotHash, recordHash)
    const receipt = await transaction.wait()
    database.prepare(`
      UPDATE trace_anchors
      SET status = 'anchored', transaction_hash = ?, block_number = ?, error_message = NULL
      WHERE lot_id = ? AND record_id = ?
    `).run(transaction.hash, Number(receipt.blockNumber), lotId, recordId)
    return { recordId, transactionHash: transaction.hash, blockNumber: Number(receipt.blockNumber) }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erreur blockchain inconnue.'
    database.prepare(`
      UPDATE trace_anchors SET status = 'failed', error_message = ?
      WHERE lot_id = ? AND record_id = ?
    `).run(message.slice(0, 500), lotId, recordId)
    throw new HttpError(503, `La preuve du lot ${lotId} n’a pas pu être ancrée sur la blockchain.`)
  }
}

async function saveLots(value) {
  if (!validLotList(value)) throw new HttpError(400, 'La liste des lots envoyée est invalide.')
  const { contract } = await getRegistry()
  const anchors = []

  for (const lot of value) {
    for (const event of lot.events) {
      anchors.push(await anchorRecord(contract, lot.id, `event:${event.id}`, event))
    }
    const snapshotHash = keccak256(toUtf8Bytes(JSON.stringify(lot)))
    anchors.push(await anchorRecord(contract, lot.id, `snapshot:${snapshotHash}`, lot))
  }

  database.prepare(`
    INSERT INTO app_data (resource, value_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(resource) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
  `).run('lots', JSON.stringify(value), new Date().toISOString())
  return anchors.length
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost')
  try {
    if (request.method === 'GET' && url.pathname === '/api/health') {
      const { chainId, network, contractAddress } = await getRegistry()
      sendJson(response, 200, { connected: true, chainId, network, contractAddress })
      return
    }

    if (request.method === 'GET' && url.pathname === '/api/lots') {
      sendJson(response, 200, getStoredLots())
      return
    }

    if (request.method === 'PUT' && url.pathname === '/api/lots') {
      const anchors = await saveLots(await readJson(request))
      sendJson(response, 200, { saved: true, anchors })
      return
    }

    const proofMatch = url.pathname.match(/^\/api\/lots\/([^/]+)\/proofs$/)
    if (request.method === 'GET' && proofMatch) {
      const lotId = decodeURIComponent(proofMatch[1])
      const { contract, chainId, network, contractAddress } = await getRegistry()
      const lot = getStoredLots().find((item) => item.id === lotId)
      if (!lot) throw new HttpError(404, 'Lot introuvable.')
      const lotHash = keccak256(toUtf8Bytes(lotId))
      const allRows = database.prepare(`
        SELECT record_id, record_hash, salt, payload_json, status, transaction_hash, block_number
        FROM trace_anchors WHERE lot_id = ? ORDER BY created_at, record_id
      `).all(lotId)
      const currentSnapshotId = `snapshot:${keccak256(toUtf8Bytes(JSON.stringify(lot)))}`
      const rows = allRows.filter((row) =>
        row.record_id === currentSnapshotId ||
        (typeof row.record_id === 'string' && row.record_id.startsWith('event:')),
      )
      const proofs = await Promise.all(rows.map(async (row) => {
        const currentEvent = lot.events.find((event) => row.record_id === `event:${event.id}`)
        const currentPayload =
          row.record_id === currentSnapshotId
            ? JSON.stringify(lot)
            : currentEvent ? JSON.stringify(currentEvent) : null
        const payloadMatches = currentPayload === row.payload_json
        const hashMatches =
          payloadMatches &&
          keccak256(toUtf8Bytes(`${row.salt}:${row.payload_json}`)) === row.record_hash
        return {
          recordId: row.record_id,
          transactionHash: row.transaction_hash,
          blockNumber: row.block_number,
          verified:
            row.status === 'anchored' &&
            hashMatches &&
            await contract.hasProof(lotHash, row.record_hash),
        }
      }))
      sendJson(response, 200, { chainId, network, contractAddress, proofs })
      return
    }

    sendJson(response, 404, { error: 'Route API introuvable.' })
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    if (status === 500) console.error('Erreur API AgriTrace.', error)
    sendJson(response, status, {
      error: error instanceof Error ? error.message : 'Erreur interne du serveur.',
    })
  }
})

async function start() {
  const existingLots = getStoredLots()
  if (existingLots.length > 0) {
    const anchors = await saveLots(existingLots)
    console.log(`${anchors} preuve(s) des lots existants vérifiée(s) ou ancrée(s) sur ${configuredDeployment?.network || 'le réseau actif'}.`)
  }

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  console.log(`API AgriTrace disponible sur http://127.0.0.1:${port}.`)
}

start().catch((error) => {
  console.error('Impossible de démarrer l’API AgriTrace avec la blockchain locale.', error)
  database.close()
  provider.destroy()
  process.exitCode = 1
})

function close() {
  server.close(() => {
    database.close()
    provider.destroy()
  })
}

process.on('SIGINT', close)
process.on('SIGTERM', close)