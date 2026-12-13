// Polish texts: the source of truth for the shape of every dictionary. English
// (en.ts) is typed as `Messages`, so a missing or extra key there is a type error.
import type { LegendId } from '../tutorial/samples'
import type { StepContext, TourStepId } from '../tutorial/steps'
import { plPlural } from './plural'

export type StepText = {
  title: string
  body: string | ((c: StepContext) => string)
  still: string | null // added with reduced motion, where the example looks different
}

export type LegendText = {
  title: string
  text: string
  still: string | null // the text with reduced motion, where the mark looks different
}

const counted = (n: number, one: string, few: string, many: string) =>
  `${n} ${plPlural(n, one, few, many)}`

const bars = (first: number, last: number) =>
  first === last ? `takt ${first}` : `takty ${first}–${last}`

const FINGER = ['', 'wskazującym', 'środkowym', 'serdecznym', 'małym']

// "najcieńszej strunie", "strunie 3"
const onString = (s: number) =>
  s === 1
    ? 'najcieńszej strunie'
    : s === 6
      ? 'najgrubszej strunie'
      : `strunie ${s}`
const openString = (s: number) =>
  s === 1 ? 'najcieńszą strunę' : s === 6 ? 'najgrubszą strunę' : `strunę ${s}`

const tourSteps: Record<TourStepId, StepText> = {
  frame: {
    title: 'Gitara w kadrze',
    body: 'Kamera ma widzieć cały gryf, od główki do miejsca, gdzie łączy się z pudłem. Gdy aplikacja go złapie, jego obrys raz mignie, a w pasku pod obrazem pojawi się „Gryf: złapany”.',
    still: null,
  },
  now: {
    title: 'Biała kropka: graj tutaj',
    body: 'Przyciśnij strunę w miejscu kropki. Cyfra to palec ręki na gryfie: 1 wskazujący, 2 środkowy, 3 serdeczny, 4 mały. Pierścień tuż za siodełkiem to pusta struna, szarpiesz ją bez przyciskania.',
    still: null,
  },
  next: {
    title: 'Szary pierścień: następna nuta',
    body: 'Kropka w środku pokazuje, gdzie stanie palec. Biały łuk obiega pierścień i domyka się dokładnie wtedy, gdy trzeba zagrać. Wtedy pierścień zamienia się w białą kropkę.',
    still:
      'Przy ograniczonym ruchu łuku nie ma, a w pierścieniu stoi numer palca.',
  },
  verdict: {
    title: 'Ptaszek i krzyżyk to ocena',
    body: 'Ptaszek: dobrze. Krzyżyk pojawia się na chwilę, gdy palec stoi gdzie indziej albo mikrofon nie usłyszał tej nuty. Potem wraca biała kropka: popraw palec i zagraj jeszcze raz. Krzyżyk nie znaczy „nie graj” jak na diagramach chwytów.',
    still: null,
  },
  first: {
    title: 'Od tego zaczynasz',
    body: ({ target, firstBeat }) => {
      const what = firstBeat
        ? `Na początek zagraj ${firstBeat}.`
        : 'Zacznij od tego, co pokazują znaczki na gryfie.'
      return target === 'notes-now'
        ? `${what} Panel „Teraz” pokazuje to samo jako tabulaturę, a „Dalej” to, co przyjdzie potem.`
        : `${what} Na Twoim gryfie zobaczysz te same znaczki co tutaj.`
    },
    still: null,
  },
  play: {
    title: 'Start, pauza i tempo',
    body: 'Spacja albo duży przycisk zaczyna i zatrzymuje. Strzałki ← → przesuwają o jedną nutę. Tempo zaczyna od 60%, a suwak albo klawisze − i + zmieniają je co 5%.',
    still: null,
  },
  wait: {
    title: 'Czekaj na mnie',
    body: 'Piosenka staje na każdej nucie i czeka, aż ją zagrasz. Rusza, gdy mikrofon usłyszy dźwięk albo kamera zobaczy palce na miejscu, a Enter przepuszcza od razu. Na początek to najlepszy tryb.',
    still: null,
  },
  loop: {
    title: 'Pętla A–B',
    body: 'Powtarza w kółko sekcję, w której jesteś. Własny fragment zaznaczysz, przeciągając po taktach na tabulaturze, a klawisze [ i ] ustawiają początek i koniec.',
    still: null,
  },
  toggles: {
    title: 'Lustro, Gryf, Mikrofon',
    body: 'Pełna kropka przy przycisku znaczy włączone, pusta wyłączone. Lustro odbija obraz, Gryf rysuje znaczki i sprawdza palce, a Mikrofon słucha, czy nuta zabrzmiała.',
    still: null,
  },
  legend: {
    title: 'Znaczki zawsze pod ręką',
    body: 'Tu sprawdzisz, co znaczy każdy znaczek. Samouczek włączysz znowu przyciskiem „?” na dole ekranu. Spróbujesz teraz zagrać pierwsze uderzenie?',
    still: null,
  },
}

