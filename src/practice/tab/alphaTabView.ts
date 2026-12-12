// alphaTab drawing the tab in the dark monochrome theme. Only the picture comes from
// alphaTab: its player stays off, the cursor and the loop are ours (see TabStrip.tsx),
// and its bounds are turned into plain numbers by tabLayout.ts.
import {
  AlphaTabApi,
  FontFileFormat,
  LayoutMode,
  LogLevel,
  NotationElement,
  StaveProfile,
  TabRhythmMode,
  type model,
} from '@coderline/alphatab'
import bravuraWoff2 from '@coderline/alphatab/font/Bravura.woff2?url'
import bravuraWoff from '@coderline/alphatab/font/Bravura.woff?url'
import type { TabLayout } from './tabLayout'

export type TabMode = 'page' | 'horizontal'

const HIDDEN = [
  NotationElement.ScoreTitle,
  NotationElement.ScoreSubTitle,
  NotationElement.ScoreArtist,
  NotationElement.ScoreAlbum,
  NotationElement.ScoreWords,
  NotationElement.ScoreMusic,
  NotationElement.ScoreWordsAndMusic,
  NotationElement.ScoreCopyright,
  NotationElement.GuitarTuning,
  NotationElement.TrackNames,
  NotationElement.EffectTempo,
  NotationElement.EffectDynamics,
]

// Staff lines stay faint, the fret digits full white in JetBrains Mono. alphaTab draws
// its "alphaTab.net" credit in the staff line colour, so the lines are kept just bright
// enough (about the contrast of alphaTab's own grey on white) for it to stay readable.
const RESOURCES = {
  staffLineColor: 'rgba(255,255,255,0.28)',
  barSeparatorColor: 'rgba(255,255,255,0.4)',
  barNumberColor: '#858585',
  mainGlyphColor: '#f5f5f5',
  secondaryGlyphColor: 'rgba(245,245,245,0.6)',
  scoreInfoColor: '#a3a3a3',
  tablatureFont: '600 13px "JetBrains Mono Variable", ui-monospace, monospace',
  barNumberFont: '11px "JetBrains Mono Variable", ui-monospace, monospace',
}

export type TabView = {
  setMode: (mode: TabMode) => void
  destroy: () => void
}

export function createTabView(
  host: HTMLElement,
  score: model.Score,
  mode: TabMode,
  onLayout: (layout: TabLayout) => void,
): TabView {
  const api = new AlphaTabApi(host, {
    core: {
      useWorkers: false, // a short tab lays out in a few ms, a worker would need setup
      engine: 'svg',
      enableLazyLoading: false,
      logLevel: LogLevel.Warning,
      smuflFontSources: new Map([
        [FontFileFormat.Woff2, bravuraWoff2],
        [FontFileFormat.Woff, bravuraWoff],
      ]),
    },
    display: {
      layoutMode: mode === 'page' ? LayoutMode.Page : LayoutMode.Horizontal,
      staveProfile: StaveProfile.Tab,
      scale: 0.9,
      padding: [12, 12, 12, 12],
      justifyLastSystem: false,
      resources: RESOURCES,
    },
    notation: {
      rhythmMode: TabRhythmMode.ShowWithBars,
      rhythmHeight: 14,
      elements: new Map(HIDDEN.map((e) => [e, false])),
    },
    player: { enablePlayer: false, enableCursor: false },
  })
  api.postRenderFinished.on(() => {
    const lookup = api.renderer.boundsLookup
    if (lookup) onLayout(layoutFromBounds(lookup, score, host))
    if (import.meta.env.DEV)
      (window as unknown as { __tabLookup: unknown }).__tabLookup = lookup
  })
  api.renderScore(score, [0])

  return {
    setMode(next) {
      const layoutMode =
        next === 'page' ? LayoutMode.Page : LayoutMode.Horizontal
      if (api.settings.display.layoutMode === layoutMode) return
      api.settings.display.layoutMode = layoutMode
      api.updateSettings()
      api.render()
    },
    destroy: () => api.destroy(),
  }
}

type Lookup = NonNullable<AlphaTabApi['boundsLookup']>

// alphaTab's bounds as plain numbers, beats in the order songFromScore lists them
export function layoutFromBounds(
  lookup: Lookup,
  score: model.Score,
  host: HTMLElement,
): TabLayout {
  const systems: TabLayout['systems'] = []
  const bars: TabLayout['bars'] = []
  lookup.staffSystems.forEach((sys, s) => {
    const first = sys.bars[0]
    const last = sys.bars.at(-1)
    systems.push({
      y: sys.visualBounds.y,
      h: sys.visualBounds.h,
      staffY: first?.lineAlignedBounds.y ?? sys.realBounds.y,
      staffH: first?.lineAlignedBounds.h ?? sys.realBounds.h,
      firstBar: (first?.index ?? 0) + 1,
      lastBar: (last?.index ?? 0) + 1,
    })
    for (const mb of sys.bars)
      bars[mb.index] = {
        bar: mb.index + 1,
        system: s,
        x: mb.realBounds.x,
        w: mb.realBounds.w,
      }
  })
  const beats: TabLayout['beats'] = []
  score.tracks[0]?.staves[0]?.bars.forEach((bar, b) => {
    for (const beat of bar.voices[0]?.beats ?? []) {
      const bb = lookup.findBeat(beat)
      beats.push({ x: bb ? bb.onNotesX : (bars[b]?.x ?? 0), bar: b + 1 })
    }
  })
  return {
    width: host.scrollWidth,
    height: host.scrollHeight,
    systems,
    bars,
    beats,
  }
}
