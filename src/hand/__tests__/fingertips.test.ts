import { describe, expect, it } from 'vitest'
import { CLASSICAL, fretDistance } from '../../geometry/fretboard'
import { pressX, stringPointMm } from '../../vision/neckGeometry'
import {
  DEFAULT_TIP_MODEL,
  MAX_FRET,
  fretAt,
  locate,
  mapFingertips,
  mapHands,
  pickFrettingHand,
  stringCoord,
  type TipModel,
} from '../fingertips'
import { frontCamera } from './synthCamera'
import { handAt, handOn } from './synthHand'

const fx = (n: number) => fretDistance(n, CLASSICAL.scaleMm)

describe('board coordinates', () => {
  it('puts every string line on its integer coordinate', () => {
    for (const x of [5, 80, 200, 320])
      for (let s = 1; s <= 6; s++)
        expect(stringCoord(stringPointMm(s, x))).toBeCloseTo(s, 9)
  })
  it('finds the fret space behind each wire', () => {
    for (let f = 1; f <= 12; f++) {
      expect(fretAt(pressX(f))).toBe(f)
      expect(fretAt(fx(f))).toBe(f) // on the wire still counts for that fret
      expect(fretAt(fx(f) + 0.01)).toBe(f + 1)
    }
    expect(fretAt(-3)).toBe(0)
  })
  it('knows what is on the board', () => {
    expect(locate(stringPointMm(3, pressX(5)))).toMatchObject({
      string: 3,
      fret: 5,
      onBoard: true,
    })
    expect(locate([pressX(2), -60]).onBoard).toBe(false) // above the bass edge
    expect(locate([pressX(2), 60]).onBoard).toBe(false) // below the treble edge
    expect(locate([-4, 0]).onBoard).toBe(false) // behind the nut
    expect(locate([fx(MAX_FRET) + 5, 0]).onBoard).toBe(false)
    // clamps the nearest string at the edges
    expect(locate([pressX(2), -29]).string).toBe(6)
    expect(locate([pressX(2), 29]).string).toBe(1)
  })
})

describe('fingertips through a camera', () => {
  const cam = frontCamera()
  const chord = [
    { finger: 1, string: 2, fret: 1 },
    { finger: 2, string: 4, fret: 2 },
    { finger: 3, string: 5, fret: 3 },
  ] as const

  it('maps tips on the board to their string and fret (C major)', () => {
    const tips = mapFingertips(handOn(cam, [...chord]), cam.h)
    for (const c of chord)
      expect(tips.find((t) => t.finger === c.finger)).toMatchObject({
        string: c.string,
        fret: c.fret,
        onBoard: true,
      })
    expect(tips.find((t) => t.finger === 4)!.onBoard).toBe(false)
  })

  it('corrects the parallax of tips held above the board', () => {
    const lifted = handOn(cam, [{ finger: 2, string: 3, fret: 2 }], { z: 14 })
    const raw = mapFingertips(lifted, cam.h)[1]
    const model: TipModel = {
      ...DEFAULT_TIP_MODEL,
      heightMm: 14,
      focal1920: cam.focal,
    }
    const fixed = mapFingertips(lifted, cam.h, model)[1]
    const target = stringPointMm(3, pressX(2))
    const err = (p: number[]) => Math.hypot(p[0] - target[0], p[1] - target[1])
    // the camera sits on the treble side, so the raw tip lands towards the bass
    expect(raw.across).toBeGreaterThan(3.5)
    expect(err(raw.mm)).toBeGreaterThan(5)
    expect(err(fixed.mm)).toBeLessThan(0.01)
    expect(fixed).toMatchObject({ string: 3, fret: 2 })
  })

  it('moves the contact point back along the finger', () => {
    const hand = handOn(cam, [{ finger: 1, string: 4, fret: 3 }])
    const tip = mapFingertips(hand, cam.h)[0]
    const back = mapFingertips(hand, cam.h, {
      ...DEFAULT_TIP_MODEL,
      back: 0.5,
    })[0]
    expect(back.mm[1]).toBeGreaterThan(tip.mm[1]) // towards the treble side
    expect(back.px).toEqual(tip.px) // px stays the raw landmark
  })
})

describe('picking the fretting hand', () => {
  const cam = frontCamera()
  const fretting = handOn(cam, [
    { finger: 1, string: 3, fret: 1 },
    { finger: 2, string: 5, fret: 2 },
    { finger: 3, string: 4, fret: 2 },
  ])
  const strumming = handAt(cam, 560, 0) // over the soundhole

  it('takes the hand over the board whatever the order', () => {
    expect(pickFrettingHand([fretting, strumming], cam.h)).toBe(0)
    expect(pickFrettingHand([strumming, fretting], cam.h)).toBe(1)
    expect(mapHands([strumming, fretting], cam.h).hand).toBe(1)
  })
  it('ignores a lone strumming hand', () => {
    expect(pickFrettingHand([strumming], cam.h)).toBeNull()
    expect(mapHands([strumming], cam.h)).toEqual({ hand: null, tips: [] })
    expect(mapHands([], cam.h).hand).toBeNull()
  })
  it('lets handedness break a tie between two hands on the board', () => {
    const left = { ...fretting, label: 'Left' as const }
    const right = { ...fretting, label: 'Right' as const }
    expect(pickFrettingHand([right, left], cam.h)).toBe(1)
    expect(pickFrettingHand([right, left], cam.h, { fretHand: 'Right' })).toBe(
      0,
    )
  })
})
