export type ConsultationStatus = 'pending' | 'contacted' | 'enrolled' | 'closed'

export interface CreateConsultationRequest {
  fullName: string
  phone: string
  email?: string
  facebook?: string
  school?: string
  purpose?: string
  currentLevel?: string
  targetGoal?: string
  courseId?: string
  courseName: string
  branchId?: string
  branchName?: string
  preferredTime?: string
  note?: string
}

export interface ConsultationRecord extends CreateConsultationRequest {
  id: string
  status: ConsultationStatus
  createdAt: string
}
