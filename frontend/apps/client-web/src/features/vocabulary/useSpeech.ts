import { useCallback, useEffect, useRef, useState } from 'react'

export function useSpeech(
  word: { en: string } | undefined,
  automatic: boolean,
  trigger: string,
  _lesson?: { en: string }[],
) {
  const text = word?.en
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const [error, setError] = useState<{ trigger: string; message: string } | null>(null)

  const stop = useCallback(() => {
    if (utterance.current) {
      utterance.current = null
      window.speechSynthesis?.cancel()
    }
  }, [])

  const play = useCallback(async () => {
    stop()
    if (!text || !window.speechSynthesis) return
    const setIssue = (message: string) => setError({ trigger, message })
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = 'en-US'
    utterance.current = speech
    speech.onstart = () => { if (utterance.current === speech) setError(null) }
    speech.onerror = () => { if (utterance.current === speech) setIssue('Bấm loa để nghe lại phát âm.') }
    window.speechSynthesis.speak(speech)
  }, [stop, text, trigger])

  useEffect(() => {
    const autoplay = automatic ? window.setTimeout(() => void play(), 0) : undefined
    return () => { window.clearTimeout(autoplay); stop() }
  }, [automatic, trigger, play, stop])

  const unsupported = Boolean(text) && typeof window !== 'undefined' && !window.speechSynthesis
  return {
    play,
    issue: unsupported
      ? 'Trình duyệt chưa hỗ trợ phát âm từ này.'
      : error?.trigger === trigger ? error.message : '',
  }
}