const legendRows: Record<LegendId, LegendText> = {
  dot: {
    title: 'Graj tutaj',
    text: 'Przyciśnij strunę w tym miejscu. Cyfra to palec: 1 wskazujący, 2 środkowy, 3 serdeczny, 4 mały.',
    still: null,
  },
  open: {
    title: 'Pusta struna',
    text: 'Pierścień tuż za siodełkiem. Szarpnij strunę bez przyciskania.',
    still: null,
  },
  next: {
    title: 'Następna nuta',
    text: 'Biały łuk domyka się wtedy, gdy trzeba zagrać. Kropka w środku to miejsce palca.',
    still: 'Numer w pierścieniu to palec, którym zagrasz za chwilę.',
  },
  correct: {
    title: 'Dobrze',
    text: 'Palec stoi na miejscu albo mikrofon usłyszał tę nutę.',
    still: null,
  },
  wrong: {
    title: 'Nie to miejsce',
    text: 'Pojawia się na chwilę, gdy palec jest gdzie indziej, leży na pustej strunie albo mikrofon nie usłyszał nuty. Potem wraca biała kropka: zagraj jeszcze raz.',
    still: null,
  },
  dim: {
    title: 'Przygaszone',
    text: 'Gitara rusza się za szybko. Znaczki zostają tam, gdzie ostatnio dobrze było widać gryf.',
    still: null,
  },
}

