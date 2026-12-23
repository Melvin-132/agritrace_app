import { createContext } from 'react'
import type { User } from 'firebase/auth'

export type AuthContextValue = {
  user: User | null
  loading: boolean
  refreshUser: () => Promise<void>
  profileReady: boolean
  profileError: string
}

export const AuthContext = createContext<AuthContextValue | null>(null)
