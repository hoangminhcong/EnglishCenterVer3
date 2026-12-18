import { useState, type ReactNode } from 'react'
import type { CourseDetails, CoursePicture } from '@english-center/contracts'
import { field } from '@/shared/workflow'

function paragraphs(label: string, name: string, value?: string[], required = false) {
  return (
    <label className="wf-field wf-wide">
      {label}{required && ' *'}
      <textarea name={name} defaultValue={value?.join('\n')} required={required} maxLength={required ? 5000 : undefined} />
    </label>
  )
}

function image(label: string, name: string, value?: string) {
  return (
    <div className="wf-wide wf-grid course-form upload-field">
      {field(label, name, value, 'text', false, { maxLength: 2048, placeholder: 'Dán đường dẫn hoặc chọn ảnh' })}
      <label className="wf-field">
        Tải ảnh lên
        <input type="file" data-image-for={name} accept="image/png,image/jpeg,image/webp,image/gif" />
      </label>
    </div>
  )
}

function Items<T>({ name, label, items, children }: {
  name: string
  label: string
  items?: T[]
  children: (prefix: string, item?: T) => ReactNode
}) {
  // Giữ tên trường và phần tử DOM ổn định khi di chuyển các dòng chưa lưu.
  const [rows, setRows] = useState<{ id: string; item?: T }[]>(() =>
    (items ?? []).map((item, index) => ({
      id: item && typeof item === 'object' && 'id' in item ? String(item.id) : String(index),
      item,
    })),
  )
  function move(index: number, offset: number) {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    next.splice(index + offset, 0, row)
    setRows(next)
  }
  return (
    <div className="wf-wide course-detail-list">
      {rows.map(({ id, item }, index) => (
        <div className="wf-grid course-form course-detail-item" key={id}>
          <input type="hidden" name={name} value={id} />
          <div className="wf-wide wf-buttons">
            <strong>{label} {index + 1}</strong>
            <button type="button" disabled={!index} onClick={() => move(index, -1)} aria-label={'Đưa lên ' + label}>↑</button>
            <button type="button" disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label={'Đưa xuống ' + label}>↓</button>
            <button type="button" onClick={() => setRows(rows.filter((r) => r.id !== id))}>Gỡ</button>
          </div>
          {children(name + '.' + id + '.', item)}
        </div>
      ))}
      <button type="button" disabled={rows.length >= 100}
        onClick={() => setRows([...rows, { id: crypto.randomUUID() }])}>
        + Thêm {label.toLowerCase()}
      </button>
    </div>
  )
}

function picture(prefix: string, item?: CoursePicture) {
  return (
    <>
      {image('Ảnh *', prefix + 'src', item?.src)}
      {field('Mô tả ảnh', prefix + 'alt', item?.alt, 'text', false, { maxLength: 500 })}
      {field('Chú thích', prefix + 'caption', item?.caption, 'text', false, { maxLength: 500 })}
    </>
  )
}

function heading(name: string, value?: string, placeholder?: string) {
  return (
    <div className="wf-wide">
      {field('Tiêu đề', name, value, 'text', false, { maxLength: 180, placeholder })}
    </div>
  )
}

