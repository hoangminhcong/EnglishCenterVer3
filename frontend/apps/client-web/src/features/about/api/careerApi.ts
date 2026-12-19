import { publishedNews } from './newsApi'
import type { JobPost } from '@/features/about/types'
import {
  formatDate,
  getTodayIsoInVietnam,
  isIsoDateExpiredInVietnam,
} from '@/utils/format'

async function readJobs(): Promise<JobPost[]> {
  const posts = await publishedNews()
  return posts.filter(post => post.category === 'Tuyển dụng').map(post => ({
    id: post.id, title: post.title, excerpt: post.excerpt, position: post.title, image: post.thumbnailUrl,
    salary: '', location: '', deadline: '', status: 'published',
    description: (post.blocks ?? []).flatMap(block =>
      block.type === 'list' ? block.items : 'text' in block ? [block.text] : []),
    requirements: [], benefits: [],
  }))
}

export function formatJobDeadlineLabel(deadline?: string | null): string {
  const trimmed = deadline?.trim() ?? ''
  if (!trimmed) return 'Liên hệ trung tâm'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 'Đang cập nhật'
  return formatDate(trimmed)
}

function normalizeJobForDisplay(job: JobPost, todayInVietnam: string): JobPost {
  const isExpired = isIsoDateExpiredInVietnam(job.deadline, todayInVietnam)
  const effectiveStatus =
    job.status === 'closed' || isExpired ? 'closed' : (job.status ?? 'published')

  return {
    ...job,
    status: effectiveStatus,
  }
}

export const careerApi = {
  async getPublicJobs(): Promise<JobPost[]> {
    const todayInVietnam = getTodayIsoInVietnam()


    return (await readJobs())
      .map((job) => normalizeJobForDisplay(job, todayInVietnam))
  },

  async getPublicJobById(id: string): Promise<JobPost | null> {
    const todayInVietnam = getTodayIsoInVietnam()


    const found = (await readJobs()).find(j => j.id === id)
    return found ? normalizeJobForDisplay(found, todayInVietnam) : null
  },
}
