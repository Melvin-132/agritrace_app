import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useLots } from '../features/lots/useLots'
import { readLocalProfile } from '../features/account/profile'
import { signOut } from 'firebase/auth'
import { firebaseAuth } from '../features/account/firebase'
import { cloudApiEnabled } from '../features/lots/api'

const navigation = [
  { to: '/app', label: 'Vue d’ensemble', icon: 'grid' as const, end: true },
  { to: '/app/lots', label: 'Lots agricoles', icon: 'layers' as const },
  { to: '/app/marketplace', label: 'Catalogue agricole', icon: 'search' as const },
  { to: '/app/orders', label: 'Commandes', icon: 'clipboard' as const },
]

export function DashboardLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { lots, persistenceError } = useLots()
  const session = readLocalProfile()

  async function logout() {
    if (cloudApiEnabled && firebaseAuth) await signOut(firebaseAuth)
    window.localStorage.removeItem('agritrace.session')
    navigate('/login', { replace: true })
  }

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="workspace">
      <aside className={`sidebar${menuOpen ? ' sidebar-open' : ''}`}>
        <Link className="brand" to="/app" onClick={closeMenu}>
          <span className="brand-symbol"><Icon name="leaf" size={21} /></span>
          <span className="brand-name">agri<span>trace</span></span>
        </Link>

        <div className="workspace-label">ESPACE DE TRAVAIL</div>
        <div className="workspace-switcher">
          <span className="workspace-avatar">{(session?.name || 'M').slice(0, 2).toUpperCase()}</span>
          <span className="workspace-identity">
            <strong>{session?.name || 'Mon organisation'}</strong>
            <small>{session?.actorType || 'Utilisateur'}</small>
          </span>
          <span className="switcher-caret">⌄</span>
        </div>

        <nav className="side-nav" aria-label="Navigation principale">
          <span className="nav-caption">SUIVI AGRICOLE</span>
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={closeMenu}
              className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {item.to === '/app/lots' && (
                <span className="nav-count">{lots.length.toString().padStart(2, '0')}</span>
              )}
            </NavLink>
          ))}
          <span className="nav-caption nav-caption-spaced">OUTILS</span>
          <button type="button" className="nav-link nav-link-button" disabled title="Fonctionnalité à venir">
            <Icon name="users" size={19} />
            <span>Acteurs de la filière</span>
            <span className="soon-tag">Bientôt</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="offline-card">
            <span className="offline-icon"><Icon name="wifi" size={18} /></span>
            <span><strong>Traçabilité AgriTrace</strong><small>{cloudApiEnabled ? 'API protégée · blockchain Sepolia' : 'SQLite locale · démonstration'}</small></span>
            <span className="status-dot" />
          </div>
          <div className="sidebar-profile">
            <span className="profile-avatar">{(session?.name || 'M').slice(0, 2).toUpperCase()}</span>
            <span className="profile-name"><strong>{session?.name || 'Mon organisation'}</strong><small>{session?.actorType || 'Utilisateur'}</small></span>
            <button type="button" className="icon-button" onClick={logout} aria-label="Se déconnecter" title="Se déconnecter">
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
      </aside>

      {menuOpen && <button className="sidebar-scrim" onClick={closeMenu} aria-label="Fermer le menu" />}

      <main className="main-area">
        <header className="topbar">
          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Fermer la navigation' : 'Ouvrir la navigation'}
          >
            <span />
            <span />
          </button>
          <div className="breadcrumb"><span>AgriTrace</span><Icon name="chevron" size={14} /><strong>{location.pathname.includes('lots') ? 'Lots agricoles' : 'Tableau de bord'}</strong></div>
          <div className="topbar-actions">
            <span className="demo-pill"><span /> {cloudApiEnabled ? 'Compte vérifié' : 'Démo locale'}</span>
            <span className="topbar-avatar" aria-label="Profil connecté">{(session?.name || 'M').slice(0, 2).toUpperCase()}</span>
          </div>
        </header>
        <div className="page-container">
          {persistenceError && <div className="inline-message inline-message-error storage-warning" role="alert">{persistenceError}</div>}
          <Outlet />
        </div>
      </main>
    </div>
  )
}
