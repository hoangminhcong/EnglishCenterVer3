import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const certificates = [
  { total: 930, listening: 495, reading: 435 },
  { total: 940, listening: 495, reading: 445 },
  { total: 875, listening: 475, reading: 400 },
  { total: 800, listening: 455, reading: 345 },
  { total: 735, listening: 435, reading: 300 },
]

const controlClass = 'grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/40 text-white hover:bg-white/15 active:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'

export default function CertificateGallery() {
  const [index, setIndex] = useState(0)
  const { total, listening, reading } = certificates[index]
  const move = (step: number) => setIndex(current => (current + step + certificates.length) % certificates.length)

  return (
    <figure className="relative mx-auto w-full max-w-[31rem] min-w-0">
      <div className="relative isolate mx-2 mt-2">
        <div aria-hidden="true" className="absolute inset-0 -z-10 -rotate-2 rounded-md border border-white/40 bg-[#88adc5]" />
        <div className="rounded-md bg-[#f8f6ef] p-2 shadow-xl sm:p-2.5">
          <img
            src={`/images/certificates/toeic-${total}.webp`}
            alt={`Phiếu điểm TOEIC ${total} điểm, Listening ${listening}, Reading ${reading}`}
            className="aspect-[1.88] w-full rounded-sm bg-[#ece9e1] object-contain"
          />
        </div>
      </div>
      <figcaption className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-1.5">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-xs font-medium text-sky-100">Phiếu điểm tham khảo</p>
          <p className="mt-0.5 font-bold text-white">TOEIC {total} điểm</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Phiếu điểm trước" className={controlClass} onClick={() => move(-1)}>
            <ChevronLeft size={19} aria-hidden="true" />
          </button>
          <span className="text-sm font-semibold tabular-nums text-sky-100" aria-label={`Ảnh ${index + 1} trên ${certificates.length}`}>
            {index + 1} / {certificates.length}
          </span>
          <button type="button" aria-label="Phiếu điểm tiếp theo" className={controlClass} onClick={() => move(1)}>
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </div>
      </figcaption>
    </figure>
  )
}
