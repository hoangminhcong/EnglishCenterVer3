import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import type { PublicCenterInfoDto } from '@english-center/contracts'

export default function FooterContact({ info }: { info: PublicCenterInfoDto }) {
  const { hotline, hotlineHref, email, address, workingHours } = info

  return (
    <div className="@container space-y-3">
      {hotlineHref && (
        <a href={hotlineHref} className="ec-footer-panel group flex items-center gap-2 px-3 py-3 @min-[18rem]:gap-3 @min-[18rem]:px-3.5">
          <span className="ec-footer-icon group-hover:bg-[var(--ec-orange)] group-hover:text-white">
            <Phone className="size-4" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-sky-900">Hotline tư vấn</span>
            <strong className="text-lg font-extrabold tracking-wide">{hotline}</strong>
          </span>
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`} className="ec-footer-panel group flex items-center gap-2 px-3 py-3 font-medium @min-[18rem]:gap-3 @min-[18rem]:px-3.5">
          <span className="ec-footer-icon group-hover:bg-sky-500 group-hover:text-white">
            <Mail className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 wrap-anywhere text-[13px] @min-[18rem]:text-sm">{email}</span>
        </a>
      )}
      {address && (
        <p className="flex items-center gap-3 px-1 py-1.5">
          <MapPin className="size-4 shrink-0 text-sky-900" aria-hidden="true" />
          {address}
        </p>
      )}
      {workingHours.length > 0 && (
        <div className="ec-footer-panel space-y-2 p-4">
          <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide">
            <Clock className="size-4 shrink-0 text-sky-800" aria-hidden="true" />
            Thời gian làm việc
          </h3>
          {workingHours.map(({ label, hours }) => {
            const title = workingHours.length === 1 && label.trim() === 'Sáng' ? 'Mở cửa' : label
            const [time, ...notes] = hours.split(' · ')
            return (
              <p key={label} className="text-[13px] leading-relaxed">
                {title && <strong>{title}: </strong>}
                {time}
                {notes.length > 0 && (
                  <span className="block @min-[21rem]:inline">
                    <span className="hidden @min-[21rem]:inline"> · </span>
                    {notes.join(' · ')}
                  </span>
                )}
              </p>
            )
          })}
        </div>
      )}
    </div>
  )
}
