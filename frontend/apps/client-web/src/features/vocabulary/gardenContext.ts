import { createContext, useContext } from 'react'
import type { createGardenRepository } from './gardenRepository'

export const GardenContext = createContext<ReturnType<typeof createGardenRepository> | null>(null)

export function useGarden() {
  const garden = useContext(GardenContext)
  if (!garden) throw new Error('Hãy mở Vườn Từ từ cổng học viên.')
  return garden
}
