// Debug drawing: detected hands, the fretting hand's fingertips and where they map
import type { FingerFrame } from './useFingerCheck'

const BONES = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [0, 17, 18, 19, 20],
  [5, 9, 13, 17],
]

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  mirror: boolean,
) {
  ctx.save()
  ctx.translate(x, y)
  if (mirror) ctx.scale(-1, 1)
  ctx.strokeText(s, 0, 0)
  ctx.fillText(s, 0, 0)
  ctx.restore()
}

export function drawFingerFrame(
  ctx: CanvasRenderingContext2D,
  f: FingerFrame,
  mirror: boolean,
) {
  const lw = Math.max(1.5, f.width / 900)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  f.hands.forEach((hand, i) => {
    const fretting = i === f.hand
    ctx.strokeStyle = fretting
      ? 'rgba(255,255,255,0.8)'
      : 'rgba(255,255,255,0.3)'
    ctx.lineWidth = lw
    for (const bone of BONES) {
      ctx.beginPath()
      bone.forEach((k, j) => {
        const [x, y] = hand.points[k]
        if (j) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      })
      ctx.stroke()
    }
  })
  ctx.font = `600 ${Math.round(lw * 9)}px ui-monospace, monospace`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'bottom'
  ctx.lineWidth = lw * 2.5
  ctx.strokeStyle = '#000000'
  for (const t of f.tips) {
    const [x, y] = t.px
    ctx.beginPath()
    ctx.arc(x, y, lw * 4, 0, Math.PI * 2)
    ctx.fillStyle = t.onBoard ? '#ffffff' : 'rgba(255,255,255,0.35)'
    ctx.fill()
    ctx.lineWidth = lw
    ctx.stroke()
    ctx.lineWidth = lw * 2.5
    ctx.fillStyle = t.onBoard ? '#ffffff' : 'rgba(255,255,255,0.5)'
    const label = t.onBoard
      ? `${t.finger}: s${t.string} f${t.fret}`
      : `${t.finger}: -`
    text(ctx, label, x + (mirror ? -1 : 1) * lw * 6, y - lw * 5, mirror)
  }
}
