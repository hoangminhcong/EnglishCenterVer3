import { useEffect, useRef, useState } from 'react'
import SharedAudioPlayer from '@/features/study-zone/components/AudioPlayer'
import type { AudioGroupState } from '@/features/test-online/types/test.types'
import type { NormalizedAudioItem } from '@/features/test-online/utils/questionMedia'

type ExamProps = {
  mode: 'exam_strict_once'
  tracks: NormalizedAudioItem[]
  state: AudioGroupState
  onPlayStarted?: (id: string) => void | Promise<void>
  onPlayCompleted?: (id: string) => void | Promise<void>
}
type ReviewProps = {
  mode: 'review'
  src: string
  durationSeconds?: number
}

function ListeningAudio({ tracks, state, onPlayStarted, onPlayCompleted }: ExamProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const retryPlayback = useRef<() => void>(() => {})
  const callbacks = useRef({ onPlayStarted, onPlayCompleted })
  const [retry, setRetry] = useState(false)
  useEffect(() => { callbacks.current = { onPlayStarted, onPlayCompleted } }, [onPlayStarted, onPlayCompleted])

  // The group is keyed by its immutable version ID. A fresh mount resumes its saved timeline.
  const initial = useRef({ tracks, state })
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const { tracks, state } = initial.current
    const group = state.audioGroupId
    let index = 0, previousSeconds = 0, cancelled = false, finished = false
    let fallback: number | undefined
    let started: Promise<void> | undefined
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
      } catch {
        finished = false
        if (!cancelled) setRetry(true)
      }
    }
    function next(duration: number) {
      if (cancelled || !audio) return
      window.clearTimeout(fallback)
      previousSeconds += duration
      index++
      const track = tracks[index]
      if (track) audio.src = track.url
      else void complete()
    }
    async function play() {
      if (cancelled || finished || !audio) return
      if (!tracks[index]) { void complete(); return }
      const duration = audio.duration
      const elapsed = state.startedAt ? Math.max(0, (Date.now() - Date.parse(state.startedAt)) / 1000 - previousSeconds) : 0
      if (Number.isFinite(duration) && elapsed >= duration) { next(duration); return }
      if (elapsed > audio.currentTime && audio.readyState >= 1) audio.currentTime = elapsed
      try {
        await audio.play()
        if (!cancelled) await recordStart()
        if (!cancelled) setRetry(false)
      } catch {
        if (!cancelled) setRetry(true)
      }
    }
    function ended() { next(audio!.duration || tracks[index]?.durationSeconds || 0) }
    function failed() {
      // An unavailable file consumes its advertised duration, then releases the next question.
      const duration = Math.max(2, tracks[index]?.durationSeconds ?? 5)
      window.clearTimeout(fallback)
      fallback = window.setTimeout(() => next(duration), duration * 1000)
    }
    audio.addEventListener('loadedmetadata', play)
    audio.addEventListener('ended', ended)
    audio.addEventListener('error', failed)
    retryPlayback.current = () => { void play() }
    const gesture = () => {
      if (audio.paused && !audio.error && audio.readyState >= 1 && tracks[index]) void play()
    }
    window.addEventListener('pointerdown', gesture)
    window.addEventListener('keydown', gesture)
    if (tracks[0]) audio.src = tracks[0].url
    return () => {
      cancelled = true
      retryPlayback.current = () => {}
      window.clearTimeout(fallback)
      audio.removeEventListener('loadedmetadata', play)
      audio.removeEventListener('ended', ended)
      audio.removeEventListener('error', failed)
      window.removeEventListener('pointerdown', gesture)
      window.removeEventListener('keydown', gesture)
      audio.pause()
    }
  }, [])
  return <>
    <audio ref={audioRef} preload="auto" className="hidden" />
    {retry && <button type="button" onClick={() => retryPlayback.current()}>Tiếp tục phần nghe</button>}
  </>
}

export default function TestAudioPlayer(props: ExamProps | ReviewProps) {
  if (props.mode === 'review') return <SharedAudioPlayer src={props.src} showLabel labelText="Âm thanh:" defaultDurationSeconds={props.durationSeconds ?? 5} />
  if (props.state.status === 'LOCKED' || props.state.status === 'COMPLETED') return null
  return <ListeningAudio key={props.state.audioGroupId} {...props} />
}
