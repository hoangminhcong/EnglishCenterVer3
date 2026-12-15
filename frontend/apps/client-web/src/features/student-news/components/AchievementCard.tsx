import { useRef, useState } from 'react'
import { Award, X, ZoomIn } from 'lucide-react'
import styles from './AchievementCard.module.css'

interface Result {
  displayStudentName: string
  totalScore: number
  certificateImageUrl?: string
  examYear?: number
}

export default function AchievementCard({ item, reference = false }: { item: Result; reference?: boolean }) {
  const { displayStudentName, totalScore, certificateImageUrl } = item
  const dialog = useRef<HTMLDialogElement>(null)
  const [failedSrc, setFailedSrc] = useState<string>()
  const alt = `Phiếu điểm TOEIC của ${displayStudentName}, ${totalScore} điểm`

  return (
    <li className="ec-reading-font flex flex-col gap-5 rounded-xl border border-[#DCEAF3] bg-white p-4 shadow-sm transition hover:shadow-md md:flex-row md:items-center">
      {certificateImageUrl && certificateImageUrl !== failedSrc && (
        <>
          <button type="button" aria-label={`Phóng to ${alt}`} aria-haspopup="dialog"
            className="group relative w-full shrink-0 cursor-zoom-in overflow-hidden rounded-lg md:w-[42%]"
            onClick={() => dialog.current?.showModal()}>
            <img src={certificateImageUrl} alt={alt} loading="lazy"
              className={`${styles.thumbnail} w-full object-contain`}
              onError={() => setFailedSrc(certificateImageUrl)} />
            <span className={`${styles.zoom} rounded-full bg-white p-1.5 shadow-sm transition group-hover:bg-[#EAF6FD]`}>
              <ZoomIn size={17} aria-hidden="true" />
            </span>
          </button>
          <dialog ref={dialog} aria-label={alt}
            className={`${styles.preview} rounded-xl bg-white p-3`}
            onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}>
            <div className="mb-2 flex items-center justify-between gap-4 pl-1">
              <p className="font-bold">{displayStudentName} · {totalScore} điểm TOEIC</p>
              <button type="button" aria-label="Đóng phiếu điểm" onClick={() => dialog.current?.close()}
                className="cursor-pointer rounded-full p-2 hover:bg-sky-50">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <img src={certificateImageUrl} alt={alt} loading="lazy" className="max-w-full object-contain" />
          </dialog>
        </>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Award size={16} className="text-[#2878B8]" aria-hidden="true" />
          {reference ? 'Phiếu điểm tham khảo' : `Năm ${item.examYear}`}
        </p>
        <h2 className="mt-2 text-xl font-bold wrap-break-word text-[#1E293B]">{displayStudentName}</h2>
        <p className="mt-2 flex items-baseline gap-2 text-sm font-medium text-slate-600">
          <strong className={styles.score}>{totalScore}</strong>
          điểm TOEIC
        </p>
      </div>
    </li>
  )
}
