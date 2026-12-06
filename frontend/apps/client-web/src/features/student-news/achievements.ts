import { buildSeedAchievements, type ManagedAchievementRecord } from '@english-center/contracts'

export function getPublishedAchievements() {
  const stored = localStorage.getItem('ec_staff_mock_achievements_v6')
  const records: ManagedAchievementRecord[] = stored ? JSON.parse(stored) : buildSeedAchievements()
  return records.filter((r) => r.status === 'published' && r.publicConsentGranted !== false).map((r) => {
    const name = r.studentFullName.trim().split(/\s+/)
    return { ...r, displayStudentName: r.anonymizeName ? name.map((word, i) => i ? word[0] + '.' : word).join(' ') : r.studentFullName }
  })
}
