import { useEffect } from 'react'

export function useDocumentTitle(title?: string | null) {
  useEffect(() => {
    if (!title) return
    const previous = document.title
    document.title = `${title} | English Center Staff Portal`
    return () => { document.title = previous }
  }, [title])
}
