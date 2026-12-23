import type { AgriculturalLot } from './types'
import { firebaseAuth } from '../account/firebase'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
export const cloudApiEnabled = Boolean(apiBaseUrl)

export type LotPermissions = {
  canAddEvent: boolean
  canDispatch: boolean
  canReceive: boolean
  expectedQuantity: number | null
}

export type ProofStatus = {
  chainId: string
  network: string
  contractAddress: string
  proofs: {
    recordId: string
    transactionHash: string | null
    blockNumber: number | null
    verified: boolean
  }[]
}

export type BlockchainStatus = {
  connected: boolean
  chainId?: string
  network?: string
  contractAddress?: string
  error?: string
}

async function request<T>(path: string, init?: RequestInit, authenticated = false): Promise<T> {
  let response: Response
  try {
    const token = authenticated || (init?.method && init.method !== 'GET')
      ? await firebaseAuth?.currentUser?.getIdToken()
      : undefined
    response = await fetch(path, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init?.headers,
      },
    })
  } catch (error) {
    throw new Error('Le serveur AgriTrace est injoignable. Vérifie sa configuration et son état.', { cause: error })
  }

  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      typeof result === 'object' &&
      result !== null &&
      'error' in result &&
      typeof result.error === 'string'
        ? result.error
        : `Erreur serveur (${response.status}).`
    throw new Error(message)
  }

  return result as T
}

export function fetchSharedLots() {
  return request<AgriculturalLot[]>(`${apiBaseUrl}/api/lots`)
}

export function saveSharedLots(lots: AgriculturalLot[]) {
  return request<{ saved: true; anchors: number }>(`${apiBaseUrl}/api/lots`, {
    method: 'PUT',
    body: JSON.stringify(lots),
  })
}

export function createSharedLot(input: unknown) {
  return request<AgriculturalLot>(`${apiBaseUrl}/api/lots`, { method: 'POST', body: JSON.stringify(input) })
}

export function registerVerifiedActor() {
  return request<{ registered: true }>(`${apiBaseUrl}/api/actors/me`, { method: 'POST', body: '{}' })
}

export function addSharedEvent(lotId: string, event: unknown) {
  return request<AgriculturalLot>(`${apiBaseUrl}/api/lots/${encodeURIComponent(lotId)}/events`, {
    method: 'POST',
    body: JSON.stringify(event),
  })
}

export function dispatchSharedLot(lotId: string, dispatch: {
  recipientEmail: string
  location: string
  nextDestination: string
  note: string
}) {
  return request<AgriculturalLot>(`${apiBaseUrl}/api/lots/${encodeURIComponent(lotId)}/dispatch`, {
    method: 'POST',
    body: JSON.stringify(dispatch),
  })
}

export function receiveSharedLot(lotId: string, receipt: {
  receivedQuantity: number
  location: string
  note: string
}) {
  return request<AgriculturalLot>(`${apiBaseUrl}/api/lots/${encodeURIComponent(lotId)}/receipt`, {
    method: 'POST',
    body: JSON.stringify(receipt),
  })
}

export function fetchLotPermissions(lotId: string) {
  return request<LotPermissions>(`${apiBaseUrl}/api/lots/${encodeURIComponent(lotId)}/permissions`, undefined, true)
}

export function fetchProofStatus(lotId: string) {
  return request<ProofStatus>(`${apiBaseUrl}/api/lots/${encodeURIComponent(lotId)}/proofs`)
}

export function fetchBlockchainStatus() {
  return request<BlockchainStatus>(`${apiBaseUrl}/api/health`)
}