export const pl = {
  decimal: ',', // "7,8 MB"

  common: {
    appSuffix: ' · fretvision',
    close: 'Zamknij',
    back: 'Wstecz',
    next: 'Dalej',
    skip: 'Pomiń',
    cancel: 'Anuluj',
    save: 'Zapisz',
    no: 'Nie',
    retry: 'Spróbuj ponownie',
    settings: 'Ustawienia',
    camera: 'Kamera',
    noCameraFound: 'Nie widzę żadnej kamery',
    mirror: 'Lustro',
    mirrorHint: 'Obraz odbity jak w lustrze, tak się łatwiej ćwiczy.',
    micLevel: 'Poziom mikrofonu',
    micError: (message: string) => `Mikrofon: ${message}`,
    micOn: 'Włącz mikrofon',
    cameraStarting: 'Włączam kamerę…',
    listening: 'Słucham…',
    neckModelLoading: 'Ładuję model gryfu…',
    searchingNeck: 'Szukam gryfu…',
    noScore: 'bez oceny',
  },

  units: {
    bars: (n: number) => counted(n, 'takt', 'takty', 'taktów'),
    barRange: bars,
    frets: (lo: number, hi: number) =>
      lo === hi ? `próg ${lo}` : `progi ${lo}–${hi}`,
    sessions: (n: number) => counted(n, 'sesja', 'sesje', 'sesji'),
    semitoneWord: (n: number) => plPlural(n, 'półton', 'półtony', 'półtonów'),
    centWord: (n: number) => plPlural(n, 'cent', 'centy', 'centów'),
  },

  time: {
    today: 'dziś',
    yesterday: 'wczoraj',
    daysAgo: (n: number) => `${n} dni temu`,
    // "12 gru", "2 lis 2025"
    date: (day: number, month: number, year: number | null) =>
      `${day} ${
        [
          'sty',
          'lut',
          'mar',
          'kwi',
          'maj',
          'cze',
          'lip',
          'sie',
          'wrz',
          'paź',
          'lis',
          'gru',
        ][month]
      }${year === null ? '' : ` ${year}`}`,
    // "1 godz. 20 min", "2 godz."
    hours: (h: number, min: number) =>
      min ? `${h} godz. ${min} min` : `${h} godz.`,
  },

  keyNames: { space: 'Spacja' },

  nav: {
    label: 'Nawigacja',
    hint: 'Przejdź do innej części aplikacji',
    home: 'fretvision, biblioteka',
    practice: 'Ćwicz',
    addSongFirst: 'Najpierw dodaj piosenkę',
    library: 'Biblioteka',
    progress: 'Postępy',
    search: 'szukaj',
    collapse: 'zwiń',
    toggleSidebar: 'Zwiń albo rozwiń pasek boczny',
  },

  palette: {
    title: 'Szukaj piosenki',
    description: 'Wpisz tytuł albo wykonawcę i wybierz piosenkę do ćwiczenia',
    shortDescription: 'Wpisz tytuł albo wykonawcę',
    placeholder: 'Tytuł albo wykonawca…',
    loading: 'Wczytuję piosenki…',
    empty: 'Nic tu nie pasuje. Spróbuj samego tytułu albo wykonawcy.',
    pinned: 'Przypięte',
    all: 'Wszystkie',
    pinnedMark: 'przypięta',
    move: 'wybierz',
    open: 'ćwicz',
    close: 'zamknij',
  },

  library: {
    title: 'Biblioteka',
    songs: (n: number) => counted(n, 'piosenka', 'piosenki', 'piosenek'),
    search: 'Szukaj piosenki',
    searchShort: 'Szukaj piosenki…',
    errorTitle: 'Nie mogę pobrać listy piosenek',
    errorBody:
      'Serwer deweloperski nie odpowiada. Sprawdź, czy działa bun run dev, i spróbuj jeszcze raz.',
    emptyTitle: 'Biblioteka jest pusta',
    emptyBody:
      'Wrzuć plik .alphatex do folderu songs/public albo songs/private i sprawdź jeszcze raz. Import z Guitar Pro i ze zrzutów ekranu dopiero powstaje.',
    emptyAction: 'Sprawdź jeszcze raz',
    // "Piosenki to pliki .alphatex z folderów songs/public i songs/private."
    foldersBefore: 'Piosenki to pliki .alphatex z folderów ',
    foldersAnd: ' i ',
    foldersAfter: '.',
    pinned: 'Przypięte',
    pinHint: 'Przypnij piosenkę, a zostanie na górze listy.',
    all: 'Wszystkie',
    pin: (name: string) => `Przypnij: ${name}`,
    unpin: (name: string) => `Odepnij: ${name}`,
    last: 'Ostatnio ćwiczona',
    continue: 'Ćwicz dalej',
    loading: 'Wczytuję piosenki…',
  },

  stats: {
    unmeasured: (sessions: string) =>
      `, ${sessions}, trafność jeszcze niezmierzona`,
    best: (sessions: string, pct: string) =>
      `, ${sessions}, najlepsza trafność ${pct}`,
  },

  progress: {
    title: 'Postępy',
    songs: 'Piosenki',
    sessions: 'Sesje',
    time: 'Czas ćwiczenia',
    hoursUnit: 'godz.',
    last: (day: string) => `ostatnio ${day}`,
    rowLabel: (
      name: string,
      sessions: string,
      time: string,
      best: string | null,
    ) =>
      `${name}: ${sessions}, ${time}${best === null ? '' : `, najlepiej ${best}`}. Ćwicz dalej`,
    loop: (first: number, last: number) => `pętla, ${bars(first, last)}`,
    toEnd: 'do końca',
    stopped: 'przerwana',
    tempo: (what: string, tempo: number) => `${what}, tempo ${tempo}%`,
    streak: (n: number) => `seria ${n}`,
    recent: 'Ostatnie sesje',
    older: 'Pokaż starsze',
    emptyTitle: 'Na razie pusto',
    emptyBody:
      'Zagraj piosenkę do końca albo przećwicz pętlę. Czas, trafność i ostatnie sesje pojawią się tutaj.',
    toLibrary: 'Do biblioteki',
  },

  practice: {
    title: 'Ćwiczenie',
    notFound: 'Nie ma takiej piosenki',
    panel: 'Panel ćwiczenia',
    tabStrip: 'Pasek tabulatury',
    position: (bar: number, bars: number, beat: number, beats: number) =>
      `takt ${bar}/${bars} · ${beat}/${beats}`,
    songError:
      'Nie mogę wczytać tej piosenki. Wróć do biblioteki i wybierz inną.',
    sheetTitle: 'Sekcje i chwyty',
    sheetDescription: 'Części piosenki i nuty do zagrania teraz i za chwilę',
    back: 'Wróć do biblioteki',
    noCamera: 'Brak kamery',
    viewGroup: 'Obraz i dźwięk',
    mirrorHint: 'Odbij obraz jak w lustrze',
    neck: 'Gryf',
    neckHint: 'Pokazuj palce na gryfie i sprawdzaj chwyt',
    mic: 'Mikrofon',
    micHint: 'Słuchaj gitary przez mikrofon',
    hidePanel: 'Schowaj panel',
    showPanel: 'Pokaż sekcje i chwyty',
    hit: (beat: number) => `Trafione, nuta ${beat}`,
    miss: (beat: number) => `Nie trafione, nuta ${beat}`,
  },

  // the status bar under the camera image
  status: {
    bar: 'Takt',
    note: 'Nuta',
    video: 'Obraz',
    fps: 'FPS',
    sound: 'Dźwięk',
    model: 'Model',
    neck: 'Gryf',
    hand: 'Ręka',
    off: 'wył.',
    loading: 'ładuję…',
    missing: 'brak pliku',
    error: 'błąd',
    searching: 'szukam',
    locked: 'złapany',
    unsure: 'niepewny',
  },

  notices: {
    modelMissing: 'Brak modelu gryfu. Wytrenuj go i uruchom ml/export_onnx.py.',
    modelError: (message: string) => `Model gryfu nie działa: ${message}`,
    waiting: 'Czekam, aż zagrasz',
    orPress: 'albo naciśnij',
    tuningApplied: (shift: string) => `Gitara brzmi ${shift}, strój dopasowany`,
    undo: 'Cofnij',
    tuningAsk: (shift: string) => `Nuty brzmią ${shift}. Dopasować strój?`,
    adjust: 'Dopasuj',
    tuningTune: (heard: string, expected: string) =>
      `Słyszę ${heard} zamiast ${expected}. Inny strój gitary?`,
    calibrate: 'Dostrój',
    tooFast: 'Za szybko, trzymam ostatnią pozycję',
    spokenSearching: 'Szukam gryfu',
    spokenLocked: 'Gryf złapany',
    spokenUnsure: 'Gryf się wymyka, trzymam ostatnią pozycję',
  },

  media: {
    noCameraApi: 'Ta przeglądarka nie daje dostępu do kamery.',
    cameraLost: 'Kamera się rozłączyła. Wybierz ją ponownie.',
    cameraN: (n: number) => `Kamera ${n}`,
    noMicApi: 'Ta przeglądarka nie daje dostępu do mikrofonu.',
    micLost: 'Mikrofon się rozłączył.',
    denied:
      'Brak zgody na dostęp. Zezwól w ustawieniach przeglądarki i odśwież.',
    notFound: 'Nie znaleziono urządzenia.',
    busy: 'Urządzenie jest zajęte przez inną aplikację.',
  },

  tuning: {
    title: 'Strój gitary',
    button: 'Strój',
    aria: (summary: string) => `Strój gitary: ${summary}`,
    intro: 'Mikrofon porównuje z nim to, co grasz.',
    standard: 'Standardowy',
    calibrateHint:
      'Zagraj po kolei puste struny, od najgrubszej. Możesz też uderzyć wszystkie naraz.',
    calibrate: 'Dostrój',
    micAndCalibrate: 'Włącz mikrofon i dostrój',
    // "o 4 półtony wyżej", "o 1 półton niżej"
    shift: (semitones: number) => {
      const n = Math.abs(semitones)
      return `o ${n} ${plPlural(n, 'półton', 'półtony', 'półtonów')} ${semitones > 0 ? 'wyżej' : 'niżej'}`
    },
  },

  transport: {
    play: 'Start',
    pause: 'Pauza',
    tempo: 'Tempo',
    tempoHint: 'Tempo o 5%',
    loop: 'Pętla A–B',
    loopAria: (range: string) => `Pętla, ${range}`,
    loopOff: 'Wyłącz pętlę',
    loopHint: 'Zapętl tę sekcję albo przeciągnij po taktach',
    wait: 'Czekaj na mnie',
    waitShort: 'Czekaj',
    waitHint: 'Kursor czeka, aż zagrasz',
    prev: 'Poprzednia nuta',
    next: 'Następna nuta',
    aids: 'Pomoc w graniu',
    metronome: 'Metronom',
    countIn: 'Odliczanie',
    countInHint: 'Odliczanie 1-2-3-4 przed startem',
    help: 'Pomoc',
    fullscreen: 'Pełny ekran',
    exitFullscreen: 'Zamknij pełny ekran',
  },

  panel: {
    rest: 'Pauza',
    songEnd: 'Koniec piosenki',
    openString: (s: number) => `struna ${s} pusta`,
    fretted: (s: number, fret: number, finger: number) =>
      `struna ${s}, próg ${fret}, palec ${finger}`,
    sections: 'Sekcje',
    sectionsLabel: 'Sekcje piosenki',
    loopSection: (name: string) => `Zapętl: ${name}`,
    loopOff: 'Wyłącz pętlę',
    loopThis: 'Zapętl tę sekcję',
    chord: 'Chwyt',
    now: 'Teraz',
    next: 'Dalej',
  },

  sections: {
    start: 'Początek',
    bars: (first: number, last: number) =>
      first === last ? `Takt ${first}` : `Takty ${first}–${last}`,
  },

  tab: {
    failed: 'Nie udało się narysować tabulatury.',
    drawing: 'Rysuję tabulaturę…',
  },

  help: {
    title: 'Pomoc',
    description: 'Co znaczą znaczki na gryfie i które klawisze działają.',
    marks: 'Jak czytać znaczki',
    keys: 'Skróty',
    keysNote: 'Działają na całym ekranie ćwiczenia, poza polami tekstowymi.',
    tour: 'Przejdź samouczek jeszcze raz',
  },

  shortcuts: {
    toggle: 'Start i pauza',
    step: 'Poprzednia i następna nuta',
    loop: 'Początek i koniec pętli w bieżącym takcie',
    tempo: 'Tempo o 5%',
    wait: 'Czekaj na mnie',
    confirm: 'Przejdź dalej, gdy kursor czeka',
    metronome: 'Metronom',
    fullscreen: 'Obraz z kamery na pełnym ekranie',
    help: 'Pomoc: znaczki i skróty',
  },

  boot: {
    label: 'Przygotowanie ćwiczenia',
    title: 'Przygotowuję ćwiczenie',
    note: 'Za pierwszym razem pobieram modele, potem idzie szybciej.',
    ready: 'Gotowe',
    camera: 'Kamera',
    tab: 'Tabulatura',
    neckModel: 'Model gryfu',
    handModel: 'Model dłoni',
    // the state of a row; Polish words agree with the row's noun
    cameraReady: 'gotowa',
    cameraFailed: 'nie działa',
    cameraStarting: 'włączam',
    tabReady: 'gotowa',
    tabMissing: 'brak',
    tabLoading: 'wczytuję',
    modelWaiting: 'czekam',
    modelOff: 'wyłączony',
    modelMissing: 'brak pliku',
    modelFailed: 'nie działa',
    modelReady: 'gotowy',
    modelStarting: 'uruchamiam',
    modelDownloading: 'pobieram',
  },

  summary: {
    micOff:
      'Mikrofon był wyłączony, więc nie mam z czego policzyć trafności. Włącz go przy następnym podejściu.',
    nothingHeard:
      'Mikrofon nie usłyszał żadnej nuty, którą dałoby się ocenić. Zagraj głośniej albo usiądź bliżej mikrofonu.',
    judged: (
      judged: number,
      visits: number,
      byMic: number,
      byFingers: number,
    ) =>
      `Ocenione ${judged} z ${counted(visits, 'uderzenia', 'uderzeń', 'uderzeń')}: ${byMic} ze słuchu${
        byFingers ? `, ${byFingers} z kamery` : ''
      }.`,
    rest: ' Reszta przeszła bez oceny i nie liczy się do wyniku.',
    song: 'Piosenka zagrana',
    loop: 'Pętla zagrana',
    where: (song: string, where: string | null, tempo: number) =>
      `${song}${where ? `, ${where}` : ''}, tempo ${tempo}%`,
    time: 'Czas',
    accuracy: 'Trafność',
    streak: 'Najdłuższa seria',
    none: 'brak',
    hardest: 'Najtrudniejsze takty',
    loopBar: (bar: number, misses: number, judged: number) =>
      `Zapętl takt ${bar}: ${counted(misses, 'pomyłka', 'pomyłki', 'pomyłek')} na ${judged}`,
    bar: (bar: number) => `Takt ${bar}`,
    misses: (misses: number, judged: number) =>
      `${counted(misses, 'pomyłka', 'pomyłki', 'pomyłek')} na ${judged}`,
    loopIt: 'Zapętl',
    clean: 'Ani jednej pomyłki w ocenionych taktach.',
    slower: 'Wolniej o 10%',
    again: 'Jeszcze raz',
  },

  settings: {
    title: 'Ustawienia',
    description: 'Zapisują się od razu, na tym urządzeniu.',
    language: 'Język',
    languageHint: 'Na start taki jak w przeglądarce.',
    tuningIntro: 'Mikrofon porównuje z nim to, co grasz.',
    firstSteps: 'Pierwsze kroki',
    firstStepsHint: 'Kamera, gryf i mikrofon jeszcze raz, krok po kroku.',
    rerun: 'Uruchom kreator ponownie',
    cameraNames:
      'Nazwy kamer pojawią się, gdy przeglądarka raz dostanie do nich dostęp.',
    overlay: 'Na gryfie',
    fingerNumbers: 'Numery palców',
    fingerNumbersHint: 'Cyfra 1-4 na kropce mówi, którym palcem zagrać.',
    noteNames: 'Nazwy nut',
    noteNamesHint: 'Nazwa dźwięku nad kropką, w stroju twojej gitary.',
    fretNumbers: 'Numery progów',
    fretNumbersHint: 'Małe 3, 5, 7, 9 i 12 nad gryfem.',
    strings: 'Linie strun',
    stringsHint: 'Przerywane linie wzdłuż strun.',
    guitar: 'Gitara',
    right: 'Praworęczna',
    left: 'Leworęczna',
    leftHint:
      'Gryf w prawej ręce. Model gryfu dostaje odbity obraz, a palce sprawdzam na prawej dłoni.',
    rightHint: 'Gryf w lewej ręce, struny szarpie prawa.',
    models: 'Modele',
    neck: 'Gryf',
    hand: 'Ręka',
    off: 'wyłączony',
    loading: 'ładuję…',
    missing: 'brak pliku',
    error: 'błąd',
    perFrame: 'Czas na jedną klatkę obrazu, średnio z ostatnich.',
    modelsLater:
      'Modele gryfu i ręki ruszają razem z kamerą na ekranie ćwiczenia. Tam zobaczysz ich czasy na żywo.',
    keys: 'Skróty na ekranie ćwiczenia',
  },

  wizard: {
    title: 'Pierwsze kroki',
    step: (n: number, of: number) => `Krok ${n} z ${of}`,
    close: 'Zamknij kreator',
    finish: 'Przejdź do biblioteki',
    titles: [
      'Kamera',
      'Pokaż cały gryf w kadrze',
      'Mikrofon i strój',
      'Gotowe',
    ] as [string, string, string, string],
    cameraBody:
      'Najlepiej iPhone na statywie, tak żeby widział cały gryf. Wybierz go z listy, jeśli nie włączył się sam.',
    noCamera:
      'Bez kamery nadal działa tabulatura, metronom i słuchanie przez mikrofon. Kamerę włączysz później w ustawieniach.',
    neckBody:
      'Od siodełka do 12. progu, razem z obiema krawędziami gryfu. Gdy go znajdę, obrys raz mignie.',
    neckFound: 'Gryf złapany. Możesz iść dalej.',
    neckNoCamera:
      'Bez obrazu z kamery nie znajdę gryfu. Pomiń ten krok i wróć do niego później z ustawień.',
    neckMissing:
      'Nie ma pliku modelu gryfu (public/models), więc tego kroku nie da się teraz zrobić. Pomiń go.',
    neckError: (message: string) => `Model gryfu nie ruszył: ${message}`,
    almost: 'Prawie mam, potrzymaj gitarę chwilę nieruchomo…',
    micBody:
      'Mikrofon słucha, czy nuta naprawdę zabrzmiała. Najpierw zmierzę strój twojej gitary z pustych strun.',
    micStarting: 'Włączam mikrofon…',
    noMic:
      'Bez mikrofonu kropki dalej pokażą, co zagrać, tylko nie sprawdzę dźwięku. Możesz pominąć ten krok.',
    calibrateHint:
      'Zagraj pustą strunę E, tę najgrubszą, a potem kolejne. Możesz też uderzyć wszystkie naraz.',
    saveSoFar: 'Zapisz to, co już słyszę',
    saved: (summary: string) => `Strój zapisany: ${summary}`,
    again: 'Zmierz jeszcze raz',
    doneBody:
      'Wybierz piosenkę w bibliotece. Wszystko to zmienisz później w ustawieniach.',
    camera: 'Kamera',
    cameraSkipped: 'pominięta, włączysz ją przy ćwiczeniu',
    neck: 'Gryf',
    neckOk: 'złapany',
    neckNotYet: 'jeszcze nie sprawdzony',
    tuning: 'Strój',
    tuningDefault: 'standardowy, bez pomiaru',
    tuningEarlier: (summary: string) => `${summary}, zapisany wcześniej`,
  },

  tour: {
    label: 'Samouczek',
    spoken: (n: number, of: number, title: string, body: string) =>
      `Krok ${n} z ${of}. ${title}. ${body}`,
    example: (title: string) => `Przykład: ${title}`,
    replay: 'Pokaż jeszcze raz',
    waitOn: 'Włącz „Czekaj na mnie”',
    waitIsOn: 'Włączone',
    notNow: 'Nie teraz',
    try: 'Spróbuj',
    steps: tourSteps,
  },

  // a beat in words: "próg 7 na najcieńszej strunie palcem wskazującym (1) i pustą
  // najgrubszą strunę"
  describe: {
    open: (string: number) => `pustą ${openString(string)}`,
    fretted: (fret: number, string: number, finger: number) => {
      const name = FINGER[finger]
      const by = name ? `palcem ${name} (${finger})` : `palcem ${finger}`
      return `próg ${fret} na ${onString(string)} ${by}`
    },
    and: ' i ',
  },

  legend: {
    title: 'Jak czytać znaczki',
    button: 'Znaczki',
    tour: 'Przejdź samouczek od początku',
    rows: legendRows,
  },

  coach: {
    title: 'Pierwsze uderzenie',
    waiting: (what: string) =>
      `Zagraj ${what || 'to, co pokazują znaczki'}. Kursor stoi i czeka na Ciebie.`,
    done: 'Jest. Tak samo poczeka na każdą następną nutę, a spacja zatrzyma piosenkę.',
    micOff: 'Mikrofon jest wyłączony, więc ocenia tylko kamera.',
  },
}

export type Messages = typeof pl
