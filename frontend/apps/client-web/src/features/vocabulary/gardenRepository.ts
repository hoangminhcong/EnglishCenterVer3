import { lookupParts, lookupReadings } from './dictionary'
import { getTodayIsoInVietnam, shiftIsoYmd } from '@english-center/utils'

interface Entry {
  en: string
  vi: string
  pos?: string
  ipa?: string
  synonyms?: string
  clue?: string
}
interface Word extends Required<Entry> { id: number; batch: number; level: number }
const plantDesigns = ['tulip-amber', 'tulip-coral', 'bluebell', 'lavender', 'cactus'] as const
type PlantDesign = typeof plantDesigns[number]
interface Pot {
  id: number
  title: string
  plantDesign?: PlantDesign
  words: Word[]
  best: number
  reviewWins: number
  wins: string[]
  nextWitherAt: string | null
}
export const gardenDesigns = [
  { title: 'Từ vựng TOEIC', image: 'flower-bed' },
  { title: 'Từ vựng Giao tiếp', image: 'flower-shelf' },
  { title: 'Từ vựng IELTS', image: 'seedling' },
] as const
interface Course { id: number; title: string; pots: Pot[] }
interface Activity { day: string; streak: number }
interface Garden { nextId: number; courses: Course[]; activity?: Activity }
type Scope = 'course' | 'pot'

function newPot(id: number, title: string): Pot {
  return { id, title, words: [], best: 0, reviewWins: 0, wins: [], nextWitherAt: null }
}

function designOf(pot: Pot): PlantDesign {
  return pot.plantDesign ?? (pot.id % 2 === 0 ? 'tulip-amber' : 'tulip-coral')
}

const starterWords = [
  [
    ['purchase', 'sự mua hàng, món hàng', 'n', '/ˈpɝtʃəs/', 'acquisition, buy'],
    ['repair', 'sửa chữa', 'v', '/ɹɪˈpɛɹ/', 'fix, mend'],
    ['approach', 'tiến đến, tiếp cận', 'v', '/əˈpɹoʊtʃ/', 'come near'],
    ['hand out', 'phân phát', 'phr v', '/hænd aʊt/', 'distribute'],
    ['fold', 'gấp giấy hoặc quần áo', 'v', '/ˈfoʊɫd/', 'bend'],
  ],
  [
    ['appointment', 'cuộc hẹn', 'n', '/əˈpɔɪntmənt/', 'meeting'],
    ['agenda', 'chương trình nghị sự', 'n', '/əˈdʒɛndə/', 'schedule'],
    ['confirm', 'xác nhận', 'v', '/kənˈfɝm/', 'verify'],
    ['reschedule', 'đổi lịch', 'v', '/ɹiˈskɛdʒuɫ/', 'rearrange'],
    ['deadline', 'hạn chót', 'n', '/ˈdɛdˌlaɪn/', 'time limit'],
  ],
]

export const recordedWords = new Set(starterWords.flat().map(([en]) => en))

function seedGarden(): Garden {
  let nextId = 4
  const pots = ['Hoạt động hằng ngày', 'Lịch hẹn công sở'].map((title, i) => {
    const pot = newPot(i + 2, title)
    pot.words = starterWords[i].map(([en, vi, pos, ipa, synonyms]) => ({
      id: nextId++, en, vi, pos, ipa, synonyms, clue: '', level: i === 1 ? 6 : 0, batch: 0,
    }))
    if (i === 1) { pot.reviewWins = 1; pot.best = 800 }
    return pot
  })
  return { nextId, courses: [{ id: 1, title: gardenDesigns[0].title, pots }] }
}

function summary(pot: Pot) {
  return { id: pot.id, title: pot.title, plantDesign: designOf(pot), total: pot.words.length, bloomed: pot.words.filter(w => w.level === 6).length,
    learnedSteps: pot.words.reduce((total, word) => total + word.level, 0),
    best: pot.best, reviewWins: pot.reviewWins, nextWitherAt: pot.nextWitherAt }
}

function courseSummaries(garden: Garden) {
  return garden.courses.map((course, index) => ({
    id: course.id,
    title: course.title,
    // Garden IDs share a sequence with pots and words, so use the display order.
    image: gardenDesigns[index % 2].image,
    pots: course.pots.map(summary),
  }))
}

export function currentStreak(activity: Activity | undefined, today: string) {
  if (activity && (activity.day === today || activity.day === shiftIsoYmd(today, -1))) return activity.streak
  return 0
}

function recordActivity(garden: Garden, completedAt: number) {
  const day = getTodayIsoInVietnam(new Date(completedAt))
  if (garden.activity && garden.activity.day >= day) return
  garden.activity = { day, streak: currentStreak(garden.activity, day) + 1 }
}

function courseById(garden: Garden, id: number) {
  const course = garden.courses.find(item => item.id === id)
  if (!course) throw new Error('Không tìm thấy vườn cây này.')
  return course
}

function potById(garden: Garden, id: number) {
  for (const course of garden.courses) {
    const pot = course.pots.find(item => item.id === id)
    if (pot) return pot
  }
  throw new Error('Không tìm thấy chậu cây này.')
}

function titleOf(value: string) {
  const title = value.trim()
  if (!title || title.length > 120) throw new Error('Nhập tên từ 1 đến 120 ký tự.')
  return title
}

