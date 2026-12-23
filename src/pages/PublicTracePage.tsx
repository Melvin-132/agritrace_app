import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useLots } from '../features/lots/useLots'
import { fetchProofStatus, type ProofStatus } from '../features/lots/api'

function formatPublicDate(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(value))
}

export function PublicTracePage() {
  const { lotId } = useParams()
  const { lots } = useLots()
  const lot = lots.find((item) => item.id === lotId)
  const [proofStatus, setProofStatus] = useState<ProofStatus | null>(null)
  const [proofError, setProofError] = useState('')

  useEffect(() => {
    if (!lotId) return
    let active = true
    fetchProofStatus(lotId).then((status) => {
      if (active) setProofStatus(status)
    }).catch((error: unknown) => {
      if (active) setProofError(error instanceof Error ? error.message : 'Vérification blockchain indisponible.')
    })
    return () => {
      active = false
    }
  }, [lotId])

  if (!lot) {
    return (
      <main className="public-trace-page public-trace-not-found">
        <Link className="brand" to="/"><span className="brand-symbol"><Icon name="leaf" size={20} /></span><span className="brand-name">agri<span>trace</span></span></Link>
        <section className="panel not-found-panel">
          <span className="empty-search-icon"><Icon name="scan" size={22} /></span>
          <h1>Lot introuvable</h1>
          <p>Ce code ne correspond pas à un lot présent dans cette démonstration.</p>
          <Link className="button button-primary" to="/">Retour à l’accueil</Link>
        </section>
      </main>
    )
  }

  const events = [...lot.events].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  return (
    <main className="public-trace-page">
      <header className="public-trace-header">
        <Link className="brand" to="/"><span className="brand-symbol"><Icon name="leaf" size={20} /></span><span className="brand-name">agri<span>trace</span></span></Link>
        <span className="public-view-label"><Icon name="scan" size={16} /> Fiche de traçabilité publique</span>
      </header>
      <div className="public-trace-content">
        <div className="public-overline"><span className="status-dot" /> PARCOURS D’UN LOT AGRICOLE · {lot.status}</div>
        <section className="public-product-card">
          <span className="public-product-emblem">🌿</span>
          <div className="public-product-main">
            <span className="eyebrow">{lot.id} · {lot.category}</span>
            <h1>{lot.product}{lot.variety ? <em> · {lot.variety}</em> : ''}</h1>
            <p><Icon name="map" size={16} /> {lot.region}, {lot.country}</p>
            {lot.originCoordinates && <p>Origine : {lot.originCoordinates.latitude.toFixed(5)}, {lot.originCoordinates.longitude.toFixed(5)} · précision ≈ {Math.round(lot.originCoordinates.accuracyMeters)} m</p>}
            {lot.nextDestination && <p>Prochaine destination : {lot.nextDestination}</p>}
          </div>
          <div className="public-quantity"><small>QUANTITÉ DÉCLARÉE</small><strong>{lot.quantity.toLocaleString('fr-FR')} {lot.unit}</strong></div>
        </section>

        <div className="public-disclaimer"><Icon name="clipboard" size={18} /><p><strong>Information de traçabilité déclarative.</strong> Cette fiche présente les informations saisies par les acteurs du parcours. Elle ne constitue pas une certification officielle de l’origine ou de la qualité.</p></div>
        {lot.status === 'Reçu avec écart' && <div className="inline-message inline-message-warning" role="status">Un écart entre la quantité expédiée et la quantité reçue a été déclaré. La quantité affichée correspond à la quantité reçue.</div>}

        <section className="public-journey">
          <div className="public-section-heading"><div><span className="eyebrow">DU CHAMP À LA SUITE DU PARCOURS</span><h2>Étapes enregistrées</h2></div><span className="event-count">{events.length} étape{events.length === 1 ? '' : 's'}</span></div>
          <div className="public-timeline">
            {events.map((event, index) => (
              <article className="public-event" key={event.id}>
                <span className={`public-event-marker${index === events.length - 1 ? ' public-event-current' : ''}`}><Icon name={event.type === 'Transport' ? 'truck' : event.type === 'Récolte' || event.type === 'Production' ? 'leaf' : 'check'} size={16} /></span>
                <div className="public-event-content">
                  <div className="public-event-heading"><div><h3>{event.type}</h3><span>{event.actor} · {event.role}</span></div><time>{formatPublicDate(event.date)}</time></div>
                  <p>{event.note}</p>
                  <div className="public-event-meta"><span><Icon name="map" size={14} />{event.location}</span>{event.quantity && <strong>{event.quantity}</strong>}</div>
                  {event.nextDestination && <div className="public-next-point">Prochaine étape : {event.nextDestination}</div>}
                </div>
              </article>
            ))}
          </div>
        </section>

        {lot.trackingActive && (
          <section className="public-tracking-card">
            <span className="integrity-seal"><Icon name="truck" size={19} /></span>
            <div><strong>Acheminement en cours</strong><p>Destinataire : {lot.recipientName || lot.trackingDestination || 'Client'}</p></div>
            <span className="tracking-live-chip">EN COURS</span>
          </section>
        )}

        <section className="public-integrity">
          <span className="integrity-seal"><Icon name={proofStatus?.proofs.length && proofStatus.proofs.every((proof) => proof.verified) ? 'check' : 'clock'} size={19} /></span>
          <div>
            <strong>{proofStatus ? `Preuves vérifiées sur ${proofStatus.network}` : 'Vérification blockchain'}</strong>
            <p>
              {proofStatus
                ? `${proofStatus.proofs.filter((proof) => proof.verified).length} preuve(s) vérifiée(s) · Réseau ${proofStatus.network} (${proofStatus.chainId}). Cette preuve protège l’intégrité des données enregistrées, pas leur véracité à la source.`
                : proofError || 'Vérification des preuves en cours…'}
            </p>
            {proofStatus?.proofs.find((proof) => proof.transactionHash)?.transactionHash && (
              <code className="proof-transaction">
                Transaction : {proofStatus.proofs.find((proof) => proof.transactionHash)?.transactionHash}
              </code>
            )}
          </div>
          <span className={proofStatus?.proofs.length && proofStatus.proofs.every((proof) => proof.verified) ? 'tracking-live-chip' : 'not-anchored-chip'}>
            {proofStatus?.proofs.length && proofStatus.proofs.every((proof) => proof.verified) ? 'VÉRIFIÉ' : 'NON VÉRIFIÉ'}
          </span>
        </section>
        <footer className="public-trace-footer"><Link to="/">À propos d’AgriTrace</Link><span>Prototype de démonstration · Ne vaut pas certification</span></footer>
      </div>
    </main>
  )
}
