import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { readLocalProfile } from '../features/account/profile'
import { useLots } from '../features/lots/useLots'
import { loadOrders, saveOrders } from '../features/orders/localOrders'
import type { AgriOrder, OrderStatus } from '../features/orders/types'

const nextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
  'Demande envoyée': 'Acceptée',
  Acceptée: 'Prête',
  Prête: 'Expédiée',
  Expédiée: 'Reçue',
}

const actionLabels: Partial<Record<OrderStatus, string>> = {
  'Demande envoyée': 'Accepter la demande',
  Acceptée: 'Marquer comme prête',
  Prête: 'Confirmer l’expédition',
  Expédiée: 'Confirmer la réception',
}

export function OrdersPage() {
  const { lots, updateLot, addEvent } = useLots()
  const [orders, setOrders] = useState(loadOrders)
  const [error, setError] = useState('')
  const profile = readLocalProfile()

  async function advanceOrder(order: AgriOrder) {
    const status = nextStatus[order.status]
    if (!status) return
    const lot = lots.find((item) => item.id === order.lotId)
    if (!lot) {
      setError(`Le lot associé à la commande ${order.id} est introuvable.`)
      return
    }

    if (status === 'Expédiée') {
      const updated = await updateLot(lot.id, {
        trackingActive: true,
        trackingDestination: order.deliveryAddress,
        recipientName: order.buyerName,
        status: 'En transit',
      })
      if (!updated) {
        setError('Impossible d’activer le suivi de cette commande.')
        return
      }
      const saved = await addEvent(lot.id, {
        type: 'Transport',
        actor: order.sellerName,
        role: 'Expéditeur',
        location: lot.region,
        date: new Date().toISOString(),
        note: `Commande ${order.id} expédiée vers ${order.deliveryAddress}.`,
        quantity: `${order.quantity} ${order.unit}`,
        nextDestination: order.deliveryAddress,
      })
      if (!saved) {
        setError('Impossible d’ancrer l’expédition sur la blockchain.')
        return
      }
    }

    if (status === 'Reçue') {
      const saved = await addEvent(lot.id, {
        type: 'Réception',
        actor: order.buyerName,
        role: 'Destinataire',
        location: order.deliveryAddress,
        date: new Date().toISOString(),
        note: `Réception de ${order.quantity} ${order.unit} confirmée dans la démonstration (commande ${order.id}).`,
        quantity: `${order.quantity} ${order.unit}`,
      })
      if (!saved) {
        setError('Impossible d’ancrer la réception sur la blockchain.')
        return
      }
      const updated = await updateLot(lot.id, { status: 'Livré', trackingActive: false })
      if (!updated) {
        setError('Impossible d’enregistrer la livraison du lot.')
        return
      }
    }

    const nextOrders = orders.map((item) => item.id === order.id ? { ...item, status } : item)
    if (!saveOrders(nextOrders)) {
      setError('Le statut de la commande n’a pas pu être sauvegardé.')
      return
    }
    setOrders(nextOrders)
    setError('')
  }

  return (
    <div className="orders-page">
      <section className="page-heading">
        <div>
          <span className="eyebrow">ÉCHANGES ENTRE ACTEURS</span>
          <h1>Commandes <em>et livraisons.</em></h1>
          <p>Retrouve les demandes, leur préparation et leur suivi. Les changements sont locaux à cette démonstration.</p>
        </div>
        <Link to="/app/marketplace" className="button button-primary"><Icon name="search" size={16} /> Parcourir le catalogue</Link>
      </section>

      <div className="inline-message inline-message-warning" role="note">
        Mode prototype : les étapes ne sont pas authentifiées et ne constituent pas un accusé de réception juridiquement vérifié.
      </div>
      {error && <div className="inline-message inline-message-error" role="alert">{error}</div>}

      <section className="orders-list">
        {orders.map((order) => (
          <article className="panel order-card" key={order.id}>
            <div className="order-card-heading">
              <span className="order-card-icon"><Icon name="package" size={19} /></span>
              <div><span className="eyebrow">{order.id}</span><h2>{order.product} · {order.quantity.toLocaleString('fr-FR')} {order.unit}</h2></div>
              <span className="order-status">{order.status}</span>
            </div>
            <div className="order-card-details">
              <span><small>ACHETEUR</small><strong>{order.buyerName}</strong></span>
              <span><small>PRODUCTEUR</small><strong>{order.sellerName}</strong></span>
              <span><small>LIVRAISON</small><strong>{order.deliveryAddress}</strong></span>
            </div>
            <div className="order-card-actions">
              <Link to={`/trace/${encodeURIComponent(order.lotId)}`} className="text-action">Voir le parcours public <Icon name="arrow" size={14} /></Link>
              {actionLabels[order.status] && (order.status === 'Expédiée'
                ? profile?.name === order.buyerName
                : profile?.name === order.sellerName) && (
                <button type="button" className="button button-outline" onClick={() => advanceOrder(order)}>
                  {order.status === 'Expédiée' ? 'Confirmer la réception' : actionLabels[order.status]}
                </button>
              )}
            </div>
          </article>
        ))}
        {orders.length === 0 && (
          <div className="panel empty-state">
            <span className="empty-search-icon"><Icon name="clipboard" size={22} /></span>
            <strong>Aucune commande enregistrée.</strong>
            <span>Choisis un lot dans le catalogue pour envoyer une première demande.</span>
            <Link to="/app/marketplace" className="button button-primary">Ouvrir le catalogue</Link>
          </div>
        )}
      </section>
    </div>
  )
}
