import { useRef, useState } from 'react'
import { Award, BookOpen, Headphones, X, ZoomIn } from 'lucide-react'
import styles from './AchievementCard.module.css'

interface Result {
  displayStudentName: string
  totalScore: number
  certificateImageUrl?: string
  examYear?: number
  courseName?: string
  listeningScore?: number
  readingScore?: number
  shareQuote?: string
}

export default function AchievementCard({ item, reference = false }: { item: Result; reference?: boolean }) {
  const {
    displayStudentName, totalScore, certificateImageUrl, examYear,
    courseName, listeningScore, readingScore, shareQuote,
  } = item
  const dialog = useRef<HTMLDialogElement>(null)
  const [failedSrc, setFailedSrc] = useState<string>()
  const alt = `Phiếu điểm TOEIC của ${displayStudentName}, ${totalScore} điểm`
  const source = reference ? 'Phiếu điểm tham khảo' : examYear ? `Năm ${examYear}` : undefined

  return (
    <li className={`ec-reading-font ${styles.card}`}>
      {certificateImageUrl && certificateImageUrl !== failedSrc && (
        <>
          <button type="button" aria-label={`Phóng to ${alt}`} aria-haspopup="dialog"
            className={styles.certificate}
            onClick={() => dialog.current?.showModal()}>
            <img src={certificateImageUrl} alt="" loading="lazy" className={styles.thumbnail}
              onError={() => setFailedSrc(certificateImageUrl)} />
            <span className={styles.zoom}>
              <ZoomIn size={18} aria-hidden="true" />
            </span>
          </button>
          <dialog ref={dialog} aria-label={alt}
            className={`${styles.preview} rounded-2xl bg-white p-3`}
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
      <div className={styles.details}>
        {(totalScore >= 900 || source) && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
            {totalScore >= 900 && (
              <span className={styles.honor}>
                <Award size={14} aria-hidden="true" /> 900+ TOEIC
              </span>
            )}
            {source && <span className="font-medium text-slate-600">{source}</span>}
          </div>
        )}
        <h2 className="text-lg leading-snug font-extrabold wrap-break-word text-[#163656] sm:text-xl">{displayStudentName}</h2>
        {courseName && <p className="text-sm font-semibold wrap-break-word text-[#1F6399]">{courseName}</p>}
        {shareQuote && <blockquote className={styles.quote}>{shareQuote}</blockquote>}
        <dl className={styles.scores}>
          <div className={styles.total}>
            <dt>Tổng điểm TOEIC</dt>
            <dd><strong>{totalScore}</strong> <span>/ 990</span></dd>
          </div>
          {listeningScore != null && (
            <div className={styles.listening}>
              <dt><Headphones size={13} aria-hidden="true" /> Listening</dt>
              <dd>{listeningScore}</dd>
            </div>
          )}
          {readingScore != null && (
            <div className={styles.reading}>
              <dt><BookOpen size={13} aria-hidden="true" /> Reading</dt>
              <dd>{readingScore}</dd>
            </div>
          )}
        </dl>
      </div>
    </li>
  )
}
