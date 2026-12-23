import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LotsProvider } from './features/lots/LotsProvider'
import { DashboardLayout } from './layouts/DashboardLayout'
import { HomePage } from './pages/HomePage'
import { DashboardPage } from './pages/DashboardPage'
import { LotsPage } from './pages/LotsPage'
import { NewLotPage } from './pages/NewLotPage'
import { LotDetailPage } from './pages/LotDetailPage'
import { PublicTracePage } from './pages/PublicTracePage'
import { LoginPage } from './pages/LoginPage'
import { MarketplacePage } from './pages/MarketplacePage'
import { OrdersPage } from './pages/OrdersPage'
import { AuthProvider } from './features/account/AuthProvider'
import { useAuth } from './features/account/useAuth'
import { firebaseConfigured } from './features/account/firebase'
import { cloudApiEnabled } from './features/lots/api'
import { readLocalProfile } from './features/account/profile'
import './App.css'

function AppSpace() {
  const { user, loading, profileReady, profileError } = useAuth()
  if (cloudApiEnabled !== firebaseConfigured) return <Navigate to="/login" replace />
  if (!cloudApiEnabled) return readLocalProfile() ? <DashboardLayout /> : <Navigate to="/login" replace />
  if (loading) return <main className="public-trace-page">Chargement de la session…</main>
  if (!user?.emailVerified) return <Navigate to="/login" replace />
  if (profileError) return <main className="public-trace-page"><div className="inline-message inline-message-error">{profileError}</div></main>
  return profileReady ? <DashboardLayout /> : <main className="public-trace-page">Vérification du compte auprès du serveur…</main>
}

function App() {
  const Router = cloudApiEnabled ? HashRouter : BrowserRouter
  return (
    <Router>
      <AuthProvider>
        <LotsProvider>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/trace/:lotId" element={<PublicTracePage />} />
            <Route path="/app" element={<AppSpace />}>
              <Route index element={<DashboardPage />} />
              <Route path="lots" element={<LotsPage />} />
              <Route path="lots/new" element={<NewLotPage />} />
              <Route path="lots/:lotId" element={<LotDetailPage />} />
              <Route path="marketplace" element={<MarketplacePage />} />
              <Route path="orders" element={<OrdersPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </LotsProvider>
      </AuthProvider>
    </Router>
  )
}

export default App
