import { buildSeedAchievements, type ManagedAchievementRecord } from '@english-center/contracts'

const seedRecords = buildSeedAchievements()
const stockPhotos = new Set(seedRecords.map(r => r.certificateImageUrl).filter(url => url.startsWith('https://images.unsplash.com/')))

export function getPublishedAchievements() {
  const stored = localStorage.getItem('ec_staff_mock_achievements_v6')
  const records: ManagedAchievementRecord[] = stored ? JSON.parse(stored) : seedRecords
  return records.filter((r) => r.status === 'published' && r.publicConsentGranted !== false).map((r) => {
    const name = r.studentFullName.trim().split(/\s+/)
    return {
      ...r,
      displayStudentName: r.anonymizeName ? name.map((word, i) => i ? word[0] + '.' : word).join(' ') : r.studentFullName,
      certificateImageUrl: stockPhotos.has(r.certificateImageUrl) ? undefined : r.certificateImageUrl,
    }
  })
}