async function prepare(entries: Entry[]) {
  const readings = entries.some(w => !w.ipa) ? await lookupReadings(entries.map(w => w.en)).catch(() => ({} as Record<string, string>)) : {}
  const parts = entries.some(w => !w.pos) ? await lookupParts().catch(() => undefined) : undefined
  return entries.map(w => {
    const en = w.en.trim(), vi = w.vi.trim()
    if (!en || !vi) throw new Error('Mỗi từ cần có tiếng Anh và nghĩa tiếng Việt.')
    return { en, vi, pos: w.pos?.trim() || parts?.get(en.toLowerCase()) || '', ipa: w.ipa?.trim() || readings[w.en] || '',
      synonyms: w.synonyms?.trim() || '', clue: w.clue?.trim() || '' }
  })
}

function append(garden: Garden, pot: Pot, entries: Required<Entry>[]) {
  const identity = (w: Entry) => JSON.stringify([w.en.toLowerCase(), w.vi.toLowerCase()])
  const seen = new Set(pot.words.map(identity))
  const firstBatch = (pot.words.at(-1)?.batch ?? -1) + 1
  let added = 0
  for (const entry of entries) {
    const key = identity(entry)
    if (seen.has(key)) continue
    seen.add(key)
    pot.words.push({ ...entry, id: garden.nextId++, level: 0, batch: firstBatch + Math.floor(added++ / 5) })
  }
  if (pot.words.length > 500) throw new Error('Mỗi chậu chứa tối đa 500 từ.')
  return added
}

function nextWatering(days: number) {
  // In Vietnam 07:00 is midnight UTC on the same calendar date.
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
  return new Date(Date.parse(today + 'T00:00:00Z') + days * 86400000).toISOString()
}

export function createGardenRepository(studentId: string) {
  const key = 'ec:vocabulary:garden:v1:' + studentId
  function read(): Garden {
    const json = localStorage.getItem(key)
    if (!json) return seedGarden()
    return JSON.parse(json) as Garden
  }
  async function write<T>(change: (garden: Garden) => T) {
    const commit = () => {
      const garden = read()
      const result = change(garden)
      localStorage.setItem(key, JSON.stringify(garden))
      return result
    }
    return navigator.locks ? navigator.locks.request(key, async () => commit()) : commit()
  }
  return {
    async listCourses() { return courseSummaries(read()) },
    async getLibrary() {
      const garden = read()
      return { courses: courseSummaries(garden), activity: garden.activity }
    },
    async listWords(id: number) { return potById(read(), id).words },
    createCourse(title: string) {
      return write(g => {
        const id = g.nextId++
        g.courses.push({ id, title: titleOf(title), pots: [] })
        return id
      })
    },
    async createPot(courseId: number, title: string, entries: Entry[]) {
      const words = await prepare(entries)
      return write(g => {
        const course = courseById(g, courseId)
        const pot = newPot(g.nextId++, titleOf(title))
        const previous = course.pots.at(-1)
        const choices = previous ? plantDesigns.filter(design => design !== designOf(previous)) : plantDesigns
        pot.plantDesign = choices[Math.floor(Math.random() * choices.length)]
        append(g, pot, words)
        course.pots.push(pot)
        return pot.id
      })
    },
    async appendWords(id: number, entries: Entry[]) {
      const words = await prepare(entries)
      return write(g => append(g, potById(g, id), words))
    },
    rename(scope: Scope, id: number, title: string) {
      return write(g => { (scope === 'course' ? courseById(g, id) : potById(g, id)).title = titleOf(title) })
    },
    remove(scope: Scope, id: number) {
      return write(g => {
        if (scope === 'course') g.courses = g.courses.filter(c => c.id !== id)
        else for (const c of g.courses) c.pots = c.pots.filter(p => p.id !== id)
      })
    },
    setSynonyms(id: number, synonyms: string) {
      return write(g => {
        const word = g.courses.flatMap(c => c.pots).flatMap(p => p.words).find(w => w.id === id)
        if (!word) throw new Error('Không tìm thấy từ này.')
        word.synonyms = synonyms.trim()
      })
    },
    recordPractice(completedAt: number) { return write(g => recordActivity(g, completedAt)) },
    saveRound(id: number, round: number, ids: number[], completedAt = Date.now()) {
      return write(g => {
        const pot = potById(g, id)
        const batch = pot.words.find(w => w.id === ids[0])?.batch
        const words = pot.words.filter(w => w.batch === batch)
        if (![1, 2].includes(round) || !words.length || ids.length !== words.length ||
            words.some(w => !ids.includes(w.id) || w.level < (round - 1) * 3)) {
          throw new Error('Nhóm từ đã thay đổi. Hãy mở lại chậu để tiếp tục.')
        }
        for (const word of words) word.level = Math.max(word.level, round * 3)
        recordActivity(g, completedAt)
      })
    },
    saveSpeed(id: number, score: number, answered: number, attemptId: string, completedAt = Date.now()) {
      return write(g => {
        const pot = potById(g, id)
        if (answered > 0) recordActivity(g, completedAt)
        pot.best = Math.max(pot.best, score)
        if (answered !== pot.words.length || answered - score / 200 >= 3 || pot.wins.includes(attemptId)) return
        pot.wins.push(attemptId)
        if (pot.words.some(w => w.level < 6)) return
        pot.reviewWins++
        if (pot.reviewWins === 2) pot.nextWitherAt = nextWatering(1)
        else if (pot.nextWitherAt && Date.parse(pot.nextWitherAt) <= Date.now()) pot.nextWitherAt = nextWatering(7)
      })
    },
    reschedule(id: number, date: string) {
      return write(g => {
        const pot = potById(g, id)
        if (pot.reviewWins < 2 || pot.words.some(w => w.level < 6)) throw new Error('Chỉ chỉnh lịch khi chậu đã nở hoa.')
        pot.nextWitherAt = new Date(date).toISOString()
      })
    },
  }
}
