// Turns a tab (alphaTex or Guitar Pro via alphaTab) into timed beats for practice.
// alphaTab is big, so only the practice screen loads this module, and lazily.
import { importer, type model } from '@coderline/alphatab'
import type { Song, SongBar, SongBeat } from './score'

const QUARTER_TICKS = 960 // alphaTab's MIDI resolution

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
        // a tied note keeps ringing from the beat before: nothing new to pluck
        notes: beat.notes
          .filter((n) => !n.isDead && !n.isTieDestination && n.fret >= 0)
          // alphaTab counts strings from the lowest; guitarists count from high E
          .map((n) => ({ string: strings + 1 - n.string, fret: n.fret }))
          .sort((a, c) => a.string - c.string),
      })
    }
  })
  const measures: SongBar[] = score.masterBars.map((mb, i) => ({
    bar: i + 1,
    startMs: mb.start * msPerTick,
    durationMs: mb.calculateDuration() * msPerTick,
    numerator: mb.timeSignatureNumerator,
    denominator: mb.timeSignatureDenominator,
    section: mb.section ? mb.section.text || mb.section.marker || null : null,
  }))
  const last = beats.at(-1)
  const lastBar = measures.at(-1)
  return {
    title: score.title,
    artist: score.artist,
    tempo: score.tempo,
    bars: staff.bars.length,
    beats,
    measures,
    lengthMs: Math.max(
      last ? last.startMs + last.durationMs : 0,
      lastBar ? lastBar.startMs + lastBar.durationMs : 0,
    ),
  }
}

export const loadAlphaTex = (tex: string) => {
  const score = importer.ScoreLoader.loadAlphaTex(tex)
  return { score, song: songFromScore(score) }
}

export const songFromAlphaTex = (tex: string) => loadAlphaTex(tex).song
