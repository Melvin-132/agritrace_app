import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { demoLots } from './demoLots'
import { LotsContext } from './LotsContext'
import type { AgriculturalLot, NewLotInput, TraceEvent } from './types'
import { readLocalProfile } from '../account/profile'
import {
  addSharedEvent,
  cloudApiEnabled,
  createSharedLot,
  dispatchSharedLot,
  fetchLotPermissions,
  fetchSharedLots,
  receiveSharedLot,
  saveSharedLots,
} from './api'
import { createUuid } from '../shared/uuid'

const STORAGE_KEY = 'agritrace.demo.lots.v1'

function isLotList(value: unknown): value is AgriculturalLot[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        'id' in item &&
        typeof item.id === 'string' &&
        'product' in item &&
        typeof item.product === 'string' &&
        'events' in item &&
        Array.isArray(item.events),
    )
  )
}

function loadInitialLots(): AgriculturalLot[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) return demoLots
    const parsed: unknown = JSON.parse(saved)
    if (isLotList(parsed)) return parsed
    console.warn('Le jeu de données local AgriTrace est invalide ; chargement de la démonstration.')
  } catch (error) {
    console.error('Impossible de lire les données locales AgriTrace.', error)
  }

  return demoLots
}

export function LotsProvider({ children }: { children: ReactNode }) {
  const [lots, setLots] = useState<AgriculturalLot[]>(() => cloudApiEnabled ? [] : loadInitialLots())
  const lotsRef = useRef(lots)
  const refreshInFlight = useRef(false)
  const [persistenceError, setPersistenceError] = useState('')

  const refreshLots = useCallback(async () => {
    if (refreshInFlight.current) return
    refreshInFlight.current = true
    try {
      const sharedLots = await fetchSharedLots()
      lotsRef.current = sharedLots
      setLots(sharedLots)
      setPersistenceError('')
      if (!cloudApiEnabled) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sharedLots))
    } catch (error: unknown) {
      console.error('Impossible de charger les lots du serveur AgriTrace.', error)
      setPersistenceError(error instanceof Error ? error.message : 'Impossible de joindre le serveur AgriTrace.')
    } finally {
      refreshInFlight.current = false
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(refreshLots)
    if (!cloudApiEnabled) return

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshLots()
    }
    const interval = window.setInterval(refreshWhenVisible, 15_000)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [refreshLots])

  const commitLots = useCallback(async (nextLots: AgriculturalLot[]) => {
    try {
      if (cloudApiEnabled) throw new Error('La sauvegarde complète des lots est désactivée sur l’API publique.')
      await saveSharedLots(nextLots)
      lotsRef.current = nextLots
      setLots(nextLots)
      if (!cloudApiEnabled) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextLots))
      setPersistenceError('')
      return true
    } catch (error) {
      console.error('Impossible de sauvegarder et ancrer les lots AgriTrace.', error)
      setPersistenceError(error instanceof Error ? error.message : 'Les modifications n’ont pas été enregistrées.')
      return false
    }
  }, [])

  const addLot = useCallback(async (input: NewLotInput) => {
    if (cloudApiEnabled) {
      const lot = await createSharedLot(input)
      const nextLots = [lot, ...lotsRef.current.filter((item) => item.id !== lot.id)]
      lotsRef.current = nextLots
      setLots(nextLots)
      return lot
    }
    const { firstStep, firstNote, ...lotInput } = input
    const profile = readLocalProfile()
    const lot: AgriculturalLot = {
      ...lotInput,
      id: `AG-${new Date().getFullYear().toString().slice(-2)}-${createUuid().slice(0, 6).toUpperCase()}`,
      status: 'À collecter',
      createdAt: new Date().toISOString(),
      events: [
        {
          id: createUuid(),
          type: firstStep,
          actor: profile?.name || input.producer,
          role: profile?.actorType || 'Producteur',
          location: `${input.region}, ${input.country}`,
          date: new Date().toISOString(),
          note: firstNote || 'Lot créé dans le prototype. Les informations sont déclaratives.',
          quantity: `${input.quantity} ${input.unit}`,
        },
      ],
    }

    if (!await commitLots([lot, ...lotsRef.current])) {
      throw new Error('Le lot n’a pas été enregistré ni ancré. Vérifie les services AgriTrace.')
    }
    return lot
  }, [commitLots])

  const addEvent = useCallback(async (lotId: string, event: Omit<TraceEvent, 'id'>) => {
    const currentLots = lotsRef.current
    if (!currentLots.some((lot) => lot.id === lotId)) return false

    if (cloudApiEnabled) {
      try {
        const updated = await addSharedEvent(lotId, event)
        const nextLots = currentLots.map((lot) => lot.id === lotId ? updated : lot)
        lotsRef.current = nextLots
        setLots(nextLots)
        setPersistenceError('')
        return true
      } catch (error) {
        console.error('Impossible d’ajouter une étape au lot.', error)
        setPersistenceError(error instanceof Error ? error.message : 'L’étape n’a pas été enregistrée.')
        return false
      }
    }
    return commitLots(
      currentLots.map((lot) =>
        lot.id === lotId
          ? { ...lot, events: [...lot.events, { ...event, id: createUuid() }] }
          : lot,
      ),
    )
  }, [commitLots])

  const updateLot = useCallback(async (lotId: string, updates: Partial<AgriculturalLot>) => {
    if (cloudApiEnabled) {
      setPersistenceError('Cette modification est indisponible sur le parcours public sécurisé.')
      return false
    }
    const currentLots = lotsRef.current
    if (!currentLots.some((lot) => lot.id === lotId)) return false
    return commitLots(currentLots.map((lot) => lot.id === lotId ? { ...lot, ...updates } : lot))
  }, [commitLots])

  const dispatchLot = useCallback(async (lotId: string, details: { recipientEmail: string; location: string; nextDestination: string; note: string }) => {
    if (!cloudApiEnabled) {
      setPersistenceError('L’assignation sécurisée d’un destinataire nécessite l’API publique.')
      return false
    }
    try {
      const updated = await dispatchSharedLot(lotId, details)
      const nextLots = lotsRef.current.map((lot) => lot.id === lotId ? updated : lot)
      lotsRef.current = nextLots
      setLots(nextLots)
      setPersistenceError('')
      return true
    } catch (error) {
      console.error('Impossible d’expédier le lot au destinataire désigné.', error)
      setPersistenceError(error instanceof Error ? error.message : 'L’expédition n’a pas été enregistrée.')
      return false
    }
  }, [])

  const receiveLot = useCallback(async (lotId: string, details: { receivedQuantity: number; location: string; note: string }) => {
    if (!cloudApiEnabled) {
      setPersistenceError('L’accusé de réception sécurisé nécessite l’API publique.')
      return false
    }
    try {
      const updated = await receiveSharedLot(lotId, details)
      const nextLots = lotsRef.current.map((lot) => lot.id === lotId ? updated : lot)
      lotsRef.current = nextLots
      setLots(nextLots)
      setPersistenceError('')
      return true
    } catch (error) {
      console.error('Impossible d’enregistrer la réception du lot.', error)
      setPersistenceError(error instanceof Error ? error.message : 'La réception n’a pas été enregistrée.')
      return false
    }
  }, [])

  const getLotPermissions = useCallback((lotId: string) => fetchLotPermissions(lotId), [])

  const value = useMemo(
    () => ({ lots, persistenceError, refreshLots, addLot, addEvent, updateLot, dispatchLot, receiveLot, getLotPermissions, cloudApiEnabled }),
    [lots, persistenceError, refreshLots, addLot, addEvent, updateLot, dispatchLot, receiveLot, getLotPermissions],
  )

  return <LotsContext.Provider value={value}>{children}</LotsContext.Provider>
}
