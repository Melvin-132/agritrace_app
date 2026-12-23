import type { AgriOrder, OrderStatus } from './types'

const STORAGE_KEY = 'agritrace.demo.orders.v1'
const orderStatuses: OrderStatus[] = ['Demande envoyée', 'Acceptée', 'Prête', 'Expédiée', 'Reçue']

function isOrderStatus(value: string): value is OrderStatus {
  return orderStatuses.some((status) => status === value)
}

function isAgriOrder(value: unknown): value is AgriOrder {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'lotId' in value &&
    typeof value.lotId === 'string' &&
    'product' in value &&
    typeof value.product === 'string' &&
    'quantity' in value &&
    typeof value.quantity === 'number' &&
    Number.isFinite(value.quantity) &&
    value.quantity > 0 &&
    'unit' in value &&
    typeof value.unit === 'string' &&
    'buyerName' in value &&
    typeof value.buyerName === 'string' &&
    'buyerEmail' in value &&
    typeof value.buyerEmail === 'string' &&
    'sellerName' in value &&
    typeof value.sellerName === 'string' &&
    'deliveryAddress' in value &&
    typeof value.deliveryAddress === 'string' &&
    'status' in value &&
    typeof value.status === 'string' &&
    isOrderStatus(value.status) &&
    'createdAt' in value &&
    typeof value.createdAt === 'string'
  )
}

export function loadOrders(): AgriOrder[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    if (Array.isArray(parsed) && parsed.every(isAgriOrder)) return parsed
    console.warn('Les demandes de commande locales sont invalides.')
  } catch (error) {
    console.error('Impossible de lire les demandes de commande locales.', error)
  }
  return []
}

export function saveOrders(orders: AgriOrder[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders))
    return true
  } catch (error) {
    console.error('Impossible de sauvegarder les demandes de commande locales.', error)
    return false
  }
}
