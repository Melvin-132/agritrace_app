import { createContext } from 'react'
import type { AgriculturalLot, NewLotInput, TraceEvent } from './types'
import type { LotPermissions } from './api'

export type LotsContextValue = {
  lots: AgriculturalLot[]
  persistenceError: string
  refreshLots: () => Promise<void>
  addLot: (input: NewLotInput) => Promise<AgriculturalLot>
  addEvent: (lotId: string, event: Omit<TraceEvent, 'id'>) => Promise<boolean>
  updateLot: (lotId: string, updates: Partial<AgriculturalLot>) => Promise<boolean>
  dispatchLot: (lotId: string, details: { recipientEmail: string; location: string; nextDestination: string; note: string }) => Promise<boolean>
  receiveLot: (lotId: string, details: { receivedQuantity: number; location: string; note: string }) => Promise<boolean>
  getLotPermissions: (lotId: string) => Promise<LotPermissions>
  cloudApiEnabled: boolean
}

export const LotsContext = createContext<LotsContextValue | null>(null)
