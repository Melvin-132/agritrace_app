import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { readLocalProfile } from '../features/account/profile'
import { createUuid } from '../features/shared/uuid'
import { useLots } from '../features/lots/useLots'
import { loadOrders, saveOrders } from '../features/orders/localOrders'
import type { AgriOrder } from '../features/orders/types'

export function MarketplacePage() {
  const { lots } = useLots()
  const [orders, setOrders] = useState(loadOrders)
  const [selectedLotId, setSelectedLotId] = useState(lots[0]?.id || '')
  const [quantity, setQuantity] = useState(1)
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'success' | 'error'>('success')
  const selectedLot = lots.find((lot) => lot.id === selectedLotId)
  const profile = readLocalProfile()
  const canOrder = profile?.actorType === 'Client / distributeur' || profile?.actorType === 'Utilisateur individuel'
  const availableLots = lots.filter((lot) => lot.status !== 'Transformé')

  function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    if (!canOrder) {
      setMessage('Connecte-toi avec un profil « Client / distributeur » ou « Utilisateur individuel » pour envoyer une demande.')
      setMessageType('error')
      return
    }
    if (!selectedLot) {
      setMessage('Choisis un lot disponible dans le catalogue.')
      setMessageType('error')
      return
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > selectedLot.quantity) {
      setMessage(`Saisis une quantité entre 1 et ${selectedLot.quantity} ${selectedLot.unit}.`)
      setMessageType('error')
      return
    }
    if (!deliveryAddress.trim()) {
      setMessage('Indique le lieu où la commande devra être livrée.')
      setMessageType('error')
      return
    }

    const order: AgriOrder = {
      id: `CMD-${createUuid().slice(0, 8).toUpperCase()}`,
      lotId: selectedLot.id,
      product: selectedLot.product,
      quantity,
      unit: selectedLot.unit,
      buyerName: profile?.name || 'Acheteur de démonstration',
      buyerEmail: profile?.email || '',
      sellerName: selectedLot.producer,
      deliveryAddress: deliveryAddress.trim(),
      status: 'Demande envoyée',
      createdAt: new Date().toISOString(),
    }
    const nextOrders = [order, ...orders]
    if (!saveOrders(nextOrders)) {
      setMessage('La demande n’a pas pu être sauvegardée dans ce navigateur.')
      setMessageType('error')
      return
    }
    setOrders(nextOrders)
    setDeliveryAddress('')
    setMessage(`Demande ${order.id} enregistrée. Le producteur devra la confirmer.`)
    setMessageType('success')
  }

  return (
    <div className="marketplace-page">
      <section className="page-heading">
        <div>
          <span className="eyebrow">ACHAT ET APPROVISIONNEMENT</span>
          <h1>Produits <em>disponibles.</em></h1>
          <p>Découvre les lots agricoles et envoie une demande au producteur. Les quantités et informations sont déclaratives.</p>
        </div>
        <Link to="/app/orders" className="button button-outline"><Icon name="clipboard" size={16} /> Mes commandes ({orders.length})</Link>
      </section>

      <div className="marketplace-layout">
        <section className="market-catalog" aria-label="Catalogue agricole">
          {availableLots.map((lot) => (
            <button
              type="button"
              className={`market-lot-card${selectedLotId === lot.id ? ' market-lot-selected' : ''}`}
              key={lot.id}
              onClick={() => { setSelectedLotId(lot.id); setQuantity(1); setMessage('') }}
            >
              <span className="market-lot-mark"><Icon name="leaf" size={19} /></span>
              <span className="market-lot-copy">
                <strong>{lot.product}{lot.variety ? ` · ${lot.variety}` : ''}</strong>
                <small>{lot.producer} · {lot.region}</small>
                <small>{lot.quantity.toLocaleString('fr-FR')} {lot.unit} disponibles · {lot.status}</small>
              </span>
              <Icon name="chevron" size={16} />
            </button>
          ))}
          {availableLots.length === 0 && <div className="empty-state">Aucun produit n’est publié dans ce catalogue.</div>}
        </section>

        <section className="panel order-request-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">NOUVELLE DEMANDE</span><h2>Demander un produit</h2></div>
            <span className="qr-icon"><Icon name="truck" size={18} /></span>
          </div>
          {selectedLot ? (
            <form className="order-request-form" onSubmit={submitOrder}>
              <div className="selected-product-summary">
                <strong>{selectedLot.product}{selectedLot.variety ? ` · ${selectedLot.variety}` : ''}</strong>
                <span>Producteur : {selectedLot.producer}</span>
                <span>Disponible : {selectedLot.quantity.toLocaleString('fr-FR')} {selectedLot.unit}</span>
              </div>
              {message && <div className={`inline-message inline-message-${messageType}`} role={messageType === 'error' ? 'alert' : 'status'}>{message}</div>}
              <label className="form-field">
                <span>Quantité souhaitée ({selectedLot.unit})</span>
                <input type="number" min="1" max={selectedLot.quantity} step="any" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
              </label>
              <label className="form-field">
                <span>Lieu de livraison</span>
                <input value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} placeholder="Ville, marché ou point de livraison" />
              </label>
              {!canOrder && <div className="inline-message inline-message-warning" role="note">Profil actuel : {profile?.actorType || 'non renseigné'}. Utilise un profil client pour passer commande.</div>}
              <button className="button button-primary button-full" type="submit" disabled={!canOrder}>Envoyer la demande <Icon name="arrow" size={16} /></button>
              <p className="order-privacy-note">Cette demande reste dans le stockage local de cette démonstration. Elle n’est pas transmise au producteur.</p>
            </form>
          ) : <p>Sélectionne un produit pour commencer.</p>}
        </section>
      </div>
    </div>
  )
}
