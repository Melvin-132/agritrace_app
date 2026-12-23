export type OrderStatus = 'Demande envoyée' | 'Acceptée' | 'Prête' | 'Expédiée' | 'Reçue'

export type AgriOrder = {
  id: string
  lotId: string
  product: string
  quantity: number
  unit: string
  buyerName: string
  buyerEmail: string
  sellerName: string
  deliveryAddress: string
  status: OrderStatus
  createdAt: string
}
