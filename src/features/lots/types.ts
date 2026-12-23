export type LotStatus = 'En culture' | 'À collecter' | 'En transit' | 'Reçu' | 'Reçu avec écart' | 'Livré' | 'Transformé'

export type TraceEvent = {
  id: string
  type: string
  actor: string
  role: string
  actorUid?: string
  location: string
  date: string
  note: string
  quantity?: string
  coordinates?: {
    latitude: number
    longitude: number
    accuracyMeters: number
  }
  nextDestination?: string
}

export type AgriculturalLot = {
  id: string
  product: string
  category: string
  variety: string
  producer: string
  country: string
  region: string
  quantity: number
  unit: string
  status: LotStatus
  createdAt: string
  events: TraceEvent[]
  originCoordinates?: {
    latitude: number
    longitude: number
    accuracyMeters: number
  }
  nextDestination?: string
  containerType?: 'Sacs' | 'Caisses' | 'Cajots' | 'Paniers' | 'Sceaux'
  containerWeightKg?: number
  containerCount?: number
  trackingActive?: boolean
  trackingDestination?: string
  recipientName?: string
}

export type NewLotInput = Omit<AgriculturalLot, 'id' | 'createdAt' | 'events' | 'status'> & {
  firstStep: string
  firstNote: string
}
