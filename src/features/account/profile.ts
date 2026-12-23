export const actorTypes = [
  'Entreprise / coopérative',
  'Ferme agricole',
  'Collecteur',
  'Transporteur',
  'Transformateur',
  'Client / distributeur',
  'Utilisateur individuel',
] as const

export type ActorType = (typeof actorTypes)[number]

export type LocalProfile = {
  name: string
  actorType: ActorType
  email: string
}

const STORAGE_KEY = 'agritrace.session'

function isActorType(value: string): value is ActorType {
  return actorTypes.includes(value as ActorType)
}

export function readLocalProfile(): LocalProfile | null {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null')
    if (typeof saved !== 'object' || saved === null) return null
    if (
      !('name' in saved) ||
      typeof saved.name !== 'string' ||
      !('email' in saved) ||
      typeof saved.email !== 'string' ||
      !('actorType' in saved) ||
      typeof saved.actorType !== 'string' ||
      !isActorType(saved.actorType)
    ) {
      console.warn('Le profil local AgriTrace est incomplet ou invalide.')
      return null
    }
    return { name: saved.name, email: saved.email, actorType: saved.actorType }
  } catch (error) {
    console.error('Impossible de lire le profil local AgriTrace.', error)
    return null
  }
}
