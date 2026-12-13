// The practice-screen tour: one idea per step, each pointing at the real control
// (data-tour="…" on the element); the first target found on screen wins
export type SampleId = 'frame' | 'now' | 'next' | 'verdict' | 'first'

export type StepContext = {
  target: string | null // which target was found on screen
  firstBeat: string // describeBeat of the song's first beat, '' for none
}

export type TourStep = {
  id: string
  targets: string[] // data-tour names; [] = no highlight, the card in the middle
  union?: boolean // highlight every target found together
  title: string
  body: string | ((c: StepContext) => string)
  still?: string // added with reduced motion, where the example looks different
  sample?: SampleId
  action?: 'wait-on' // a button in the card that switches on "Czekaj na mnie"
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'frame',
    targets: ['stage'],
    title: 'Gitara w kadrze',
    body: 'Kamera ma widzieć cały gryf, od główki do miejsca, gdzie gryf łączy się z pudłem. Gdy aplikacja go złapie, obrys gryfu raz mignie, a w pasku pod obrazem pojawi się „Gryf: złapany”.',
    sample: 'frame',
  },
  {
    id: 'now',
    targets: ['stage'],
    title: 'Biała kropka: graj tutaj',
    body: 'Przyciśnij strunę w miejscu kropki. Cyfra to palec ręki na gryfie: 1 wskazujący, 2 środkowy, 3 serdeczny, 4 mały. Pierścień tuż za siodełkiem to pusta struna, szarpiesz ją bez przyciskania.',
    sample: 'now',
  },
  {
    id: 'next',
    targets: ['stage'],
    title: 'Szary pierścień: następna nuta',
    body: 'Kropka w środku pokazuje, gdzie stanie palec. Biały łuk obiega pierścień i domyka się dokładnie wtedy, gdy trzeba zagrać. Wtedy pierścień zamienia się w białą kropkę.',
    still:
      'Przy ograniczonym ruchu łuku nie ma, a w pierścieniu stoi numer palca.',
    sample: 'next',
  },
  {
    id: 'verdict',
    targets: ['stage'],
    title: 'Ptaszek i krzyżyk to ocena',
    body: 'Ptaszek: dobrze. Krzyżyk miga chwilę, gdy palec stoi gdzie indziej albo mikrofon nie usłyszał tej nuty. Potem wraca biała kropka: popraw palec i zagraj jeszcze raz. Krzyżyk nie znaczy „nie graj” jak na diagramach chwytów.',
    sample: 'verdict',
  },
  {
    id: 'first',
    targets: ['notes-now', 'stage'],
    title: 'Od tego zaczynasz',
    body: ({ target, firstBeat }) => {
      const what = firstBeat
        ? `Pierwsze uderzenie tej piosenki to ${firstBeat}.`
        : 'Kursor stoi na początku piosenki.'
      return target === 'notes-now'
        ? `${what} Panel „Teraz” pokazuje je jako tabulaturę, a „Dalej” to, co przyjdzie po nim.`
        : `${what} Na Twoim gryfie zobaczysz je tak jak tutaj.`
    },
    sample: 'first',
  },
  {
    id: 'play',
    targets: ['transport-play', 'tempo'],
    union: true,
    title: 'Start, pauza i tempo',
    body: 'Spacja albo duży przycisk zaczyna i zatrzymuje. Strzałki ← → przesuwają o jedną nutę. Tempo startuje od 60%: zwolnij, gdy nie nadążasz, klawisze − i + zmieniają je o 5%.',
  },
  {
    id: 'wait',
    targets: ['wait'],
    title: 'Czekaj na mnie',
    body: 'Piosenka staje na każdej nucie i czeka, aż ją zagrasz. Rusza, gdy mikrofon usłyszy dźwięk albo kamera zobaczy palce na miejscu, a Enter przepuszcza od razu. Na początek to najlepszy tryb.',
    action: 'wait-on',
  },
  {
    id: 'loop',
    targets: ['loop'],
    title: 'Pętla A–B',
    body: 'Powtarza w kółko sekcję, w której jesteś. Własny fragment zaznaczysz, przeciągając po taktach na tabulaturze, a klawisze [ i ] ustawiają początek i koniec.',
  },
  {
    id: 'toggles',
    targets: ['view-toggles'],
    title: 'Lustro, Gryf, Mikrofon',
    body: 'Pełna kropka przy przycisku znaczy włączone, pusta wyłączone. Lustro odbija obraz, Gryf rysuje znaczki i sprawdza palce, a Mikrofon słucha, czy nuta zabrzmiała.',
  },
  {
    id: 'legend',
    targets: ['legend-button', 'help'],
    title: 'Znaczki zawsze pod ręką',
    body: 'Tu sprawdzisz, co znaczy każdy znaczek. Samouczek włączysz znowu przyciskiem „?” na dole ekranu. Spróbujesz teraz zagrać pierwsze uderzenie?',
  },
]

export function stepBody(step: TourStep, c: StepContext): string {
  return typeof step.body === 'function' ? step.body(c) : step.body
}
