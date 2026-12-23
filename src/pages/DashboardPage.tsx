import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { LotRow } from '../components/LotRow'
import { useLots } from '../features/lots/useLots'
import { readLocalProfile } from '../features/account/profile'
import { fetchBlockchainStatus, type BlockchainStatus } from '../features/lots/api'

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(value))
}

export function DashboardPage() {
  const { lots } = useLots()
  const profile = readLocalProfile()
  const [blockchain, setBlockchain] = useState<BlockchainStatus | null>(null)

  useEffect(() => {
    fetchBlockchainStatus().then(setBlockchain).catch((error: unknown) => {
      setBlockchain({
        connected: false,
        error: error instanceof Error ? error.message : 'Réseau blockchain indisponible.',
      })
    })
  }, [])

  const products = new Set(lots.map((lot) => lot.product)).size
  const totalEvents = lots.reduce((total, lot) => total + lot.events.length, 0)
  const needingAttention = lots.filter((lot) => lot.status === 'À collecter').length
  const recentLots = lots.slice(0, 4)
  const latestActivity = lots
    .flatMap((lot) => lot.events.map((event) => ({ ...event, lotId: lot.id, product: lot.product })))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 4)

  return (
    <div className="dashboard-page">
      <section className="page-heading dashboard-heading">
        <div>
          <span className="eyebrow">VUE D’ENSEMBLE · {profile?.actorType || 'ESPACE AGRICOLE'}</span>
          <h1>Bonjour, <em>{profile?.name || 'bienvenue'}.</em></h1>
          <p>Voici les lots, commandes et prochaines étapes de votre activité.</p>
        </div>
        <Link to="/app/lots/new" className="button button-primary"><Icon name="plus" size={17} /> Créer un lot</Link>
      </section>

      <section className="stat-grid" aria-label="Résumé des lots">
        <article className="stat-card stat-card-green">
          <div className="stat-label"><span>Lots suivis</span><span className="stat-icon"><Icon name="layers" /></span></div>
          <div className="stat-value">{lots.length.toString().padStart(2, '0')}</div>
          <div className="stat-foot">Jeu de démonstration <span className="stat-separator">·</span> tous produits</div>
        </article>
        <article className="stat-card">
          <div className="stat-label"><span>Produits différents</span><span className="stat-icon stat-icon-orange"><Icon name="leaf" /></span></div>
          <div className="stat-value">{products.toString().padStart(2, '0')}</div>
          <div className="stat-foot">Catalogue ouvert <span className="stat-separator">·</span> cultures ajoutables</div>
        </article>
        <article className="stat-card">
          <div className="stat-label"><span>Étapes enregistrées</span><span className="stat-icon stat-icon-blue"><Icon name="clock" /></span></div>
          <div className="stat-value">{totalEvents.toString().padStart(2, '0')}</div>
          <div className="stat-foot">Historique déclaratif des lots</div>
        </article>
        <article className="stat-card stat-card-attention">
          <div className="stat-label"><span>À collecter</span><span className="stat-icon stat-icon-yellow"><Icon name="truck" /></span></div>
          <div className="stat-value">{needingAttention.toString().padStart(2, '0')}</div>
          <div className="stat-foot">Lots prêts à être pris en charge</div>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel recent-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">SUIVI DE LA FILIÈRE</span><h2>Lots récents</h2></div>
            <Link to="/app/lots" className="text-action">Voir tous les lots <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="table-head"><span>PRODUIT / RÉFÉRENCE</span><span>ZONE</span><span>QUANTITÉ</span><span>STATUT</span><span>DERNIÈRE ÉTAPE</span></div>
          <div className="lot-list">
            {recentLots.map((lot) => <LotRow key={lot.id} lot={lot} />)}
            {recentLots.length === 0 && <div className="empty-state"><span>Aucun lot pour le moment.</span><Link to="/app/lots/new">Créer votre premier lot</Link></div>}
          </div>
        </article>

        <article className="panel activity-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">JOURNAL PARTAGÉ</span><h2>Activité récente</h2></div>
            <button type="button" className="icon-button" aria-label="Autres options"><span className="more-dots">•••</span></button>
          </div>
          <div className="activity-list">
            {latestActivity.map((event) => (
              <Link to={`/app/lots/${encodeURIComponent(event.lotId)}`} className="activity-item" key={event.id}>
                <span className="activity-marker"><Icon name={event.type === 'Transport' ? 'truck' : event.type === 'Récolte' ? 'leaf' : 'check'} size={15} /></span>
                <span className="activity-copy"><strong>{event.type} · {event.product}</strong><small>{event.actor} <i>·</i> {event.location}</small></span>
                <time>{formatShortDate(event.date)}</time>
              </Link>
            ))}
          </div>
          <div className="activity-note"><span className="status-dot" /> Les étapes affichées sont déclarées par les acteurs.</div>
        </article>
      </section>

      <section className="dashboard-bottom">
        <article className="guide-card">
          <span className="guide-icon"><Icon name="scan" size={21} /></span>
          <div><span className="eyebrow">PARTAGE SIMPLE</span><h3>Un parcours visible par QR code</h3><p>Chaque lot peut avoir une page publique limitée, consultable sans compte.</p></div>
          <Link to="/app/lots" className="button button-light">Découvrir <Icon name="arrow" size={15} /></Link>
        </article>
        <div className="integrity-card">
          <span className="integrity-seal"><Icon name={blockchain?.connected ? 'check' : 'clock'} size={20} /></span>
          <span>
            <strong>{blockchain?.connected ? 'Réseau blockchain connecté' : 'Réseau blockchain indisponible'}</strong>
            <small>{blockchain?.connected ? `Réseau ${blockchain.network} (${blockchain.chainId}) · preuves vérifiables sur les fiches QR` : blockchain?.error || 'Vérification de la connexion…'}</small>
          </span>
        </div>
      </section>
      <section className="dashboard-shortcuts" aria-label="Accès rapide">
        <Link to="/app/marketplace" className="panel dashboard-shortcut"><span className="shortcut-icon"><Icon name="search" size={18} /></span><span><strong>Catalogue agricole</strong><small>Découvrir des produits et demander une commande</small></span><Icon name="arrow" size={16} /></Link>
        <Link to="/app/orders" className="panel dashboard-shortcut"><span className="shortcut-icon shortcut-icon-orange"><Icon name="clipboard" size={18} /></span><span><strong>Commandes et livraisons</strong><small>Suivre une demande de l’acceptation à la réception</small></span><Icon name="arrow" size={16} /></Link>
      </section>
    </div>
  )
}
