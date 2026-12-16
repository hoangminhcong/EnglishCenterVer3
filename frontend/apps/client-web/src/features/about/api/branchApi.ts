import { publicApiClient } from '@/services/api/httpClient'
import type { Branch } from '@/features/about/types'

export interface BranchQueryOptions {
  scope?: 'all-active' | 'map' | 'schedule'
}

interface BranchApiRecord {
  id: string
  code: string
  name: string
  shortLabel: string
  studyMode: 'Offline' | 'Online'
  city: string
  district: string
  address: string
  phone: string
  email: string
  workingHours: string
  lat: number | null
  lng: number | null
  imageUrl: string | null
  googleMapsUrl: string
  isActive: boolean
  showOnMap: boolean
  showInSchedule: boolean
  displayOrder: number
}

function mapBranch(row: BranchApiRecord): Branch {
  return {
    id: row.id,
    name: row.name,
    shortLabel: row.shortLabel,
    address: row.address,
    phone: row.phone,
    city: row.city,
    district: row.district,
    lat: row.lat ?? 0,
    lng: row.lng ?? 0,
    mapUrl: row.googleMapsUrl || undefined,
    image: row.imageUrl || undefined,
    studyMode: row.studyMode,
    isActive: row.isActive,
    showOnMap: row.showOnMap,
    showInSchedule: row.showInSchedule,
    displayOrder: row.displayOrder,
  }
}

export const branchApi = {
  /**
   * scope = 'map': cơ sở vật lý hiển thị ở trang Hệ thống cơ sở & Footer
   * scope = 'schedule': cơ sở/kênh học hiển thị trên Tab Lịch khai giảng
   */
  async getPublicBranches(options?: BranchQueryOptions): Promise<Branch[]> {
    const scope = options?.scope ?? 'all-active'
    const rows = await publicApiClient.get<BranchApiRecord[]>('/public/branches', { scope })
    return rows.map(mapBranch)
  },
}
