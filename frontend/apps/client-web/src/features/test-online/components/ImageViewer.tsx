import { useEffect, useState } from 'react'
import { Image as ImageIcon, ZoomIn, X } from 'lucide-react'

interface ImageViewerProps {
  src: string
  alt?: string
  caption?: string
  compact?: boolean
  fullHeight?: boolean
}

/**
 * Hiển thị hình ảnh câu hỏi / phương án trả lời giữ đúng tỷ lệ (không làm méo ảnh)
 * và hỗ trợ phóng to (Zoom Lightbox) khi học viên muốn quan sát chi tiết tranh TOEIC Part 1 / biểu đồ Part 3-4.
 */
export default function ImageViewer({
  src,
  alt = 'Hình minh họa câu hỏi',
  caption,
  fullHeight = false,
  compact = false,
}: ImageViewerProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const failed = !src || failedSrc === src

  useEffect(() => {
    if (!zoomed) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [zoomed])

  if (failed) {
    return (
      <div className="flex aspect-video w-full shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-[#DCEAF3] bg-[#EAF6FD] p-4 text-[#2878B8]">
        <ImageIcon className="h-8 w-8" />
        <span className="text-xs font-semibold">{alt}</span>
      </div>
    )
  }

  return (
    <>
      <figure className="w-full min-w-0 shrink-0 rounded-xl border border-[#DCEAF3] bg-[#F5FAFE] p-1.5">
        <img
          src={src}
          alt={alt}
          onError={() => setFailedSrc(src)}
          className={`block h-auto w-full object-contain ${compact ? 'max-h-40' : fullHeight ? '' : 'max-h-[380px] lg:max-h-[min(380px,50dvh)]'}`}
        />
        {!compact && (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="Phóng to hình ảnh"
            className="ml-auto flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#2878B8] hover:bg-[#EAF6FD]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            Phóng to
          </button>
        )}

        {caption && (
          <figcaption className="border-t border-[#DCEAF3] bg-white px-3 py-2 text-center text-xs text-[#718096]">
            {caption}
          </figcaption>
        )}
      </figure>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomed(false)
          }}
        >
          <div className="max-w-full rounded-2xl bg-white p-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setZoomed(false)}
              aria-label="Đóng ảnh phóng to"
              className="mb-1 ml-auto flex rounded-full p-2 text-slate-700 transition hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            <img src={src} alt={alt} className="max-h-[calc(100dvh-5.5rem)] w-auto max-w-full object-contain" />
          </div>
        </div>
      )}
    </>
  )
}
