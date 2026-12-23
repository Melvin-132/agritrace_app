import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import farmImage from '../assets/african-farm-landscape.jpg'

export function HomePage() {
  const navigate = useNavigate()
  const [lotCode, setLotCode] = useState('')
  const [error, setError] = useState('')

  function openTrace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = lotCode.trim()
    if (!code) {
      setError('Saisissez le code du lot, indiqué sous son QR code.')
      return
    }
    navigate(`/trace/${encodeURIComponent(code)}`)
  }

  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <Link className="brand" to="/">
          <span className="brand-symbol"><Icon name="leaf" size={21} /></span>
          <span className="brand-name">agri<span>trace</span></span>
        </Link>
        <Link className="button button-outline header-login" to="/login">Espace des acteurs</Link>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-copy">
            <span className="eyebrow"><span className="eyebrow-dot" /> TRAÇABILITÉ DES PRODUITS AGRICOLES</span>
            <h1>De la ferme<br /><em>aux points de distribution.</em></h1>
            <p className="landing-lead">
              Consultez le parcours d’un produit ou enregistrez les étapes de son acheminement,
              simplement et avec un QR code.
            </p>

            <form className="trace-lookup" onSubmit={openTrace}>
              <label htmlFor="trace-code">Consulter le parcours d’un lot</label>
              <div className="trace-lookup-controls">
                <input
                  id="trace-code"
                  value={lotCode}
                  onChange={(event) => {
                    setLotCode(event.target.value)
                    setError('')
                  }}
                  placeholder="Ex. AG-26-0048"
                  autoComplete="off"
                />
                <button className="button button-primary" type="submit">
                  <Icon name="scan" size={17} /> Consulter
                </button>
              </div>
              {error && <p className="trace-lookup-error" role="alert">{error}</p>}
              <p className="trace-lookup-hint">Scannez le QR code avec votre téléphone ou saisissez son code ici. Aucun compte n’est nécessaire.</p>
            </form>

            <div className="landing-actions">
              <Link className="text-action" to="/login">Vous participez à la filière ? Ouvrir votre espace <Icon name="arrow" size={15} /></Link>
            </div>
          </div>

          <div className="landing-visual">
            <img src={farmImage} alt="Champ agricole dans un paysage rural" />
            <div className="visual-shade" />
            <div className="visual-label"><span className="live-dot" /> EXEMPLE DE PARCOURS</div>
            <div className="trace-card">
              <div className="trace-card-top">
                <span className="product-emoji">🌱</span>
                <span><small>LOT AGRICOLE</small><strong>Cacao · AG-26-0048</strong></span>
                <span className="trace-check"><Icon name="check" size={16} /></span>
              </div>
              <div className="mini-timeline">
                <span><i className="timeline-node complete" /><span><b>Récolté</b><small>Ferme</small></span></span>
                <span><i className="timeline-node complete" /><span><b>Collecté</b><small>Point de collecte</small></span></span>
                <span><i className="timeline-node current" /><span><b>En transit</b><small>Étape déclarée</small></span></span>
              </div>
            </div>
            <div className="floating-note"><span className="floating-icon"><Icon name="scan" size={17} /></span><span><strong>Un QR code, un parcours</strong><small>Consultable sans compte</small></span></div>
          </div>
        </section>
      </main>

      <footer className="marketing-footer">
        <Link className="brand" to="/">
          <span className="brand-symbol"><Icon name="leaf" size={19} /></span>
          <span className="brand-name">agri<span>trace</span></span>
        </Link>
        <span>Traçabilité des lots agricoles, de la ferme aux points de distribution.</span>
      </footer>
    </div>
  )
}
