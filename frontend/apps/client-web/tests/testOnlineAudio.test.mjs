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

async function setupListening(t) {
  const browser = new Window({ url: 'http://localhost:5173' })
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: browser[key] })
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { act, createElement } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { default: Player } = await import('../src/features/test-online/components/AudioPlayer.tsx')
  const root = createRoot(document.body)
  const events = [], offsets = []
  const state = { audioGroupId: 'group', status: 'PLAYING', startedAt: new Date(Date.now() - 90000).toISOString() }
  const props = {
    mode: 'exam_strict_once', attemptId: 'attempt', state,
    tracks: [{ url: '/one.mp3' }, { url: '/two.mp3' }],
    onBlocked: () => events.push('blocked'),
    onPlayStarted: async id => events.push('start/' + id),
    onPlayCompleted: async id => events.push('lock/' + id),
  }
  const render = () => act(async () => root.render(createElement(Player, props)))
  const clear = () => act(async () => root.render(null))
  const audio = () => document.querySelector('audio')
  const emit = (name, target = audio()) => act(async () => { target.dispatchEvent(new browser.Event(name)) })
  const reload = async () => {
    await emit('pagehide', browser)
    await clear()
    await render()
  }
  const policy = { deny: false }
  const media = browser.HTMLMediaElement.prototype
  Object.defineProperty(media, 'duration', { configurable: true, get() { return this.src.endsWith('one.mp3') ? 4 : 15 } })
  media.play = async function () {
    if (policy.deny) throw new DOMException('User activation required', 'NotAllowedError')
    if (this.loadedFile !== this.src) {
      this.loadedFile = this.src
      this.currentTime = 0
      this.dispatchEvent(new browser.Event('loadedmetadata'))
    }
    offsets.push(this.currentTime)
  }
  t.after(async () => {
    await act(async () => root.unmount())
    await browser.happyDOM.close()
  })
  return { events, offsets, props, render, clear, reload, audio, emit, browser, policy }
}

test('F5 automatically resumes the actual track and offset, ignoring wall time and answer updates', async t => {
  const { events, offsets, props, render, reload, audio, emit, browser } = await setupListening(t)
  await render()
  assert.match(audio().src, /one\.mp3$/)
  assert.deepEqual(offsets, [0])
  audio().currentTime = 2
  await reload()
  assert.match(audio().src, /one\.mp3$/)
  assert.deepEqual(offsets, [0, 2])
  assert.equal(document.querySelector('button'), null)
  await emit('ended')
  assert.match(audio().src, /two\.mp3$/)
  audio().currentTime = 6.25
  await emit('timeupdate')
  await reload()
  assert.match(audio().src, /two\.mp3$/)
  assert.equal(offsets.at(-1), 6.25)
  props.state = { ...props.state }
  props.tracks = [...props.tracks]
  await render()
  await emit('click', browser)
  assert.deepEqual(offsets, [0, 2, 0, 6.25])
  await emit('ended')
  assert.deepEqual(events, ['start/group', 'start/group', 'start/group', 'lock/group'])
  assert.equal(browser.sessionStorage.getItem('ec:audio:attempt:group'), null)
  props.state = { ...props.state, status: 'LOCKED' }
  await render()
  assert.equal(audio(), null)
})

test('denied autoplay keeps the offset through repeated F5 and resumes on a normal interaction, without a button', async t => {
  const { events, offsets, render, reload, audio, emit, browser, policy } = await setupListening(t)
  await render()
  audio().currentTime = 2.75
  policy.deny = true
  await reload()
  await emit('timeupdate')
  await reload()
  assert.equal(document.querySelector('button'), null)
  assert.ok(document.querySelector('[role="status"]'))
  assert.deepEqual(events, ['start/group', 'blocked', 'blocked'])
  policy.deny = false
  await emit('click', document.body)
  assert.equal(document.querySelector('[role="status"]'), null)
  assert.deepEqual(offsets, [0, 2.75])
  policy.deny = true
  await emit('ended')
  assert.match(audio().src, /two\.mp3$/)
  policy.deny = false
  await emit('touchend', browser)
  await emit('click', browser)
  assert.deepEqual(offsets, [0, 2.75, 0])
  audio().currentTime = 9
  policy.deny = true
  await reload()
  policy.deny = false
  await emit('keydown', browser)
  assert.equal(offsets.at(-1), 9)
  await emit('ended')
  assert.deepEqual(events.slice(-3), ['blocked', 'start/group', 'lock/group'])
  assert.equal(events.filter(e => e === 'lock/group').length, 1)
})

test('the same audio element serves successive questions, with independent progress and clean listener teardown', async t => {
  const { props, events, offsets, render, clear, audio, emit, browser, policy } = await setupListening(t)
  await render()
  const element = audio()
  element.currentTime = 3
  await emit('timeupdate')
  props.state = { ...props.state, audioGroupId: 'other' }
  props.tracks = [{ url: '/other.mp3' }]
  await render()
  assert.equal(audio(), element)
  assert.deepEqual(offsets, [0, 0])
  props.state = { ...props.state, audioGroupId: 'group' }
  props.attemptId = 'different-attempt'
  policy.deny = true
  await render()
  policy.deny = false
  await emit('click', browser)
  assert.equal(offsets.at(-1), 0)
  policy.deny = true
  await emit('error')
  await clear()
  policy.deny = false
  await emit('click', browser)
  await emit('online', browser)
  assert.equal(events.at(-1), 'blocked')
  assert.equal(offsets.length, 3)
})

test('a connection failure at the end retries saving without replaying the audio', async t => {
  const { events, offsets, render, props, emit, browser } = await setupListening(t)
  props.tracks = [{ url: '/one.mp3' }]
  let saved = false
  props.onPlayCompleted = async () => {
    if (!saved) throw new Error('network offline')
    events.push('saved')
  }
  await render()
  await emit('ended')
  saved = true
  await emit('online', browser)
  await emit('click', browser)
  assert.equal(events.at(-1), 'saved')
  assert.deepEqual(offsets, [0])
})
