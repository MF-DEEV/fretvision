import { useEffect, useId } from 'react'
import { cn } from '@/lib/utils'

// The fretvision mark (docs/brand): a camera frame over a neck. Two strings fan out
// toward the viewer, one fret wire, and the finger dot that doubles as the lens.
// Drawn as a tile in currentColor with the strings and dot painted in --brand-ink
// (the colour of whatever sits behind it), so the parts can move on hover.
const GEOMETRY = {
  // 24 px and up
  regular: {
    strings: ['0,93 256,73 256,95 0,115', '0,149 256,169 256,191 0,171'],
    fret: [79, 26],
    dot: [176, 132, 44, 58],
  },
  // 16-24 px: heavier lines so they survive the pixel grid
  small: {
    strings: ['0,89 256,69 256,99 0,119', '0,145 256,165 256,195 0,175'],
    fret: [73, 34],
    dot: [176, 132, 46, 62],
  },
} as const

export function BrandMark({
  className,
  small = false,
}: {
  className?: string
  small?: boolean
}) {
  const clip = useId()
  const g = small ? GEOMETRY.small : GEOMETRY.regular
  const [cx, cy, r, gap] = g.dot
  return (
    <svg
      viewBox="0 0 256 256"
      aria-hidden="true"
      data-slot="brand-mark"
      className={cn('brand-mark size-6 shrink-0', className)}
    >
      <defs>
        <clipPath id={clip}>
          <rect width="256" height="256" rx="60" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="256" height="256" rx="60" fill="currentColor" />
        <g fill="var(--brand-ink, var(--background))">
          {g.strings.map((points, i) => (
            <polygon key={points} points={points} data-string={i} />
          ))}
          <rect x={g.fret[0]} width={g.fret[1]} height="256" />
        </g>
        <circle cx={cx} cy={cy} r={gap} fill="currentColor" />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="var(--brand-ink, var(--background))"
          data-dot=""
        />
      </g>
    </svg>
  )
}

