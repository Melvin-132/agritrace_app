import type { LotStatus } from '../src/features/lots/types'

export type ReceiptStatus = Extract<LotStatus, 'Reçu' | 'Reçu avec écart'>

export function classifyReceipt(expectedQuantity: number, receivedQuantity: number): ReceiptStatus {
  return Math.abs(receivedQuantity - expectedQuantity) > Math.max(1, expectedQuantity) * 1e-9
    ? 'Reçu avec écart'
    : 'Reçu'
}

export function canManageLot(holderUid: string, actorUid: string, status: LotStatus) {
  return holderUid === actorUid && status !== 'En transit'
}

export function canReceiveLot(
  assignedUid: string | null,
  assignedEmail: string | null,
  actorUid: string,
  actorEmail: string,
  status: LotStatus,
) {
  return status === 'En transit' && assignedUid === actorUid && assignedEmail === actorEmail
}
