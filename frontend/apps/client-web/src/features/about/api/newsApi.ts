import type { StructuredContentBlock } from '@english-center/contracts'
import { ApiClientError, publicApiClient } from '@/services/api/httpClient'
import type { NewsPost } from '@/features/about/types'

export interface NewsApiRecord {
  id: string
  slug: string
  title: string
  excerpt: string
  category: string
  thumbnailUrl: string
  blocks: StructuredContentBlock[]
  status: 'draft' | 'published' | 'archived'
  publishedDate: string
  authorName: string
  updatedAt: string
}

function mapNews(row: NewsApiRecord): NewsPost {
  return {
    id: row.id,
    title: row.title,
    excerpt: row.excerpt,
    blocks: row.blocks ?? [],
    content: [],
    category: row.category,
    date: row.publishedDate,
    image: row.thumbnailUrl,
    status: row.status,
  }
}

export async function publishedNews(): Promise<NewsApiRecord[]> {
  const rows = await publicApiClient.get<NewsApiRecord[]>('/public/news')
  return rows.filter(row => row.status === 'published')
}

export const newsApi = {
  async getPublicNews(): Promise<NewsPost[]> {
    const rows = await publishedNews()
    return rows.map(mapNews)
  },

  async getPublicNewsById(id: string): Promise<NewsPost | null> {
    try {
      const row = await publicApiClient.get<NewsApiRecord>(`/public/news/${encodeURIComponent(id)}`)
      return mapNews(row)
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 404) return null
      throw error
    }
  },
}
