import { useCallback, useEffect, useRef, useState } from 'react'
import { recordedWords } from './gardenRepository'

export function useSpeech(word: { en: string } | undefined, automatic: boolean, trigger: string, lesson: { en: string }[]) {
  const text = word?.en
  const audio = useRef<HTMLAudioElement | null>(null)
  const utterance = useRef<SpeechSynthesisUtterance | null>(null)
  const clips = useRef(new Map<string, HTMLAudioElement>())
  const [error, setError] = useState<{ trigger: string; message: string } | null>(null)
  useEffect(() => {
    const batch = new Map<string, HTMLAudioElement>()
    for (const { en } of lesson) {
      const key = en.trim().toLowerCase()
      if (!recordedWords.has(key) || batch.has(key)) continue
      const clip = new Audio()
      clip.preload = 'auto'
      clip.src = '/vocabulary/audio/' + key.replaceAll(' ', '-') + '.mp3'
      batch.set(key, clip)
    }
    clips.current = batch
    return () => {
      for (const clip of batch.values()) { clip.pause(); clip.removeAttribute('src'); clip.load() }
      batch.clear()
    }
  }, [lesson])
  const stop = useCallback(() => {
    audio.current?.pause()
    audio.current = null
    if (utterance.current) {
      utterance.current = null
      window.speechSynthesis?.cancel()
    }
  }, [])
  const play = useCallback(async () => {
    stop()
    if (!text) return
    const setIssue = (message: string) => setError({ trigger, message })
    const key = text.trim().toLowerCase()
    const clip = clips.current.get(key)
    if (clip) {
      clip.currentTime = 0
      audio.current = clip
      try { await clip.play(); if (audio.current === clip) setError(null); return } catch (cause) {
        if (audio.current !== clip) return
        if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
          setIssue('Bấm loa để nghe phát âm.')
          return
        }
      }
    }
    if (!window.speechSynthesis) return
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
  const unsupported = text && !recordedWords.has(text.trim().toLowerCase()) && !window.speechSynthesis
  return { play, issue: unsupported ? 'Trình duyệt chưa hỗ trợ phát âm từ này.' : error?.trigger === trigger ? error.message : '' }
}
