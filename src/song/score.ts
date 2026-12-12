// Turns a tab (alphaTex or Guitar Pro via alphaTab) into timed beats for practice
import { importer, type model } from '@coderline/alphatab'

const QUARTER_TICKS = 960 // alphaTab's MIDI resolution

export type SongNote = {
  string: number // 1 = high E ... 6 = low E (guitarist's numbering)
  fret: number
}

export type SongBeat = {
  index: number
  bar: number // 1-based
  startMs: number
  durationMs: number
  notes: SongNote[]
}

export type Song = {
  title: string
  artist: string
  tempo: number
  bars: number
  beats: SongBeat[]
  lengthMs: number
}

export function songFromScore(score: model.Score): Song {
  const staff = score.tracks[0]?.staves[0]
  if (!staff) throw new Error('the tab has no track')
  const strings = staff.tuning.length
  const msPerTick = 60000 / score.tempo / QUARTER_TICKS
  const beats: SongBeat[] = []
  staff.bars.forEach((bar, b) => {
    for (const beat of bar.voices[0]?.beats ?? []) {
      beats.push({
        index: beats.length,
        bar: b + 1,
        startMs: beat.absolutePlaybackStart * msPerTick,
        durationMs: beat.playbackDuration * msPerTick,
        notes: beat.notes
          .filter((n) => !n.isDead && n.fret >= 0)
          // alphaTab counts strings from the lowest; guitarists count from high E
          .map((n) => ({ string: strings + 1 - n.string, fret: n.fret }))
          .sort((a, c) => a.string - c.string),
      })
    }
  })
  const last = beats.at(-1)
  return {
    title: score.title,
    artist: score.artist,
    tempo: score.tempo,
    bars: staff.bars.length,
    beats,
    lengthMs: last ? last.startMs + last.durationMs : 0,
  }
}

export const songFromAlphaTex = (tex: string) =>
  songFromScore(importer.ScoreLoader.loadAlphaTex(tex))

// Beat playing at t (ms), or -1 before the start / after the end
export function beatAt(song: Song, t: number): number {
  let lo = 0
  let hi = song.beats.length - 1
  if (hi < 0 || t < song.beats[0].startMs || t >= song.lengthMs) return -1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (song.beats[mid].startMs <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}
