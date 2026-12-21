import { MessageCircle } from 'lucide-react'
import type { PublicCenterSocialLinksDto } from '@english-center/contracts'
import { FacebookIcon, InstagramIcon, ZaloIcon } from '@/components/ui/SocialIcons'

export default function FooterSocial({ social }: { social: PublicCenterSocialLinksDto }) {
  const links = [
    { label: 'Facebook', href: social.facebook, icon: <FacebookIcon className="size-5" /> },
    { label: 'Zalo', href: social.zalo, icon: <ZaloIcon className="text-[11px]" /> },
    { label: 'Messenger', href: social.messenger, icon: <MessageCircle className="size-5" /> },
    { label: 'Instagram', href: social.instagram, icon: <InstagramIcon className="size-5" /> },
  ].filter(({ href }) => href && /^https?:\/\//i.test(href))

  if (!links.length) return null

  return (
    <div className="flex shrink-0 items-center gap-2.5 max-[360px]:gap-1.5">
      <span className="mr-1 hidden text-xs font-semibold lg:inline">Kết nối với chúng tôi</span>
      {links.map(({ label, href, icon }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={label}
          title={label}
          className="grid size-10 place-items-center rounded-full border border-white/60 bg-white/60 text-sky-900 transition hover:border-white hover:bg-white hover:text-sky-700 motion-safe:hover:-translate-y-0.5"
        >
          {icon}
        </a>
      ))}
    </div>
  )
}
