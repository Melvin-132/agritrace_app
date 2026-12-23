import { useContext } from 'react'
import { LotsContext } from './LotsContext'

export function useLots() {
  const context = useContext(LotsContext)
  if (!context) throw new Error('useLots doit être utilisé dans LotsProvider.')
  return context
}
