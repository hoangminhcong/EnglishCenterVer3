import { publishedNews } from '@/features/about/api/newsApi'
import { ARTICLE_CATEGORY_LABELS } from '@/features/articles/types'
import type { Article, ArticleCategory } from '@/features/articles/types'

interface ArticleQueryParams {
  category?: ArticleCategory
  categories?: ArticleCategory[]
  featured?: boolean
  limit?: number
}

async function readArticles(): Promise<Article[]> {
  const rows = await publishedNews()
  const categories = Object.keys(ARTICLE_CATEGORY_LABELS) as ArticleCategory[]
  return rows.flatMap(row => {
    const category = categories.find(key => row.category === key || ARTICLE_CATEGORY_LABELS[key] === row.category)
    if (!category) return []
    const blocks = row.blocks ?? []
    return [{
      id: row.id, title: row.title, slug: row.slug, category, thumbnail: row.thumbnailUrl,
      shortDescription: row.excerpt, author: row.authorName, publishedDate: row.publishedDate,
      status: 'published' as const, featured: false,
      contentBlocks: blocks.filter(block => block.type !== 'link'),
      attachments: blocks.flatMap(block => block.type === 'link'
        ? [{ id: block.id, name: block.label, url: block.href }] : []),
      createdAt: row.publishedDate, updatedAt: row.updatedAt,
    }]
  })
}

function applyPublicQuery(list: Article[], params?: ArticleQueryParams): Article[] {
  const filtered = list
    .filter((a) => {
      if (a.status !== 'published') return false
      if (params?.category && a.category !== params.category) return false
      if (
        params?.categories &&
        params.categories.length > 0 &&
        !params.categories.includes(a.category)
      ) {
        return false
      }
      if (params?.featured !== undefined && a.featured !== params.featured) return false
      return true
    })
    .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate))

  return params?.limit ? filtered.slice(0, params.limit) : filtered
}

export const articleApi = {
  /** Chỉ bài viết đã xuất bản (status = 'published'), mới nhất trước */
  async getPublicArticles(params?: ArticleQueryParams): Promise<Article[]> {

    return applyPublicQuery(await readArticles(), params)
  },

  async getPublicArticleBySlug(
    slug: string,
    expectedCategory?: ArticleCategory,
  ): Promise<Article | null> {
    const accept = (a: Article | null | undefined): Article | null =>
      a && a.status === 'published' && (!expectedCategory || a.category === expectedCategory)
        ? a
        : null


    return accept((await readArticles()).find((a) => a.slug === slug))
  },
}
