// One Euro filter (Casiez et al.): smooths jitter when still, follows fast moves quickly
export type OneEuroOptions = {
  minCutoff: number
  beta: number
  dCutoff: number
}

const alpha = (cutoff: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * cutoff)
  return 1 / (1 + tau / dt)
}

export class OneEuro {
  private x: number | null = null
  private dx = 0
  private t: number | null = null
  private o: OneEuroOptions
  constructor(o: OneEuroOptions) {
    this.o = o
  }

  filter(value: number, timeS: number): number {
    if (this.x === null || this.t === null || timeS <= this.t) {
      this.x = value
      this.t = timeS
      return value
    }
    const dt = timeS - this.t
    const rawDx = (value - this.x) / dt
    this.dx += alpha(this.o.dCutoff, dt) * (rawDx - this.dx)
    const cutoff = this.o.minCutoff + this.o.beta * Math.abs(this.dx)
    this.x += alpha(cutoff, dt) * (value - this.x)
    this.t = timeS
    return this.x
  }

  reset() {
    this.x = null
    this.t = null
    this.dx = 0
  }
}

// One filter per coordinate of a fixed-size point list
export class PointsFilter {
  private filters: OneEuro[]
  constructor(count: number, o: OneEuroOptions) {
    this.filters = Array.from({ length: count * 2 }, () => new OneEuro(o))
  }
  filter(points: [number, number][], timeS: number): [number, number][] {
    return points.map(([x, y], i) => [
      this.filters[2 * i].filter(x, timeS),
      this.filters[2 * i + 1].filter(y, timeS),
    ])
  }
  reset() {
    this.filters.forEach((f) => f.reset())
  }
}
