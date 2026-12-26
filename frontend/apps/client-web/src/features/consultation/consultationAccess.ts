import { createContext, useContext } from 'react'

export const ConsultationAccess = createContext(false)

export function useCanRequestConsultation() {
  return useContext(ConsultationAccess)
}