// "fretvision" in IBM Plex Sans 600 as outlines; the first i has a dot (the finger
// now), the second a ring (the note coming next). Source: docs/brand/fv-wordmark.svg
const WORDMARK =
  'M20.6 0V-86.2H4.8V-107.1H20.6V-122.3Q20.6 -136.5 28.1 -144.1Q35.7 -151.7 50.1 -151.7H68.7V-130.8H46.8V-107.1H68.7V-86.2H46.8V0Z M108 0H81.7V-107.1H108V-84.9H109Q110.4 -90.6 113.9 -95.6Q117.3 -100.7 123.1 -103.9Q128.9 -107.1 137.4 -107.1H143V-82.3H134.8Q126 -82.3 120 -80.5Q114 -78.7 111 -75.1Q108 -71.5 108 -65.5Z M199.5 2.5Q183.7 2.5 172.4 -4.4Q161.1 -11.3 155.1 -23.9Q149.1 -36.5 149.1 -53.6Q149.1 -70.6 155 -83.1Q160.8 -95.7 171.9 -102.6Q183 -109.5 198.7 -109.5Q215.4 -109.5 226.2 -102.2Q236.9 -94.8 242.2 -82.5Q247.4 -70.2 247.4 -55.6V-46.9H176.3V-44.3Q176.3 -32.7 182.8 -25.6Q189.4 -18.5 202.3 -18.5Q212.1 -18.5 218.4 -22.7Q224.7 -26.8 229.5 -33L243.7 -17.2Q237.1 -8.3 225.7 -2.9Q214.4 2.5 199.5 2.5ZM199.1 -89.7Q192.2 -89.7 187 -86.6Q181.9 -83.4 179.1 -77.8Q176.3 -72.2 176.3 -64.7V-63.1H220.1V-65.1Q220.1 -72.5 217.7 -78Q215.3 -83.5 210.6 -86.6Q205.9 -89.7 199.1 -89.7Z M317.7 0H298.9Q285.4 0 278.3 -7.1Q271.2 -14.2 271.2 -27.3V-86.2H255.4V-107.1H263.6Q269.5 -107.1 271.7 -109.8Q273.9 -112.5 273.9 -118V-136.3H297.4V-107.1H319.3V-86.2H297.4V-20.9H317.7Z M391.1 0H360L324.2 -107.1H350.2L365 -61L375.5 -22.9H376.9L387.4 -61L402.1 -107.1H427Z M465.5 0H439.3V-107.1H465.5Z M525.6 2.5Q510.3 2.5 499.9 -2.7Q489.4 -7.9 481.3 -17.2L497.4 -32.7Q503.2 -26 510.4 -22.1Q517.5 -18.3 526.7 -18.3Q536.1 -18.3 540.3 -21.6Q544.5 -24.8 544.5 -30.6Q544.5 -35.3 541.5 -38.1Q538.5 -40.8 531.4 -41.8L520.7 -43.2Q509.3 -44.8 501.3 -48.7Q493.3 -52.6 489.2 -59.3Q485.1 -65.9 485.1 -75.6Q485.1 -91.3 496.2 -100.4Q507.3 -109.5 525.7 -109.5Q536.2 -109.5 543.6 -107.6Q551.1 -105.6 556.8 -101.8Q562.5 -98 567.5 -92.7L552 -77.2Q547.4 -82.3 540.8 -85.5Q534.3 -88.8 526.5 -88.8Q518.1 -88.8 514.2 -85.8Q510.2 -82.7 510.2 -77.6Q510.2 -72.3 513.4 -69.6Q516.6 -66.9 524.2 -65.7L535.1 -64.2Q552.7 -61.8 561.2 -53.9Q569.7 -46 569.7 -32.6Q569.7 -22.3 564.2 -14.4Q558.8 -6.4 548.9 -2Q539 2.5 525.6 2.5Z M613.9 0H587.7V-107.1H613.9Z M681.5 2.5Q666.2 2.5 655.1 -4.4Q644 -11.3 637.9 -23.9Q631.9 -36.5 631.9 -53.6Q631.9 -70.9 637.9 -83.3Q644 -95.8 655.1 -102.7Q666.2 -109.5 681.5 -109.5Q696.8 -109.5 707.9 -102.7Q719.1 -95.8 725.1 -83.3Q731.1 -70.9 731.1 -53.6Q731.1 -36.5 725.1 -23.9Q719.1 -11.3 707.9 -4.4Q696.8 2.5 681.5 2.5ZM681.5 -18.7Q691.8 -18.7 697.7 -25.1Q703.7 -31.5 703.7 -43.6V-63.5Q703.7 -75.7 697.7 -82Q691.8 -88.3 681.5 -88.3Q671.4 -88.3 665.4 -82Q659.3 -75.7 659.3 -63.5V-43.6Q659.3 -31.5 665.4 -25.1Q671.4 -18.7 681.5 -18.7Z M775.4 0H749.2V-107.1H775.4V-89.1H776.6Q779.7 -97.7 786.9 -103.6Q794 -109.5 806.5 -109.5Q822.9 -109.5 831.8 -98.6Q840.6 -87.6 840.6 -67.6V0H814.4V-65Q814.4 -76.3 810.3 -82.1Q806.2 -87.8 796.8 -87.8Q791.4 -87.8 786.5 -86Q781.7 -84.1 778.6 -80.3Q775.4 -76.5 775.4 -70.8Z'
const TITTLE_DOT =
  'M436.1 -136.7a16.3 16.3 0 1 0 32.5 0a16.3 16.3 0 1 0 -32.5 0Z'
const TITTLE_RING =
  'M584.5 -136.7a16.3 16.3 0 1 0 32.5 0a16.3 16.3 0 1 0 -32.5 0ZM594.6 -136.7a6.2 6.2 0 1 1 12.4 0a6.2 6.2 0 1 1 -12.4 0Z'

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="4 -154 838 158"
      aria-hidden="true"
      data-slot="wordmark"
      className={cn('h-4 w-auto shrink-0', className)}
    >
      <path fill="currentColor" d={WORDMARK} />
      <path fill="currentColor" d={TITTLE_DOT} />
      <path fill="currentColor" fillRule="evenodd" d={TITTLE_RING} />
    </svg>
  )
}

// Fades out the boot screen from index.html once real content has painted
export function BootDone() {
  useEffect(() => {
    const boot = document.getElementById('boot')
    if (!boot) return
    const id = requestAnimationFrame(() => {
      boot.classList.add('done')
      setTimeout(() => boot.remove(), 400)
    })
    return () => cancelAnimationFrame(id)
  }, [])
  return null
}
