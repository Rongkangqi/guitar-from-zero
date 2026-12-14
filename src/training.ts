export const levels = ['入门', '基础', '进阶']
const progressions = [
  ['C Am Em G', 'Em G C D', 'Am Em C G', 'G D Em C', 'Em Am D G', 'C G Am Em', 'D Em G A'],
  ['C G Am Fmaj7', 'Am Dm G C', 'C Em Fmaj7 G', 'G Em Am D7', 'Am Em Dm E7', 'Dm G7 C Am', 'A D E7 A'],
  ['F G Em Am', 'Bm G D A', 'Cmaj7 Fmaj7 Dm G7', 'Em C B7 Em', 'Dmaj7 Bm G A7', 'F Dm Gm C', 'Cm Ab Eb Bb'],
]
export type Result = { chords: string[]; slow: boolean; bpm: number }
export type Journal = Record<string, { level: number; rounds: Result[] }>

export function dayPlan(date: string, level: number, journal: Journal) {
  const number = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000)
  const pool = progressions[level]
  const today = pool[number % pool.length].split(' ')
  const last = Object.keys(journal)
    .filter((key) => key < date && journal[key].level === level)
    .sort()
    .at(-1)
  const review = last ? journal[last].rounds.find((result) => result.slow) : undefined
  const rounds = [today.slice(0, 2), today.slice(2), today]
  if (review) rounds[0] = review.chords
  return { rounds, review: !!review }
}
export function streak(date: string, journal: Journal) {
  const day = new Date(date + 'T00:00:00Z')
  function done() {
    return journal[day.toISOString().slice(0, 10)]?.rounds.length === 3
  }
  if (!done()) day.setUTCDate(day.getUTCDate() - 1)
  let count = 0
  while (done()) {
    count++
    day.setUTCDate(day.getUTCDate() - 1)
  }
  return count
}
