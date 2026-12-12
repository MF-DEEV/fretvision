export type CameraInfo = { deviceId: string; label: string }

// Desk View is a cropped top-down view, never the right default
const isDeskView = (label: string) => /desk view/i.test(label)

export function pickCamera(
  cameras: CameraInfo[],
  savedId: string | null,
): string | null {
  if (cameras.length === 0) return null
  if (savedId && cameras.some((c) => c.deviceId === savedId)) return savedId
  const iphone = cameras.find(
    (c) => /iphone/i.test(c.label) && !isDeskView(c.label),
  )
  return (iphone ?? cameras[0]).deviceId
}

// Maps RMS amplitude to 0..1 on a -60..0 dB scale
export function rmsToLevel(rms: number): number {
  if (!(rms > 0)) return 0
  const db = 20 * Math.log10(rms)
  return Math.min(1, Math.max(0, (db + 60) / 60))
}

export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sum = 0
  for (const s of samples) sum += s * s
  return Math.sqrt(sum / samples.length)
}

export function mediaErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  switch (name) {
    case 'NotAllowedError':
      return 'Brak zgody na dostęp. Zezwól w ustawieniach przeglądarki i odśwież.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Nie znaleziono urządzenia.'
    case 'NotReadableError':
      return 'Urządzenie jest zajęte przez inną aplikację.'
    default:
      return err instanceof Error ? err.message : String(err)
  }
}
