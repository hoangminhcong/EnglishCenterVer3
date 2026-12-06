import { mockDelay } from '@/services/api/mockUtils'
import { buildSeedNews, type ManagedNewsRecord } from '@english-center/contracts'
import type { NewsPost } from '@/features/about/types'

function publishedNews(): NewsPost[] {
  const stored = localStorage.getItem('ec_staff_mock_news_v6')
  const stories: ManagedNewsRecord[] = stored ? JSON.parse(stored) : buildSeedNews()
  return stories.filter((n) => n.status === 'published').map((n) => ({
    ...n, status: 'published', image: n.thumbnail, date: n.publishedDate, content: [],
  }))
}

export const newsApi = {
  async getPublicNews(): Promise<NewsPost[]> {

    await mockDelay()
    return publishedNews().sort((a, b) => b.date.localeCompare(a.date))
  },

  async getPublicNewsById(id: string): Promise<NewsPost | null> {

    await mockDelay(150)
    return publishedNews().find((p) => p.id === id) ?? null
  },
}
