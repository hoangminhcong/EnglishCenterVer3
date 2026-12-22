import { Link } from 'react-router-dom'
import { ArrowRight, MapPin } from 'lucide-react'
import { useBranches } from '@/features/about/hooks/useAboutData'

export default function FooterAbout({ name, slogan }: { name?: string; slogan?: string }) {
  const { data } = useBranches({ scope: 'map' })
  const footerBranches = (data ?? []).slice(0, 5)

  return (
    <div className="min-w-0 sm:col-span-2 lg:col-span-1">
      <h2 className="ec-shadow-text text-2xl font-extrabold uppercase leading-tight tracking-tight text-white">
        <Link to="/" className="inline-block rounded-sm first-letter:font-black first-letter:text-[var(--ec-orange)]">{name}</Link>
      </h2>
      {slogan && <p className="mt-1 font-semibold italic">“{slogan}”</p>}

      {footerBranches.length > 0 && (
        <ul aria-label="Các cơ sở" className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {footerBranches.map((branch) => {
            const location = branch.lat && branch.lng ? `${branch.lat},${branch.lng}` : branch.address
            return (
              <li key={branch.id}>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ec-footer-panel group flex h-full min-h-11 items-center gap-2.5 px-3.5 py-2.5"
                >
                  <MapPin aria-hidden="true" className="size-4 shrink-0 text-sky-800 transition group-hover:text-orange-700 motion-safe:group-hover:scale-110" />
                  <span className="text-[13px] leading-relaxed">
                    <strong>{branch.shortLabel || branch.name}:</strong> {branch.address}
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      )}

      <Link
        to="/about/branches"
        className="group mt-5 inline-flex min-h-11 items-center gap-3 rounded-xl bg-[var(--ec-orange)] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wide text-white shadow-md shadow-sky-900/15 transition hover:bg-[#d95314] motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0"
      >
        Xem bản đồ cơ sở
        <ArrowRight aria-hidden="true" className="size-4 transition-transform motion-safe:group-hover:translate-x-1" />
      </Link>
    </div>
  )
}
