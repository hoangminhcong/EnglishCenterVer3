import assert from 'node:assert/strict'
import test from 'node:test'
import { Window } from 'happy-dom'

test('Part 1 directions autoplay with hidden controls and pause before starting the exam', async () => {
  const browser = new Window({ url: 'http://localhost:5173' })
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { act, createElement } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { default: PartIntroduction } = await import('../src/features/test-online/components/PartIntroduction.tsx')
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query')
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
  const assets = {
    'part1-image': '/api/v1/public/media/11111111-1111-4111-8111-111111111112',
    'part1-audio': '/api/v1/public/media/11111111-1111-4111-8111-111111111113',
  }
  client.setQueryData(['public', 'site-media'], { assets })
  const root = createRoot(document.body)
  const events = []
  let blockAutoplay = false
  browser.HTMLMediaElement.prototype.play = async function () {
    events.push('play')
    if (blockAutoplay) throw new DOMException('Autoplay blocked', 'NotAllowedError')
    this.dispatchEvent(new browser.Event('playing'))
  }
  browser.HTMLMediaElement.prototype.pause = () => events.push('pause')
  const part = {
    partNumber: 1, section: 'listening', description: 'Mô tả phần thi',
    instructions: ['Hướng dẫn bằng chữ'], importantNotes: ['Lưu ý phần thi'],
    introductionBlocks: [{ type: 'image', url: '/old-photo.png' }],
  }
  const renderIntro = (key, data = part) => root.render(createElement(QueryClientProvider, { client },
    createElement(PartIntroduction, { key, part: data, onStartPart: () => events.push('start') })))
  const findButton = (label) => Array.from(document.querySelectorAll('button')).find((button) => button.textContent === label)

  try {
    await act(async () => renderIntro('allowed'))
    const audio = document.querySelector('audio')
    assert.equal(document.querySelector('img').getAttribute('src'), assets['part1-image'])
    assert.equal(audio?.getAttribute('src'), assets['part1-audio'])
    assert.doesNotMatch(document.body.textContent, /Mô tả phần thi|Hướng dẫn bằng chữ|Lưu ý phần thi/)
    assert.ok(audio?.hidden)
    assert.equal(audio.controls, false)
    assert.deepEqual(events, ['play'])
    await act(async () => findButton('BẮT ĐẦU').click())
    assert.deepEqual(events, ['play', 'pause', 'start'])

    blockAutoplay = true
    await act(async () => renderIntro('blocked'))
    const fallback = findButton('Nghe hướng dẫn Part 1')
    assert.ok(fallback)
    blockAutoplay = false
    await act(async () => fallback.click())
    assert.equal(findButton('Nghe hướng dẫn Part 1'), undefined)

    await act(async () => renderIntro('part-two', { ...part, partNumber: 2 }))
    assert.match(document.body.textContent, /Mô tả phần thi.*Hướng dẫn bằng chữ.*Lưu ý phần thi/)
    assert.equal(document.querySelector('audio'), null)
    client.setQueryData(['public', 'site-media'], { assets: {} })
    await act(async () => renderIntro('no-media'))
    assert.match(document.body.textContent, /Hướng dẫn bằng chữ/)
    assert.equal(document.querySelector('audio'), null)
  } finally {
    await act(async () => root.unmount())
    client.clear()
    await browser.happyDOM.close()
  }
})

test('F5 resumes the same track at the actual offset even if autoplay needs permission', async () => {
  const browser = new Window({ url: 'http://localhost:5173' })
  for (const key of ['window','document','navigator','HTMLElement','Element','Node']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { act, createElement } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { default: Player } = await import('../src/features/test-online/components/AudioPlayer.tsx')
  const root = createRoot(document.body)
  const state = { audioGroupId: 'group', status: 'PLAYING', startedAt: new Date(Date.now() - 9000).toISOString() }
  const events = [], offsets = []
  const props = { mode: 'exam_strict_once', attemptId: 'attempt', onBlocked: () => events.push('blocked'), tracks: [{ url: '/one.mp3' }, { url: '/two.mp3' }], state,
    onPlayStarted: async id => events.push('start/' + id), onPlayCompleted: async id => events.push('lock/' + id) }
  try {
    let deny = false
    const mount = async () => {
      await act(async () => root.render(createElement(Player, props)))
      const audio = document.querySelector('audio')
      Object.defineProperties(audio, {
        readyState: { value: 1 }, duration: { get: () => audio.src.endsWith('one.mp3') ? 4 : 15 },
        play: { value: async () => {
          if (deny) throw new Error('NotAllowedError')
          offsets.push(audio.currentTime)
        } },
      })
      return audio
    }
    let audio = await mount()
    const dispatch = name => act(async () => { audio.dispatchEvent(new browser.Event(name)) })
    await dispatch('loadedmetadata')
    assert.match(audio.src, /one\.mp3$/)
    assert.deepEqual(offsets, [0])
    audio.currentTime = 2
    browser.dispatchEvent(new browser.Event('pagehide'))
    await act(async () => root.render(null))
    deny = true
    audio = await mount()
    await dispatch('loadedmetadata')
    assert.match(audio.src, /one\.mp3$/)
    assert.deepEqual(events, ['start/group', 'blocked'])
    deny = false
    await act(async () => document.querySelector('button').click())
    assert.deepEqual(offsets, [0, 2])
    await dispatch('ended')
    assert.match(audio.src, /two\.mp3$/)
    deny = true
    await dispatch('loadedmetadata')
    deny = false
    await act(async () => document.querySelector('button').click())
    assert.deepEqual(events, ['start/group', 'blocked', 'start/group', 'blocked', 'start/group'])
    audio.currentTime = 6.25
    await dispatch('timeupdate')
    await act(async () => root.render(null))
    audio = await mount()
    await dispatch('loadedmetadata')
    assert.match(audio.src, /two\.mp3$/)
    assert.equal(offsets.at(-1), 6.25)
    assert.equal(document.querySelector('button'), null)
    await dispatch('ended')
    assert.deepEqual(events.slice(-2), ['start/group', 'lock/group'])
    assert.equal(events.filter(event => event === 'lock/group').length, 1)
    await act(async () => root.render(createElement(Player, { ...props, state: { ...state, status: 'LOCKED' } })))
    assert.equal(document.querySelector('audio'), null)
  } finally {
    await act(async () => root.unmount())
    await browser.happyDOM.close()
  }
})
