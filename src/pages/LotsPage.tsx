import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { LotRow } from '../components/LotRow'
import { useLots } from '../features/lots/useLots'

export function LotsPage() {
  const { lots, refreshLots, cloudApiEnabled } = useLots()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Tous les statuts')
  const filteredLots = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr')
    return lots.filter((lot) => {
      const matchesQuery = !normalizedQuery || [
        lot.id, lot.product, lot.category, lot.variety, lot.producer, lot.region, lot.country,
      ].some((value) => value.toLocaleLowerCase('fr').includes(normalizedQuery))
      const matchesStatus = status === 'Tous les statuts' || lot.status === status
      return matchesQuery && matchesStatus
    })
  }, [lots, query, status])

  return (
    <div className="lots-page">
      <section className="page-heading">
        <div>
          <span className="eyebrow">REGISTRE DE TRAÇABILITÉ</span>
          <h1>Lots <em>agricoles.</em></h1>
          <p>Retrouve les lots par produit, acteur ou zone de production.</p>
        </div>
        <Link to="/app/lots/new" className="button button-primary"><Icon name="plus" size={17} /> Nouveau lot</Link>
      </section>

      <section className="panel lot-register">
        <div className="lot-toolbar">
          <label className="search-field">
            <Icon name="search" size={19} />
            <input
              type="search"
              placeholder="Rechercher un produit, un lot, une zone…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Rechercher parmi les lots"
            />
          </label>
          <label className="filter-select">
            <span className="sr-only">Filtrer par statut</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option>Tous les statuts</option>
              <option>En culture</option>
              <option>À collecter</option>
              <option>En transit</option>
              <option>Livré</option>
              <option>Transformé</option>
            </select>
          </label>
          <button className="button button-outline refresh-lots-button" type="button" onClick={() => void refreshLots()}>
            Actualiser
          </button>
          <span className="result-count">{filteredLots.length} lot{filteredLots.length === 1 ? '' : 's'}</span>
        </div>
        <div className="table-head"><span>PRODUIT / RÉFÉRENCE</span><span>ZONE</span><span>QUANTITÉ</span><span>STATUT</span><span>DERNIÈRE ÉTAPE</span></div>
        <div className="lot-list">
          {filteredLots.map((lot) => <LotRow key={lot.id} lot={lot} />)}
          {filteredLots.length === 0 && (
            <div className="empty-state empty-search">
              <span className="empty-search-icon"><Icon name="search" size={22} /></span>
              <strong>Aucun lot ne correspond à cette recherche.</strong>
              <span>Essaie un autre mot-clé ou enlève le filtre de statut.</span>
              <button className="button button-outline" type="button" onClick={() => { setQuery(''); setStatus('Tous les statuts') }}>Effacer les filtres</button>
            </div>
          )}
        </div>
        <div className="register-foot"><span><span className="status-dot" /> {cloudApiEnabled ? 'Lots synchronisés avec le registre partagé AgriTrace' : 'Données de démonstration enregistrées dans ce navigateur'}</span><span>Le catalogue accepte des produits personnalisés.</span></div>
      </section>
    </div>
  )
}
