import { useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'

interface Props {
  src: string
  alt: string
  label?: string
  className?: string
}

export default function ImageBox({ src, alt, label, className = '' }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const failed = !src || failedSrc === src

  return (
    <div className={`relative overflow-hidden bg-[#F5FAFE] ${className}`}>
      {!failed ? (
        <img src={src} alt={alt} className="absolute inset-0 size-full object-contain" onError={() => setFailedSrc(src)} />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#A7D8F5] to-[#75BDEB] px-2 text-center text-white">
          <ImageIcon className="h-8 w-8" />
          {label && <span className="text-xs font-bold uppercase tracking-wide">{label}</span>}
        </div>
      )}
    </div>
  )
}
