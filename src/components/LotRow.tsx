import { Link } from 'react-router-dom'
import type { AgriculturalLot } from '../features/lots/types'
import { Icon } from './Icon'

const productMark: Record<string, string> = {
  Cacao: '🍫',
  Manioc: '🥔',
  'Banane plantain': '🍌',
  Tomate: '🍅',
  Arachide: '🥜',
}

export function LotRow({ lot }: { lot: AgriculturalLot }) {
  const lastEvent = lot.events[lot.events.length - 1]
  const statusClass = lot.status.toLowerCase().replace('à', 'a').replaceAll(' ', '-')

  return (
    <Link className="lot-row" to={`/app/lots/${encodeURIComponent(lot.id)}`}>
      <span className={`product-mark product-mark-${lot.category.toLowerCase().replaceAll(' ', '-').replaceAll('é', 'e')}`}>
        {productMark[lot.product] ?? '🌾'}
      </span>
      <span className="lot-main">
        <strong>{lot.product}{lot.variety ? <small> · {lot.variety}</small> : null}</strong>
        <span>{lot.id} <i>·</i> {lot.producer}</span>
      </span>
      <span className="lot-place"><Icon name="map" size={15} />{lot.region}</span>
      <span className="lot-quantity">{lot.quantity.toLocaleString('fr-FR')} {lot.unit}</span>
      <span className={`status-badge status-${statusClass}`}>{lot.status}</span>
      <span className="lot-latest">{lastEvent?.type ?? 'Aucun événement'}</span>
      <Icon name="chevron" size={17} className="lot-chevron" />
    </Link>
  )
}