export function CourseDetailsEditor({ details = {} }: { details?: CourseDetails }) {
  const { introduction, benefits, expectedOutcomes, teachingMethod } = details
  const media = expectedOutcomes?.media
  return (
    <div className="course-detail-list">
      <p>Chọn mục để chỉnh sửa. Mục chưa có nội dung sẽ được ẩn trên trang công khai.</p>
      <details open>
        <summary>Ảnh bìa và giới thiệu</summary>
        <div className="wf-grid course-form">
          {image('Ảnh bìa (mặc định dùng ảnh đại diện)', 'bannerImage', details.bannerImage)}
          {heading('introHeading', introduction?.heading, 'Giới thiệu khóa học')}
          {paragraphs('Giới thiệu (mỗi dòng một đoạn)', 'introText', introduction?.paragraphs)}
          <p className="wf-wide">Nếu chưa soạn phần giới thiệu, trang sẽ dùng mô tả chi tiết trong thông tin chung.</p>
          <Items name="bullets" label="Ý giới thiệu" items={introduction?.bullets}>
            {(prefix, item) => (
              <>
                {field('Phần in đậm', prefix + 'lead', item?.lead, 'text', false, { maxLength: 500 })}
                {paragraphs('Nội dung', prefix + 'text', [item?.text ?? ''], true)}
              </>
            )}
          </Items>
          <Items name="images" label="Ảnh giới thiệu" items={introduction?.images}>{picture}</Items>
        </div>
      </details>
      <details>
        <summary>Lợi ích của học viên</summary>
        <div className="wf-grid course-form">
          {heading('benefitsHeading', benefits?.heading, 'Lợi ích của học viên')}
          <Items name="benefits" label="Lợi ích" items={benefits?.items}>
            {(prefix, item) => (
              <>
                {field('Tên lợi ích', prefix + 'title', item?.title, 'text', true, { maxLength: 180 })}
                {paragraphs('Mô tả', prefix + 'description', [item?.description ?? ''], true)}
              </>
            )}
          </Items>
          {image('Ảnh minh họa', 'benefitsImage', benefits?.image)}
          {field('Mô tả ảnh', 'benefitsAlt', benefits?.imageAlt, 'text', false, { maxLength: 500 })}
        </div>
      </details>
      <details>
        <summary>Đầu ra kỳ vọng và video</summary>
        <div className="wf-grid course-form">
          {heading('outcomesHeading', expectedOutcomes?.heading, 'Đầu ra kỳ vọng của khóa')}
          {paragraphs('Đầu ra kỳ vọng (mỗi dòng một ý)', 'outcomes', expectedOutcomes?.items)}
          {image('Ảnh xem trước video', 'videoThumbnail', media?.thumbnailUrl)}
          <div className="wf-wide">
            {field('Liên kết YouTube, Vimeo (player), MP4 hoặc WebM', 'videoUrl', media?.videoUrl, 'text', false, { maxLength: 2048 })}
          </div>
          {field('Tên video', 'videoTitle', media?.title, 'text', false, { maxLength: 180 })}
          {field('Thời lượng video', 'videoDuration', media?.durationLabel, 'text', false, { maxLength: 80, placeholder: '03:20' })}
        </div>
      </details>
      <details>
        <summary>Phương pháp giảng dạy</summary>
        <div className="wf-grid course-form">
          {heading('methodHeading', teachingMethod?.heading, 'Phương pháp giảng dạy')}
          {paragraphs('Phương pháp (mỗi dòng một đoạn)', 'methodText', teachingMethod?.paragraphs)}
          {paragraphs('Điểm nổi bật (mỗi dòng một ý)', 'methodHighlights', teachingMethod?.highlights)}
        </div>
      </details>
      <details>
        <summary>Nội dung chương trình học</summary>
        <Items name="curriculum" label="Chặng" items={details.curriculum}>
          {(prefix, item) => (
            <>
              {field('Tên chặng', prefix + 'title', item?.title, 'text', true, { maxLength: 180 })}
              {field('Các buổi học', prefix + 'sessions', item?.sessions, 'text', false, { maxLength: 80, placeholder: 'Buổi 1–5' })}
              {paragraphs('Chủ đề (mỗi dòng một ý)', prefix + 'topics', item?.topics)}
            </>
          )}
        </Items>
      </details>
      <details>
        <summary>Hình ảnh lớp học và học viên</summary>
        <Items name="gallery" label="Ảnh lớp học" items={details.gallery}>{picture}</Items>
      </details>
      <details>
        <summary>Cảm nhận học viên</summary>
        <Items name="testimonials" label="Cảm nhận" items={details.testimonials}>
          {(prefix, item) => (
            <>
              {field('Họ tên học viên', prefix + 'studentName', item?.studentName, 'text', true, { maxLength: 180 })}
              {field('Điểm số', prefix + 'score', item?.score, 'text', true, { maxLength: 80 })}
              {field('Trường học hoặc nơi làm việc', prefix + 'schoolOrWork', item?.schoolOrWork, 'text', false, { maxLength: 180 })}
              {paragraphs('Cảm nhận', prefix + 'comment', [item?.comment ?? ''], true)}
            </>
          )}
        </Items>
      </details>
      <details>
        <summary>Câu hỏi thường gặp</summary>
        <Items name="faqs" label="Câu hỏi" items={details.faqs}>
          {(prefix, item) => (
            <>
              <div className="wf-wide">
                {field('Câu hỏi', prefix + 'question', item?.question, 'text', true, { maxLength: 500 })}
              </div>
              {paragraphs('Trả lời', prefix + 'answer', [item?.answer ?? ''], true)}
            </>
          )}
        </Items>
      </details>
    </div>
  )
}
