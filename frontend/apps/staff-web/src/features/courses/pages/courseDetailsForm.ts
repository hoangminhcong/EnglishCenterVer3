import type { CourseDetails } from '@english-center/contracts'
import { toSafeEmbedUrl, toSafeVideoFileUrl } from '@english-center/utils'
import { uploadMedia } from '@/features/content/api/mediaApi'

export async function readCourseDetails(form: HTMLFormElement): Promise<CourseDetails> {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name) ?? '').trim()
  const lines = (name: string) => text(name).split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const items = <T>(name: string, read: (prefix: string, id: string) => T) =>
    data.getAll(name).map(String).map((id) => read(name + '.' + id + '.', id))

  const videoUrl = text('videoUrl')
  if (videoUrl && !toSafeEmbedUrl(videoUrl) && !toSafeVideoFileUrl(videoUrl)) {
    throw new Error('Kiểm tra liên kết video. Hỗ trợ YouTube, Vimeo (player), MP4 và WebM.')
  }
  for (const input of Array.from(form.querySelectorAll<HTMLInputElement>('input[data-image-for]'))) {
    const file = input.files?.[0]
    const name = input.dataset.imageFor!
    const url = form.elements.namedItem(name)
    if (!file || !(url instanceof HTMLInputElement)) continue
    // Khi lưu lại sau lỗi, dùng đường dẫn đã tải lên thay vì gửi lại cùng tệp.
    url.value = (await uploadMedia(file, 'COURSE')).url
    input.value = ''
    data.set(name, url.value)
  }

  function picture(prefix: string) {
    const src = text(prefix + 'src')
    if (!src) throw new Error('Hãy chọn ảnh hoặc gỡ dòng ảnh còn trống trong trang chi tiết.')
    return { src, alt: text(prefix + 'alt'), caption: text(prefix + 'caption') }
  }

  const paragraphs = lines('introText')
  const bullets = items('bullets', (p, id) => ({ id, lead: text(p + 'lead'), text: text(p + 'text') }))
  const images = items('images', picture)
  const benefits = items('benefits', (p, id) => ({
    id, title: text(p + 'title'), description: text(p + 'description'),
  }))
  const outcomes = lines('outcomes')
  const method = lines('methodText')
  const highlights = lines('methodHighlights')
  if (!paragraphs.length && !bullets.length && (images.length || text('introHeading'))) {
    throw new Error('Hãy nhập đoạn văn hoặc thêm ý cho phần giới thiệu.')
  }
  if (!benefits.length && (text('benefitsHeading') || text('benefitsImage') || text('benefitsAlt'))) {
    throw new Error('Hãy thêm lợi ích hoặc xóa tiêu đề và ảnh của mục này để ẩn.')
  }
  if (!outcomes.length && (text('outcomesHeading') || videoUrl || text('videoThumbnail') || text('videoTitle') || text('videoDuration'))) {
    throw new Error('Hãy nhập đầu ra kỳ vọng hoặc xóa tiêu đề và thông tin video để ẩn.')
  }
  if (!method.length && (text('methodHeading') || highlights.length)) {
    throw new Error('Hãy nhập nội dung phương pháp giảng dạy hoặc xóa các trường của mục này để ẩn.')
  }

  return {
    bannerImage: text('bannerImage'),
    introduction: paragraphs.length || bullets.length
      ? { heading: text('introHeading'), paragraphs, bullets, images } : undefined,
    benefits: benefits.length ? {
      heading: text('benefitsHeading'), image: text('benefitsImage'),
      imageAlt: text('benefitsAlt'), items: benefits,
    } : undefined,
    expectedOutcomes: outcomes.length ? {
      heading: text('outcomesHeading'), items: outcomes,
      media: {
        thumbnailUrl: text('videoThumbnail'), videoUrl,
        title: text('videoTitle'), durationLabel: text('videoDuration'),
      },
    } : undefined,
    teachingMethod: method.length
      ? { heading: text('methodHeading'), paragraphs: method, highlights } : undefined,
    curriculum: items('curriculum', (p, id) => ({
      id, title: text(p + 'title'), sessions: text(p + 'sessions'), topics: lines(p + 'topics'),
    })),
    gallery: items('gallery', picture),
    testimonials: items('testimonials', (p, id) => ({
      id, studentName: text(p + 'studentName'), schoolOrWork: text(p + 'schoolOrWork'),
      score: text(p + 'score'), comment: text(p + 'comment'),
    })),
    faqs: items('faqs', (p, id) => ({ id, question: text(p + 'question'), answer: text(p + 'answer') })),
  }
}
