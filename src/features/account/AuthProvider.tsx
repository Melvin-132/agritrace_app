import { onAuthStateChanged, reload } from 'firebase/auth'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext } from './AuthContext'
import { firebaseAuth } from './firebase'
import { cloudApiEnabled, registerVerifiedActor } from '../lots/api'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(firebaseAuth?.currentUser || null)
  const [loading, setLoading] = useState(Boolean(firebaseAuth))
  const [registeredUid, setRegisteredUid] = useState<string | null>(null)
  const [registrationFailure, setRegistrationFailure] = useState<{ uid: string; message: string } | null>(null)
  const profileReady = !cloudApiEnabled || Boolean(user?.emailVerified && registeredUid === user.uid)
  const profileError = registrationFailure && registrationFailure.uid === user?.uid ? registrationFailure.message : ''

  useEffect(() => {
    if (!firebaseAuth) return
    return onAuthStateChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser)
      setLoading(false)
    })
  }, [])

  useEffect(() => {
    if (!cloudApiEnabled || !user?.emailVerified) return

    let active = true
    registerVerifiedActor().then(() => {
      if (active) setRegisteredUid(user.uid)
    }).catch((error: unknown) => {
      if (active) {
        console.error('Impossible d’enregistrer le compte vérifié sur l’API AgriTrace.', error)
        setRegistrationFailure({
          uid: user.uid,
          message: error instanceof Error ? error.message : 'Le compte n’a pas pu être vérifié par le serveur.',
        })
      }
    })

    return () => {
      active = false
    }
  }, [user?.uid, user?.emailVerified])

  const refreshUser = useCallback(async () => {
    if (!firebaseAuth?.currentUser) return
    await reload(firebaseAuth.currentUser)
    await firebaseAuth.currentUser.getIdToken(true)
    setUser(firebaseAuth.currentUser)
  }, [])

  const value = useMemo(() => ({ user, loading, refreshUser, profileReady, profileError }), [user, loading, refreshUser, profileReady, profileError])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
