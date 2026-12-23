import { useEffect, useRef, useState } from 'react'
import SharedAudioPlayer from './ReviewAudioPlayer'
import type { AudioGroupState } from '@/features/test-online/types/test.types'
import type { NormalizedAudioItem } from '@/features/test-online/utils/questionMedia'

type ExamProps = {
  mode: 'exam_strict_once'
  tracks: NormalizedAudioItem[]
  state: AudioGroupState
  attemptId?: string
  onBlocked?: () => void
  onPlayStarted?: (id: string) => void | Promise<void>
  onPlayCompleted?: (id: string) => void | Promise<void>
}
type ReviewProps = {
  mode: 'review'
  src: string
  durationSeconds?: number
}

function ListeningAudio({ tracks, state, attemptId, onBlocked, onPlayStarted, onPlayCompleted }: ExamProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const retryPlayback = useRef<() => void>(() => {})
  const callbacks = useRef({ onPlayStarted, onPlayCompleted, onBlocked })
  const [retry, setRetry] = useState(false)
  useEffect(() => { callbacks.current = { onPlayStarted, onPlayCompleted, onBlocked } }, [onPlayStarted, onPlayCompleted, onBlocked])

  // Only the media clock measures how much was actually heard.
  const initial = useRef({ tracks, state, attemptId })
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const { tracks, state, attemptId } = initial.current
    const group = state.audioGroupId
    const key = attemptId && `ec:audio:${attemptId}:${group}`
    let index = 0, offset = 0, cancelled = false, finished = false
    if (key) {
      try {
        const saved = JSON.parse(window.sessionStorage.getItem(key) ?? 'null')
        if (Number.isInteger(saved?.index) && tracks[saved.index] && Number.isFinite(saved.offset)) {
          index = saved.index
          offset = Math.max(0, saved.offset)
        }
      } catch { /* Storage may be disabled. Start at the current question. */ }
    }
    function rememberPosition() {
      if (!key || finished) return
      try { window.sessionStorage.setItem(key, JSON.stringify({ index, offset })) } catch { /* optional */ }
    }
    function checkpoint() {
      if (audio && audio.readyState >= 1 && !audio.ended) offset = audio.currentTime
      rememberPosition()
    }
    let started: Promise<void> | undefined
    function blocked() {
      if (cancelled) return
      // A later track can also be blocked. Notify the server again on successful retry.
      started = undefined
      setRetry(true)
      callbacks.current.onBlocked?.()
    }
    function recordStart() {
      if (!started) started = Promise.resolve(callbacks.current.onPlayStarted?.(group)).catch(error => {
        started = undefined
        throw error
      })
      return started
    }
    async function complete() {
      if (finished || cancelled) return
      finished = true
      try {
        await recordStart()
        if (!cancelled) await callbacks.current.onPlayCompleted?.(group)
        if (key) {
          try { window.sessionStorage.removeItem(key) } catch { /* optional */ }
        }
      } catch {
        finished = false
        if (!cancelled) setRetry(true)
      }
    }
    function ended() {
      if (cancelled || finished || !audio) return
      index++
      offset = 0
      if (tracks[index]) {
        rememberPosition()
        audio.src = tracks[index].url
      } else void complete()
    }
    async function play() {
      if (cancelled || finished || !audio) return
      if (!tracks[index]) { void complete(); return }
      try {
        if (offset && offset < audio.duration) audio.currentTime = offset
        await audio.play()
        if (cancelled) return
        await recordStart()
        if (!cancelled) setRetry(false)
      } catch {
        if (!cancelled) {
          audio.pause()
          blocked()
        }
      }
    }
    audio.addEventListener('loadedmetadata', play)
    audio.addEventListener('ended', ended)
    audio.addEventListener('error', blocked)
    audio.addEventListener('timeupdate', checkpoint)
    window.addEventListener('pagehide', checkpoint)
    retryPlayback.current = () => {
      if (audio.error) audio.load()
      else void play()
    }
    if (tracks[index]) audio.src = tracks[index].url
    return () => {
      cancelled = true
      retryPlayback.current = () => {}
      audio.removeEventListener('loadedmetadata', play)
      audio.removeEventListener('ended', ended)
      audio.removeEventListener('error', blocked)
      audio.removeEventListener('timeupdate', checkpoint)
      window.removeEventListener('pagehide', checkpoint)
      audio.pause()
    }
  }, [])
  return <>
    <audio ref={audioRef} preload="auto" className="hidden" />
    {retry && <button type="button" className="rounded-xl bg-sky-700 px-5 py-3 font-bold text-white hover:bg-sky-800"
      onClick={() => retryPlayback.current()}>Tiếp tục phần nghe</button>}
  </>
}

export default function TestAudioPlayer(props: ExamProps | ReviewProps) {
  if (props.mode === 'review') return <SharedAudioPlayer src={props.src} showLabel labelText="Âm thanh:" defaultDurationSeconds={props.durationSeconds ?? 5} />
  if (props.state.status === 'LOCKED' || props.state.status === 'COMPLETED') return null
  return <ListeningAudio key={props.state.audioGroupId} {...props} />
}
