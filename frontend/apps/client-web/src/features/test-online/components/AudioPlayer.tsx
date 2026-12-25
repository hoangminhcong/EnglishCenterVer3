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

const notices = {
  blocked: 'Trình duyệt đã tạm dừng âm thanh. Chạm vào trang hoặc nhấn một phím để nghe.',
  media: 'Chưa tải được âm thanh. Kiểm tra kết nối và chạm vào trang để thử lại.',
  sync: 'Chưa lưu được tiến độ. Kiểm tra kết nối và chạm vào trang để thử lại.',
}

function readPosition(key: string | undefined, trackCount: number) {
  if (key) {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(key) ?? 'null')
      if (Number.isInteger(saved?.index) && saved.index >= 0 && saved.index < trackCount &&
          Number.isFinite(saved.offset) && saved.offset >= 0) {
        return { index: Number(saved.index), offset: Number(saved.offset) }
      }
    } catch { /* Storage may be unavailable in private browsing. */ }
  }
  return { index: 0, offset: 0 }
}

function ListeningAudio(props: ExamProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const latest = useRef(props)
  const [notice, setNotice] = useState('')
  const { attemptId, state: { audioGroupId: group } } = props
  useEffect(() => { latest.current = props }, [props])

  // Keep the same media element across questions. A new answer or a PLAYING update
  // must not reload the source or seek back to the previous checkpoint.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const { tracks } = latest.current
    const key = attemptId && `ec:audio:${attemptId}:${group}`
    let { index, offset } = readPosition(key, tracks.length)
    let cancelled = false, finished = false, playing = false
    let retry: keyof typeof notices | null = null
    let started: Promise<void> | undefined
    let playId = 0

    function rememberPosition() {
      if (!key || finished) return
      try { window.sessionStorage.setItem(key, JSON.stringify({ index, offset })) } catch { /* optional */ }
    }
    function checkpoint() {
      // Loading, seeking or a denied autoplay can report 0 on repeated reloads.
      if (!playing || !audio || audio.ended || audio.seeking || !Number.isFinite(audio.currentTime)) return
      offset = audio.currentTime
      rememberPosition()
    }
    function restore() {
      if (!audio || offset <= 0) return
      if (Number.isFinite(audio.duration)) offset = Math.min(offset, Math.max(0, audio.duration - 0.05))
      audio.currentTime = offset
    }
    function waitForRetry(reason: keyof typeof notices) {
      if (cancelled || finished || retry) return
      playId++
      playing = false
      retry = reason
      setNotice(notices[reason])
      latest.current.onBlocked?.()
    }
    function mediaError() { waitForRetry('media') }
    async function play() {
      if (!audio || cancelled || finished) return
      const id = ++playId
      try {
        // Ask for playback immediately. Some browsers defer preload until play().
        await audio.play()
      } catch (error) {
        if (!cancelled && id === playId) {
          waitForRetry(error instanceof Error && error.name === 'NotSupportedError' ? 'media' : 'blocked')
        }
        return
      }
      if (cancelled || id !== playId || finished) return
      playing = true
      setNotice('')
      try {
        started ??= Promise.resolve(latest.current.onPlayStarted?.(group))
        await started
      } catch {
        if (cancelled || id !== playId || finished) return
        checkpoint()
        audio.pause()
        waitForRetry('sync')
      }
    }
    function loadTrack() {
      if (!audio || !tracks[index]) return
      audio.src = tracks[index].url
      void play()
    }
    async function complete() {
      if (finished || cancelled) return
      finished = true
      try {
        await started
        if (cancelled) return
        await latest.current.onPlayCompleted?.(group)
        if (key) {
          try { window.sessionStorage.removeItem(key) } catch { /* optional */ }
        }
      } catch {
        finished = false
        waitForRetry('sync')
      }
    }
    function ended() {
      if (cancelled || finished || retry) return
      playing = false
      index++
      offset = 0
      if (tracks[index]) {
        rememberPosition()
        loadTrack()
      } else void complete()
    }
    function resume(event: Event) {
      if (!retry || cancelled || finished) return
      if (event.type === 'online' && retry === 'blocked') return
      const reason = retry
      retry = null
      started = undefined
      if (!tracks[index]) {
        void complete()
        return
      }
      // play() must be called synchronously inside the user gesture, before any API call.
      if (reason === 'media') loadTrack()
      else void play()
    }
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') checkpoint()
    }

    const gestures = ['click', 'touchend', 'keydown', 'online']
    for (const event of gestures) window.addEventListener(event, resume, true)
    audio.addEventListener('loadedmetadata', restore)
    audio.addEventListener('ended', ended)
    audio.addEventListener('error', mediaError)
    audio.addEventListener('timeupdate', checkpoint)
    window.addEventListener('pagehide', checkpoint)
    document.addEventListener('visibilitychange', onVisibilityChange)
    loadTrack()
    return () => {
      cancelled = true
      for (const event of gestures) window.removeEventListener(event, resume, true)
      audio.removeEventListener('loadedmetadata', restore)
      audio.removeEventListener('ended', ended)
      audio.removeEventListener('error', mediaError)
      audio.removeEventListener('timeupdate', checkpoint)
      window.removeEventListener('pagehide', checkpoint)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      audio.pause()
    }
  }, [attemptId, group])
  return <>
    <audio ref={audioRef} preload="auto" hidden />
    {notice && <p role="status" className="mb-3 rounded-lg bg-sky-50 px-4 py-3 text-sm text-sky-900">{notice}</p>}
  </>
}

export default function TestAudioPlayer(props: ExamProps | ReviewProps) {
  if (props.mode === 'review') return <SharedAudioPlayer src={props.src} showLabel labelText="Âm thanh:" defaultDurationSeconds={props.durationSeconds ?? 5} />
  if (props.state.status === 'LOCKED' || props.state.status === 'COMPLETED') return null
  return <ListeningAudio {...props} />
}
