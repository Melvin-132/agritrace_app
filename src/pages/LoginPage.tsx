import { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useAuth } from '../features/account/useAuth'
import { actorTypes, type ActorType } from '../features/account/profile'
import { firebaseAuth, firebaseConfigured } from '../features/account/firebase'
import { cloudApiEnabled } from '../features/lots/api'
import { readLocalProfile } from '../features/account/profile'

function getAuthActionCodeSettings() {
  const returnUrl = new URL(import.meta.env.BASE_URL, window.location.origin)
  returnUrl.hash = '/login'
  return { url: returnUrl.toString() }
}

export function LoginPage() {
  const navigate = useNavigate()
  const { user, refreshUser } = useAuth()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [actorType, setActorType] = useState<ActorType>('Entreprise / coopérative')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const localDemoMode = !firebaseConfigured && !cloudApiEnabled

  if (localDemoMode && readLocalProfile()) return <Navigate to="/app" replace />
  if (user?.emailVerified) return <Navigate to="/app" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (localDemoMode) {
      if (!name.trim() || !email.trim()) {
        setError('Indique ton nom et ton adresse e-mail.')
        return
      }
      window.localStorage.setItem('agritrace.session', JSON.stringify({ name: name.trim(), actorType, email: email.trim() }))
      navigate('/app', { replace: true })
      return
    }
    if (!firebaseConfigured || !cloudApiEnabled || !firebaseAuth) {
      setError('La configuration publique est incomplète. Firebase et l’API sécurisée doivent être configurés ensemble.')
      return
    }
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Indique le nom de ton organisation, ferme ou profil.')
      return
    }

    setBusy(true)
    try {
      if (mode === 'signup') {
        const credential = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password)
        await updateProfile(credential.user, { displayName: name.trim() })
        window.localStorage.setItem('agritrace.session', JSON.stringify({
          name: name.trim(),
          actorType,
          email: credential.user.email || email.trim(),
        }))
        await sendEmailVerification(credential.user, getAuthActionCodeSettings())
        setMessage('Compte créé. Confirme ton adresse depuis l’e-mail reçu, puis reviens te connecter.')
        await signOut(firebaseAuth)
      } else {
        const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password)
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user, getAuthActionCodeSettings())
          setMessage('Ton adresse n’est pas encore confirmée. Un nouveau lien de vérification vient d’être envoyé.')
          await signOut(firebaseAuth)
        } else {
          window.localStorage.setItem('agritrace.session', JSON.stringify({
            name: credential.user.displayName || credential.user.email || 'Acteur',
            actorType,
            email: credential.user.email || email.trim(),
          }))
          navigate('/app', { replace: true })
        }
      }
    } catch (authError) {
      console.error('Échec de l’authentification AgriTrace.', authError)
      const code = typeof authError === 'object' && authError !== null && 'code' in authError
        ? String(authError.code)
        : ''
      setError(code.includes('email-already-in-use')
        ? 'Cette adresse possède déjà un compte. Connecte-toi.'
        : code.includes('invalid-credential')
          ? 'Adresse e-mail ou mot de passe incorrect.'
          : code.includes('weak-password')
            ? 'Choisis un mot de passe plus long.'
            : 'Impossible de créer le compte ou de se connecter. Vérifie l’adresse et réessaie.')
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword() {
    setError('')
    setMessage('')
    if (!firebaseAuth || !email.trim()) {
      setError('Saisis ton adresse e-mail pour recevoir le lien de réinitialisation.')
      return
    }

    setBusy(true)
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim(), getAuthActionCodeSettings())
      setMessage('Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé.')
    } catch (authError) {
      console.error('Échec de l’envoi du lien de réinitialisation AgriTrace.', authError)
      setError('Impossible d’envoyer le lien. Vérifie l’adresse e-mail et réessaie.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand-side">
        <Link className="brand login-brand" to="/">
          <span className="brand-symbol"><Icon name="leaf" size={21} /></span>
          <span className="brand-name">agri<span>trace</span></span>
        </Link>
        <div className="login-brand-copy">
          <span className="eyebrow">UN SEUL PARCOURS · PLUSIEURS ACTEURS</span>
          <h1>Du champ à la livraison,<br /><em>chaque étape reste visible.</em></h1>
          <p>Les acteurs vérifiés mettent à jour les lots qui leur sont confiés.</p>
        </div>
      </section>
      <section className="login-form-side">
        <form className="login-card" onSubmit={submit}>
          <div className="login-heading">
            <span className="login-avatar"><Icon name="users" size={22} /></span>
            <div><span className="eyebrow">ESPACE AGRITRACE</span><h2>{localDemoMode ? 'Ouvrir une démo locale' : mode === 'signup' ? 'Créer un compte' : 'Se connecter'}</h2></div>
          </div>
          {!localDemoMode && (!firebaseConfigured || !cloudApiEnabled) && <div className="inline-message inline-message-error" role="alert">Configuration publique incomplète : les actions des acteurs sont désactivées.</div>}
          {error && <div className="inline-message inline-message-error" role="alert">{error}</div>}
          {message && <div className="inline-message inline-message-success" role="status">{message}</div>}
          {(mode === 'signup' || localDemoMode) && <>
            <label className="form-field">
              <span>{localDemoMode ? 'Nom du profil de démonstration' : 'Organisation, ferme ou nom'}</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. Coopérative Ntem" autoComplete="organization" />
            </label>
            <label className="form-field">
              <span>Type d’acteur (profil d’affichage)</span>
              <select value={actorType} onChange={(event) => setActorType(event.target.value as ActorType)}>
                {actorTypes.map((actor) => <option key={actor}>{actor}</option>)}
              </select>
            </label>
          </>}
          <label className="form-field">
            <span>Adresse e-mail</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nom@organisation.com" autoComplete="email" required />
          </label>
          {!localDemoMode && <label className="form-field">
            <span>Mot de passe</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} required />
          </label>}
          <button className="button button-primary button-full" type="submit" disabled={busy || (!localDemoMode && (!firebaseConfigured || !cloudApiEnabled))}>
            {busy ? 'Patiente…' : localDemoMode ? 'Ouvrir la démo' : mode === 'signup' ? 'Créer mon compte' : 'Se connecter'} <Icon name="arrow" size={16} />
          </button>
          {!localDemoMode && mode === 'login' && <button className="copy-link-button" type="button" onClick={resetPassword} disabled={busy}>
            Mot de passe oublié ?
          </button>}
          {!localDemoMode && <button className="copy-link-button" type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setMessage('') }}>
            {mode === 'signup' ? 'J’ai déjà un compte' : 'Créer un compte acteur'}
          </button>
          }
          {user && !user.emailVerified && <button className="button button-outline button-full" type="button" onClick={async () => { await refreshUser(); if (firebaseAuth?.currentUser?.emailVerified) navigate('/app', { replace: true }) }}>J’ai confirmé mon e-mail</button>}
          <p className="login-demo-note">{localDemoMode ? 'Démo locale uniquement : aucun compte n’est créé, le mot de passe n’est pas utilisé et le profil disparaît à la déconnexion. Pour les comptes réels, utilise le site publié.' : 'Un compte vérifie le contrôle de l’adresse e-mail, mais ne certifie pas l’identité professionnelle de son titulaire.'}</p>
          <Link className="login-back-link" to="/">← Retour à l’accueil</Link>
        </form>
      </section>
    </main>
  )
}
