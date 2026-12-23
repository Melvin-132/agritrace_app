import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Icon } from '../components/Icon'
import { readLocalProfile } from '../features/account/profile'
import { getGeolocationErrorMessage, isLocationAvailableInCurrentContext } from '../features/location/geolocation'
import { useLots } from '../features/lots/useLots'
import type { TraceEvent } from '../features/lots/types'

const eventTypes = ['Collecte', 'Contrôle qualité', 'Stockage', 'Transport', 'Transformation', 'Distribution', 'Autre étape']

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function LotDetailPage() {
  const { lotId } = useParams()
  const { lots, addEvent, updateLot, dispatchLot, receiveLot, getLotPermissions, cloudApiEnabled } = useLots()
  const profile = readLocalProfile()
  const lot = lots.find((item) => item.id === lotId)
  const statusClass = lot?.status.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll(' ', '-')
  const [eventType, setEventType] = useState(eventTypes[0])
  const [note, setNote] = useState('')
  const [location, setLocation] = useState('')
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'success' | 'error'>('success')
  const [copied, setCopied] = useState(false)
  const [nextDestination, setNextDestination] = useState('')
  const [gpsConsent, setGpsConsent] = useState(false)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsError, setGpsError] = useState('')
  const [trackingRecipient, setTrackingRecipient] = useState('')
  const [eventCoordinates, setEventCoordinates] = useState<NonNullable<TraceEvent['coordinates']> | undefined>()
  const [recipientEmail, setRecipientEmail] = useState('')
  const [dispatchLocation, setDispatchLocation] = useState('')
  const [dispatchDestination, setDispatchDestination] = useState('')
  const [dispatchNote, setDispatchNote] = useState('')
  const [receivedQuantity, setReceivedQuantity] = useState('')
  const [receiptLocation, setReceiptLocation] = useState('')
  const [receiptNote, setReceiptNote] = useState('')
  const [permissions, setPermissions] = useState<Awaited<ReturnType<typeof getLotPermissions>> | null>(null)

  const publicUrl = useMemo(
    () => lot
      ? cloudApiEnabled
        ? `${window.location.origin}${import.meta.env.BASE_URL}#/trace/${encodeURIComponent(lot.id)}`
        : `${window.location.origin}/trace/${encodeURIComponent(lot.id)}`
      : '',
    [lot, cloudApiEnabled],
  )

  useEffect(() => {
    if (!lotId || !cloudApiEnabled) return
    let active = true
    getLotPermissions(lotId).then((result) => {
      if (active) setPermissions(result)
    }).catch((error: unknown) => {
      if (active) {
        console.error('Impossible de vérifier les droits sur ce lot.', error)
        setMessage(error instanceof Error ? error.message : 'Impossible de vérifier les droits sur ce lot.')
        setMessageType('error')
      }
    })
    return () => {
      active = false
    }
  }, [lotId, cloudApiEnabled, getLotPermissions, lot?.status, lot?.quantity, lot?.events.length])

  if (!lot) {
    return (
      <section className="panel not-found-panel">
        <span className="empty-search-icon"><Icon name="layers" size={22} /></span>
        <h1>Lot introuvable</h1>
        <p>Ce lot n’existe pas dans les données de démonstration de ce navigateur.</p>
        <Link className="button button-primary" to="/app/lots">Retour aux lots</Link>
      </section>
    )
  }

  const selectedLot = lot
  const events = [...lot.events].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setMessage('')
    } catch (error) {
      console.error('Impossible de copier le lien public.', error)
      setMessage('Le navigateur n’a pas autorisé la copie. Ouvre la page publique puis copie son adresse depuis la barre du navigateur.')
      setMessageType('error')
    }
  }

  function captureEventGps() {
    if (!isLocationAvailableInCurrentContext()) {
      setGpsError(
        window.isSecureContext
          ? 'La géolocalisation n’est pas disponible sur cet appareil.'
          : 'Le navigateur bloque la géolocalisation sur cette adresse HTTP. Sur le réseau local, tu peux continuer sans GPS ; pour utiliser cette fonction depuis un autre appareil, il faudra une adresse HTTPS.',
      )
      return
    }
    setGpsLoading(true)
    setGpsError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setEventCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
        })
        setGpsLoading(false)
      },
      (error) => {
        setGpsError(getGeolocationErrorMessage(error))
        setGpsLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  async function startTracking() {
      if (!trackingRecipient.trim()) {
        setMessage('Indique le nom ou la destination du client avant de lancer le suivi.')
        setMessageType('error')
        return
      }
      const saved = await updateLot(selectedLot.id, {
        trackingActive: true,
        trackingDestination: trackingRecipient.trim(),
        recipientName: trackingRecipient.trim(),
        status: 'En transit',
      })
      if (!saved) {
        setMessage('Le lot n’a pas pu être mis à jour.')
        setMessageType('error')
        return
      }
      const eventSaved = await addEvent(selectedLot.id, {
        type: 'Expédition',
        actor: selectedLot.producer,
        role: 'Expéditeur',
        location: selectedLot.region,
        date: new Date().toISOString(),
        note: `Suivi lancé pour ${trackingRecipient.trim()}.`,
        quantity: `${selectedLot.quantity} ${selectedLot.unit}`,
        nextDestination: trackingRecipient.trim(),
      })
      if (!eventSaved) {
        setMessage('Le parcours n’a pas pu être enregistré ni ancré sur la blockchain.')
        setMessageType('error')
        return
      }
      setTrackingRecipient('')
      setMessage('Suivi lancé : le client peut maintenant suivre l’évolution du lot.')
      setMessageType('success')
  }

  async function submitDispatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    if (!recipientEmail.trim() || !dispatchLocation.trim() || !dispatchDestination.trim()) {
      setMessage('Indique l’e-mail vérifié du destinataire, le lieu de départ et la prochaine destination.')
      setMessageType('error')
      return
    }
    const saved = await dispatchLot(selectedLot.id, {
      recipientEmail: recipientEmail.trim(),
      location: dispatchLocation.trim(),
      nextDestination: dispatchDestination.trim(),
      note: dispatchNote.trim(),
    })
    if (!saved) {
      setMessage('L’expédition n’a pas été enregistrée. Vérifie les droits et la configuration blockchain.')
      setMessageType('error')
      return
    }
    setRecipientEmail('')
    setDispatchLocation('')
    setDispatchDestination('')
    setDispatchNote('')
    setMessage('Lot expédié : seul le compte correspondant à l’e-mail désigné peut confirmer la réception.')
    setMessageType('success')
  }

  async function submitReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    const quantity = Number(receivedQuantity)
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setMessage('Saisis une quantité réellement reçue supérieure à zéro.')
      setMessageType('error')
      return
    }
    const saved = await receiveLot(selectedLot.id, {
      receivedQuantity: quantity,
      location: receiptLocation.trim(),
      note: receiptNote.trim(),
    })
    if (!saved) {
      setMessage('La réception n’a pas été enregistrée. Seul le destinataire désigné peut la confirmer.')
      setMessageType('error')
      return
    }
    setReceivedQuantity('')
    setReceiptLocation('')
    setReceiptNote('')
    setMessage(quantity === selectedLot.quantity
      ? 'Réception enregistrée. Tu peux maintenant préparer le prochain départ.'
      : `Réception enregistrée avec un écart. La quantité disponible est maintenant ${quantity} ${selectedLot.unit}.`)
    setMessageType('success')
  }

  async function submitEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    if (!note.trim()) {
      setMessage('Ajoute une note pour expliquer cette étape.')
      setMessageType('error')
      return
    }

    const saved = await addEvent(selectedLot.id, {
      type: eventType,
      actor: profile?.name || 'Utilisateur de démonstration',
      role: profile?.actorType || 'Utilisateur',
      location: location.trim() || selectedLot.region,
      date: new Date().toISOString(),
      note: note.trim(),
      coordinates: gpsConsent ? eventCoordinates : undefined,
      nextDestination: nextDestination.trim() || undefined,
    })

    if (!saved) {
      setMessage('Le lot n’a pas été retrouvé. Recharge la page et réessaie.')
      setMessageType('error')
      return
    }

    setNote('')
    setLocation('')
    setNextDestination('')
    setGpsConsent(false)
    setEventCoordinates(undefined)
    setMessage(cloudApiEnabled
      ? 'Étape enregistrée et ancrée sur Sepolia.'
      : 'Étape enregistrée et preuve ancrée sur la blockchain locale.')
    setMessageType('success')
  }

  return (
    <div className="lot-detail-page">
      <div className="back-link-row"><Link className="back-link" to="/app/lots">← Tous les lots</Link><span className="demo-pill"><span /> Parcours agricole</span></div>
      <section className="lot-detail-heading">
        <div className="detail-product-mark">{lot.product.slice(0, 1).toLocaleUpperCase('fr')}</div>
        <div className="detail-heading-copy">
          <div className="detail-heading-meta"><span className="eyebrow">{lot.id}</span><span className={`status-badge status-${statusClass}`}>{lot.status}</span></div>
          <h1>{lot.product}<em>{lot.variety ? ` · ${lot.variety}` : ''}</em></h1>
          <p><Icon name="map" size={16} /> {lot.region}, {lot.country}<span>·</span> Déclaré par {lot.producer}</p>
        </div>
        <Link to={`/trace/${encodeURIComponent(lot.id)}`} className="button button-outline"><Icon name="scan" size={17} /> Voir la page QR</Link>
      </section>

      <section className="detail-summary-grid">
        <article className="panel detail-summary-card"><span className="eyebrow">QUANTITÉ DÉCLARÉE</span><strong>{lot.quantity.toLocaleString('fr-FR')} <small>{lot.unit}</small></strong><span>Valeur saisie par un acteur</span></article>
        <article className="panel detail-summary-card"><span className="eyebrow">ÉTAPES AU DOSSIER</span><strong>{lot.events.length.toString().padStart(2, '0')}</strong><span>{cloudApiEnabled ? 'Événements enregistrés dans la base partagée' : 'Événements enregistrés dans SQLite'}</span></article>
        <article className="panel detail-summary-card"><span className="eyebrow">PREUVE BLOCKCHAIN</span><strong>Vérifiable</strong><span>Consulte la fiche QR pour vérifier les preuves sur le réseau actif.</span></article>
      </section>

      <section className="panel origin-detail-panel">
        <div className="panel-heading"><div><span className="eyebrow">ORIGINE ET CONDITIONNEMENT</span><h2>Informations de départ</h2></div></div>
        <div className="origin-detail-grid">
          <div><small>FERME OU ORGANISATION</small><strong>{lot.producer}</strong><span>{lot.region}, {lot.country}</span></div>
          <div><small>POSITION D’ORIGINE</small><strong>{lot.originCoordinates ? `${lot.originCoordinates.latitude.toFixed(5)}, ${lot.originCoordinates.longitude.toFixed(5)}` : 'Non enregistrée'}</strong><span>{lot.originCoordinates ? `Précision ≈ ${Math.round(lot.originCoordinates.accuracyMeters)} m` : 'Les coordonnées restent facultatives'}</span></div>
          <div><small>PROCHAIN POINT PRÉVU</small><strong>{lot.nextDestination || 'À préciser'}</strong><span>Visible sur le suivi du lot</span></div>
          <div><small>CONDITIONNEMENT</small><strong>{lot.containerCount && lot.containerWeightKg ? `${lot.containerCount} ${lot.containerType?.toLowerCase() || 'contenants'} × ${lot.containerWeightKg} kg` : 'Non renseigné'}</strong><span>{lot.containerCount && lot.containerWeightKg ? `Estimation : ${(lot.containerCount * lot.containerWeightKg).toLocaleString('fr-FR')} kg` : 'Poids net par contenant facultatif'}</span></div>
        </div>
      </section>

      <div className="detail-content-grid">
        <section className="panel journey-panel">
          <div className="panel-heading"><div><span className="eyebrow">HISTORIQUE DU LOT</span><h2>Parcours de traçabilité</h2></div><span className="declarative-tag">Étapes déclaratives</span></div>
          <div className="event-timeline">
            {[...events].reverse().map((item, index) => (
              <article className="event-row" key={item.id}>
                <span className={`event-node${index === events.length - 1 ? ' event-node-latest' : ''}`}><Icon name={item.type === 'Transport' ? 'truck' : item.type === 'Récolte' || item.type === 'Production' ? 'leaf' : item.type === 'Stockage' ? 'layers' : 'check'} size={16} /></span>
                <div className="event-card">
                  <div className="event-card-title"><div><h3>{item.type}</h3><span>{item.actor} <i>·</i> {item.role}</span></div><time>{formatDate(item.date)}</time></div>
                  <p>{item.note}</p>
                  <div className="event-card-foot"><span><Icon name="map" size={14} />{item.location}</span>{item.quantity && <strong>{item.quantity}</strong>}</div>
                </div>
              </article>
            ))}
          </div>
          <form className="add-event-form" onSubmit={submitEvent}>
            <div className="form-section-heading"><span className="form-step-icon"><Icon name="plus" size={18} /></span><div><h2>Ajouter une étape</h2>            <p>{cloudApiEnabled ? 'Seul le détenteur actuel peut enregistrer une déclaration.' : 'Cette action sera ajoutée comme déclaration dans la démo locale.'}</p></div></div>
            {message && <div className={`inline-message inline-message-${messageType}`} role={messageType === 'error' ? 'alert' : 'status'}>{message}</div>}
            <div className="form-grid">
              <label className="form-field"><span>Type d’étape</span><select value={eventType} onChange={(event) => setEventType(event.target.value)}>{eventTypes.filter((type) => type !== 'Transport').map((type) => <option key={type}>{type}</option>)}</select></label>
              <label className="form-field"><span>Lieu de l’étape</span><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder={lot.region} /></label>
              <label className="form-field"><span>Prochain point prévu <small>OPTIONNEL</small></span><input value={nextDestination} onChange={(event) => setNextDestination(event.target.value)} placeholder="Ex. centre de stockage à Yaoundé" /></label>
              <label className="form-field form-field-wide"><span>Note <b>*</b></span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Décris brièvement ce qui s’est passé…" rows={3} /></label>
            </div>
            <div className="gps-consent-card event-gps-consent">
              <label className="consent-row">
                <input type="checkbox" checked={gpsConsent} onChange={(event) => setGpsConsent(event.target.checked)} />
                <span>J’accepte d’enregistrer la position actuelle de ce produit lors de cette étape.</span>
              </label>
              <button type="button" className="button button-outline" onClick={captureEventGps} disabled={!gpsConsent || gpsLoading}>
                <Icon name="map" size={16} /> {gpsLoading ? 'Recherche…' : 'Obtenir ma position'}
              </button>
              {gpsError && <small className="field-error" role="alert">{gpsError}</small>}
              {eventCoordinates && <small className="gps-confirmation">Position enregistrée : {eventCoordinates.latitude.toFixed(5)}, {eventCoordinates.longitude.toFixed(5)}</small>}
            </div>
            {(!cloudApiEnabled || permissions?.canAddEvent) && <button type="submit" className="button button-primary"><Icon name="plus" size={16} /> Ajouter à l’historique</button>}
            {cloudApiEnabled && !permissions?.canAddEvent && <p className="login-demo-note">Seul le détenteur actuel du lot peut ajouter une étape.</p>}
          </form>
        </section>

        <aside className="detail-side-column">
          <section className="panel tracking-launch-panel">
            <div className="panel-heading"><div><span className="eyebrow">Suivi de livraison</span><h2>{lot.trackingActive ? 'Suivi lancé' : 'Lancer le suivi client'}</h2></div><span className={`tracking-status-dot${lot.trackingActive ? ' tracking-active' : ''}`} /></div>
            {cloudApiEnabled ? (
              permissions?.canReceive ? (
                <form className="tracking-launch-form" onSubmit={submitReceipt}>
                  <div className="inline-message inline-message-warning" role="note">Quantité expédiée : {permissions.expectedQuantity} {lot.unit}. En cas d’écart, la quantité réellement reçue remplacera celle du lot et l’écart sera signalé.</div>
                  <label className="form-field"><span>Quantité réellement reçue</span><input type="number" min="0.001" step="any" value={receivedQuantity} onChange={(event) => setReceivedQuantity(event.target.value)} placeholder={String(permissions.expectedQuantity || '')} required /></label>
                  <label className="form-field"><span>Lieu de réception</span><input value={receiptLocation} onChange={(event) => setReceiptLocation(event.target.value)} placeholder="Ex. Centre de stockage de Bana" required /></label>
                  <label className="form-field"><span>État du lot / réserves</span><input value={receiptNote} onChange={(event) => setReceiptNote(event.target.value)} placeholder="Décrire l’état constaté ou les écarts" /></label>
                  <button type="submit" className="button button-primary button-full">Confirmer la réception</button>
                </form>
              ) : permissions?.canDispatch ? (
                <form className="tracking-launch-form" onSubmit={submitDispatch}>
                  <p>Le départ sera attribué à l’adresse e-mail vérifiée du prochain acteur. La quantité envoyée est celle disponible sur ce lot.</p>
                  <label className="form-field"><span>E-mail vérifié du destinataire</span><input type="email" value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} placeholder="destinataire@organisation.com" required /></label>
                  <label className="form-field"><span>Lieu de départ</span><input value={dispatchLocation} onChange={(event) => setDispatchLocation(event.target.value)} placeholder={lot.region} required /></label>
                  <label className="form-field"><span>Prochaine destination</span><input value={dispatchDestination} onChange={(event) => setDispatchDestination(event.target.value)} placeholder="Ex. Centre de stockage de Bana" required /></label>
                  <label className="form-field"><span>Note d’expédition</span><input value={dispatchNote} onChange={(event) => setDispatchNote(event.target.value)} placeholder="Transporteur, véhicule ou précisions" /></label>
                  <button type="submit" className="button button-primary button-full">Expédier à l’acteur désigné</button>
                </form>
              ) : <p className="login-demo-note">Connecte-toi avec l’adresse e-mail à laquelle ce lot a été attribué pour confirmer sa réception ou le faire avancer.</p>
            ) : lot.trackingActive ? (
              <div className="tracking-active-copy">
                <strong>Destinataire : {lot.recipientName}</strong>
                <p>La fiche QR lit les étapes enregistrées par l’API partagée. Les appareils connectés au même réseau local peuvent consulter les mises à jour tant que les services restent démarrés.</p>
                <Link to={`/trace/${encodeURIComponent(lot.id)}`} className="button button-outline button-full">Voir le suivi public</Link>
              </div>
            ) : (
              <div className="tracking-launch-form">
                <label className="form-field"><span>Client ou destination</span><input value={trackingRecipient} onChange={(event) => setTrackingRecipient(event.target.value)} placeholder="Ex. Marché central de Douala" /></label>
                <button type="button" className="button button-primary button-full" onClick={startTracking}><Icon name="truck" size={16} /> Lancer le suivi</button>
              </div>
            )}
          </section>
          <section className="panel qr-panel">
            <div className="panel-heading"><div><span className="eyebrow">PARTAGE PUBLIC</span><h2>QR du lot</h2></div><span className="qr-icon"><Icon name="scan" size={18} /></span></div>
            <div className="qr-code-wrap"><QRCodeSVG value={publicUrl} size={142} bgColor="#ffffff" fgColor="#23372b" level="M" includeMargin /></div>
            <p>La fiche QR montre les étapes enregistrées. Sur le réseau local, ouvre cette application avec l’adresse Wi-Fi du PC pour générer un lien que les autres appareils du même réseau pourront consulter.</p>
            <Link to={`/trace/${encodeURIComponent(lot.id)}`} className="button button-primary button-full">Ouvrir la page publique <Icon name="arrow" size={16} /></Link>
            <button type="button" className="copy-link-button" onClick={copyPublicLink}>{copied ? 'Lien copié' : 'Copier le lien public'}</button>
            <p className="share-hosting-note">Pour consulter ce QR hors du réseau local, le site et l’API devront être accessibles sur une adresse publique.</p>
            <div className="qr-privacy"><Icon name="check" size={15} /><span>Aucun contact privé n’est affiché sur cette page.</span></div>
          </section>
          <section className="integrity-explainer"><span className="integrity-explainer-icon"><Icon name="clipboard" size={18} /></span><strong>Une trace n’est pas une certification</strong><p>Le système indique qui a déclaré chaque étape. Il ne confirme pas automatiquement que l’information est exacte.</p></section>
        </aside>
      </div>
    </div>
  )
}
