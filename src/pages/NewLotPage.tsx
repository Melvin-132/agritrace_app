import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useLots } from '../features/lots/useLots'
import type { NewLotInput } from '../features/lots/types'
import { getGeolocationErrorMessage, isLocationAvailableInCurrentContext } from '../features/location/geolocation'

const suggestedCategories = [
  'Céréales et grains',
  'Fruits et cultures pérennes',
  'Légumes',
  'Tubercules et racines',
  'Oléagineux et légumineuses',
  'Épices et plantes aromatiques',
  'Autre catégorie',
]

const initialForm: NewLotInput = {
  product: '',
  category: '',
  variety: '',
  producer: '',
  country: 'Cameroun',
  region: '',
  quantity: 0,
  unit: 'kg',
  firstStep: 'Récolte',
  firstNote: '',
}

export function NewLotPage() {
  const { addLot } = useLots()
  const navigate = useNavigate()
  const [form, setForm] = useState<NewLotInput>(initialForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submissionError, setSubmissionError] = useState('')
  const [gpsConsent, setGpsConsent] = useState(false)
  const [gpsLoading, setGpsLoading] = useState(false)
  const [gpsError, setGpsError] = useState('')

  function captureGps() {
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
        setForm((current) => ({
          ...current,
          originCoordinates: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: position.coords.accuracy,
          },
        }))
        setGpsLoading(false)
      },
      (error) => {
        setGpsError(getGeolocationErrorMessage(error))
        setGpsLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  function updateField<K extends keyof NewLotInput>(field: K, value: NewLotInput[K]) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}
    if (!form.product.trim()) nextErrors.product = 'Saisis le nom du produit agricole.'
    if (!form.category.trim()) nextErrors.category = 'Indique une catégorie ou écris « Autre ».'
    if (!form.producer.trim()) nextErrors.producer = 'Indique le producteur ou le groupement.'
    if (!form.country.trim()) nextErrors.country = 'Indique le pays de production.'
    if (!form.region.trim()) nextErrors.region = 'Indique une région ou une zone de production.'
    if (!Number.isFinite(form.quantity) || form.quantity <= 0) nextErrors.quantity = 'La quantité doit être supérieure à zéro.'
    if (!form.unit.trim()) nextErrors.unit = 'Indique l’unité utilisée.'

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setSubmissionError('')
    try {
      const lot = await addLot(form)
      navigate(`/app/lots/${encodeURIComponent(lot.id)}`)
    } catch (error) {
      setSubmissionError(error instanceof Error ? error.message : 'Le lot n’a pas pu être enregistré.')
    }
  }

  return (
    <div className="new-lot-page">
      <div className="back-link-row"><Link className="back-link" to="/app/lots">← Retour aux lots</Link><span className="step-count">ÉTAPE 1 SUR 1</span></div>
      <section className="page-heading new-lot-heading">
        <div><span className="eyebrow">NOUVEAU PARCOURS</span><h1>Créer un <em>lot agricole.</em></h1><p>Ajoute n’importe quel produit cultivé : le catalogue n’est pas limité à une liste prédéfinie.</p></div>
      </section>

      <form className="panel lot-form" onSubmit={handleSubmit} noValidate>
        {submissionError && <div className="inline-message inline-message-error" role="alert">{submissionError}</div>}
        <div className="form-section-heading"><span className="form-step-icon"><Icon name="leaf" size={19} /></span><div><h2>Le produit</h2><p>Ces informations identifient le lot dans le registre.</p></div></div>
        <div className="form-grid">
          <label className="form-field">
            <span>Nom du produit <b>*</b></span>
            <input value={form.product} onChange={(event) => updateField('product', event.target.value)} placeholder="Ex. cacao, fonio, avocat…" aria-invalid={Boolean(errors.product)} />
            {errors.product && <small className="field-error">{errors.product}</small>}
          </label>
          <label className="form-field">
            <span>Catégorie <b>*</b></span>
            <input list="agri-categories" value={form.category} onChange={(event) => updateField('category', event.target.value)} placeholder="Choisis ou écris une catégorie" aria-invalid={Boolean(errors.category)} />
            <datalist id="agri-categories">{suggestedCategories.map((category) => <option key={category} value={category} />)}</datalist>
            {errors.category && <small className="field-error">{errors.category}</small>}
          </label>
          <label className="form-field">
            <span>Variété <small>OPTIONNEL</small></span>
            <input value={form.variety} onChange={(event) => updateField('variety', event.target.value)} placeholder="Ex. variété locale" />
          </label>
          <label className="form-field">
            <span>Producteur ou groupement <b>*</b></span>
            <input value={form.producer} onChange={(event) => updateField('producer', event.target.value)} placeholder="Nom du producteur ou de la coopérative" aria-invalid={Boolean(errors.producer)} />
            {errors.producer && <small className="field-error">{errors.producer}</small>}
          </label>
        </div>

        <div className="form-section-heading form-section-spaced"><span className="form-step-icon form-step-orange"><Icon name="map" size={19} /></span><div><h2>Origine et quantité</h2><p>Tu peux saisir la zone adaptée à ta filière et à ton pays.</p></div></div>
        <div className="form-grid">
          <label className="form-field"><span>Pays de production <b>*</b></span><input value={form.country} onChange={(event) => updateField('country', event.target.value)} placeholder="Ex. Cameroun" aria-invalid={Boolean(errors.country)} />{errors.country && <small className="field-error">{errors.country}</small>}</label>
          <label className="form-field"><span>Région ou zone <b>*</b></span><input value={form.region} onChange={(event) => updateField('region', event.target.value)} placeholder="Ex. Centre · Nyong-et-So’o" aria-invalid={Boolean(errors.region)} />{errors.region && <small className="field-error">{errors.region}</small>}</label>
          <label className="form-field"><span>Quantité déclarée <b>*</b></span><div className="input-with-suffix"><input type="number" min="0" step="any" value={form.quantity || ''} onChange={(event) => updateField('quantity', Number(event.target.value))} placeholder="0" aria-invalid={Boolean(errors.quantity)} /><span>quantité</span></div>{errors.quantity && <small className="field-error">{errors.quantity}</small>}</label>
          <label className="form-field"><span>Unité <b>*</b></span><input value={form.unit} onChange={(event) => updateField('unit', event.target.value)} placeholder="kg, sacs, régimes, litres…" aria-invalid={Boolean(errors.unit)} />{errors.unit && <small className="field-error">{errors.unit}</small>}</label>
        </div>
        <div className="gps-consent-card">
          <label className="consent-row">
            <input type="checkbox" checked={gpsConsent} onChange={(event) => setGpsConsent(event.target.checked)} />
            <span>J’accepte d’enregistrer et d’afficher sur la fiche QR publique les coordonnées actuelles de cette ferme ou organisation.</span>
          </label>
          <button type="button" className="button button-outline" onClick={captureGps} disabled={!gpsConsent || gpsLoading}>
            <Icon name="map" size={16} /> {gpsLoading ? 'Recherche de la position…' : 'Enregistrer ma position'}
          </button>
          {gpsError && <small className="field-error" role="alert">{gpsError}</small>}
          {form.originCoordinates && <small className="gps-confirmation">Position enregistrée : {form.originCoordinates.latitude.toFixed(5)}, {form.originCoordinates.longitude.toFixed(5)} · précision ≈ {Math.round(form.originCoordinates.accuracyMeters)} m</small>}
        </div>

        <div className="form-section-heading form-section-spaced"><span className="form-step-icon form-step-orange"><Icon name="package" size={19} /></span><div><h2>Conditionnement facultatif</h2><p>Utilise les contenants pour obtenir rapidement une quantité estimée.</p></div></div>
        <div className="form-grid">
          <label className="form-field"><span>Type de contenant</span><select value={form.containerType || ''} onChange={(event) => updateField('containerType', event.target.value as NewLotInput['containerType'])}><option value="">Aucun</option><option>Sacs</option><option>Caisses</option><option>Cajots</option><option>Paniers</option><option>Sceaux</option></select></label>
          <label className="form-field"><span>Poids net par contenant</span><div className="input-with-suffix"><input type="number" min="0" step="0.1" value={form.containerWeightKg || ''} onChange={(event) => updateField('containerWeightKg', Number(event.target.value))} placeholder="Ex. 30" /><span>kg</span></div></label>
          <label className="form-field"><span>Nombre de contenants</span><input type="number" min="0" step="1" value={form.containerCount || ''} onChange={(event) => updateField('containerCount', Number(event.target.value))} placeholder="Ex. 28" /></label>
          <label className="form-field"><span>Prochaine destination prévue <small>OPTIONNEL</small></span><input value={form.nextDestination || ''} onChange={(event) => updateField('nextDestination', event.target.value)} placeholder="Ex. centre de stockage à Yaoundé" /></label>
        </div>

        <div className="form-section-heading form-section-spaced"><span className="form-step-icon form-step-gold"><Icon name="clock" size={19} /></span><div><h2>Première étape du parcours</h2><p>Choisis l’étape à laquelle le lot entre dans le système.</p></div></div>
        <div className="form-grid form-grid-last">
          <label className="form-field"><span>Étape de départ <b>*</b></span><select value={form.firstStep} onChange={(event) => updateField('firstStep', event.target.value)}><option>Production</option><option>Récolte</option><option>Collecte</option><option>Réception</option><option>Transformation</option><option>Autre étape</option></select></label>
          <label className="form-field"><span>Note sur cette étape <small>OPTIONNEL</small></span><input value={form.firstNote} onChange={(event) => updateField('firstNote', event.target.value)} placeholder="Une précision utile sur l’événement…" /></label>
        </div>
        <div className="form-disclaimer"><Icon name="clipboard" size={17} /><span>Les informations saisies sont déclaratives. Ce prototype ne certifie pas l’origine ou la qualité du produit.</span></div>
        <div className="form-actions"><Link to="/app/lots" className="button button-outline">Annuler</Link><button className="button button-primary" type="submit"><Icon name="plus" size={17} /> Créer le lot</button></div>
      </form>
    </div>
  )
}
