// English texts. Typed as `Messages` (the shape of pl.ts): a key missing here, or one
// that pl.ts does not have, fails the typecheck.
import type { LegendId } from '../tutorial/samples'
import type { TourStepId } from '../tutorial/steps'
import type { LegendText, Messages, StepText } from './pl'
import { enPlural } from './plural'

const counted = (n: number, one: string, other: string) =>
  `${n} ${enPlural(n, one, other)}`

const bars = (first: number, last: number) =>
  first === last ? `bar ${first}` : `bars ${first}–${last}`

const FINGER = ['', 'index', 'middle', 'ring', 'little']

const stringName = (s: number) =>
  s === 1
    ? 'the thinnest string'
    : s === 6
      ? 'the thickest string'
      : `string ${s}`

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

const tourSteps: Record<TourStepId, StepText> = {
  frame: {
    title: 'Guitar in the frame',
    body: 'The camera should see the whole neck, from the headstock to where it meets the body. When the app finds it, its outline flashes once and the bar under the picture shows “Neck: found”.',
    still: null,
  },
  now: {
    title: 'White dot: play here',
    body: 'Press the string where the dot is. The number is a finger of your fretting hand: 1 index, 2 middle, 3 ring, 4 little. A ring just past the nut is an open string: pluck it without pressing.',
    still: null,
  },
  next: {
    title: 'Grey ring: next note',
    body: 'The dot inside shows where your finger goes. A white arc runs around the ring and closes exactly when it is time to play. Then the ring turns into a white dot.',
    still:
      'With reduced motion there is no arc, and the ring shows the finger number.',
  },
  verdict: {
    title: 'Check and cross show how you did',
    body: 'A check means right. A cross shows for a moment when your finger is somewhere else or the microphone missed the note. Then the white dot comes back: fix your finger and play again. It does not mean “don’t play” as on chord charts.',
    still: null,
  },
  first: {
    title: 'Start here',
    body: ({ target, firstBeat }) => {
      const what = firstBeat
        ? `To start, play ${firstBeat}.`
        : 'Start with what the marks on the neck show.'
      return target === 'notes-now'
        ? `${what} The “Now” panel shows the same as tab, and “Next” shows what comes after it.`
        : `${what} You will see the same marks on your own neck.`
    },
    still: null,
  },
  play: {
    title: 'Play, pause and tempo',
    body: 'Space or the big button starts and stops. The ← → arrows move one note. Tempo starts at 60%, and the slider or the − and + keys change it in 5% steps.',
    still: null,
  },
  wait: {
    title: 'Wait for me',
    body: 'The song stops on every note and waits for you to play it. It moves on when the microphone hears the note or the camera sees your fingers in place, and Enter lets it through at once. The best mode to start with.',
    still: null,
  },
  loop: {
    title: 'A–B loop',
    body: 'Repeats the section you are in, over and over. To loop your own part, drag across bars on the tab, or set its start and end with the [ and ] keys.',
    still: null,
  },
  toggles: {
    title: 'Mirror, Neck, Mic',
    body: 'A filled dot on a button means on, an empty one off. Mirror flips the picture, Neck draws the marks and checks your fingers, and Mic listens for whether the note sounded.',
    still: null,
  },
  legend: {
    title: 'The marks, always at hand',
    body: 'Check here what each mark means. The “?” button at the bottom of the screen starts the tutorial again. Want to try the first beat now?',
    still: null,
  },
}

const legendRows: Record<LegendId, LegendText> = {
  dot: {
    title: 'Play here',
    text: 'Press the string here. The number is the finger: 1 index, 2 middle, 3 ring, 4 little.',
    still: null,
  },
  open: {
    title: 'Open string',
    text: 'A ring just past the nut. Pluck the string without pressing it.',
    still: null,
  },
  next: {
    title: 'Next note',
    text: 'The white arc closes when it is time to play. The dot inside is where your finger goes.',
    still: 'The number in the ring is the finger you play with next.',
  },
  correct: {
    title: 'Right',
    text: 'Your finger is in place or the microphone heard the note.',
    still: null,
  },
  wrong: {
    title: 'Wrong spot',
    text: 'Shows for a moment when your finger is somewhere else, rests on an open string, or the microphone missed the note. Then the white dot comes back: play again.',
    still: null,
  },
  dim: {
    title: 'Dimmed',
    text: 'The guitar is moving too fast. The marks stay where the neck was last clearly seen.',
    still: null,
  },
}

export const en: Messages = {
  decimal: '.',

  common: {
    appSuffix: ' · fretvision',
    close: 'Close',
    back: 'Back',
    next: 'Next',
    skip: 'Skip',
    cancel: 'Cancel',
    save: 'Save',
    no: 'No',
    retry: 'Try again',
    settings: 'Settings',
    camera: 'Camera',
    noCameraFound: 'No camera found',
    mirror: 'Mirror',
    mirrorHint: 'Flips the picture like a mirror, which makes practice easier.',
    micLevel: 'Microphone level',
    micError: (message) => `Microphone: ${message}`,
    micOn: 'Turn on the microphone',
    cameraStarting: 'Starting the camera…',
    listening: 'Listening…',
    neckModelLoading: 'Loading the neck model…',
    searchingNeck: 'Looking for the neck…',
    noScore: 'no score',
  },

  units: {
    bars: (n) => counted(n, 'bar', 'bars'),
    barRange: bars,
    frets: (lo, hi) => (lo === hi ? `fret ${lo}` : `frets ${lo}–${hi}`),
    sessions: (n) => counted(n, 'session', 'sessions'),
    semitoneWord: (n) => enPlural(n, 'semitone', 'semitones'),
    centWord: (n) => enPlural(n, 'cent', 'cents'),
  },

  time: {
    today: 'today',
    yesterday: 'yesterday',
    daysAgo: (n) => `${n} days ago`,
    // "12 Dec", "2 Nov 2025"
    date: (day, month, year) =>
      `${day} ${MONTHS[month]}${year === null ? '' : ` ${year}`}`,
    // "1 h 20 min", "2 h"
    hours: (h, min) => (min ? `${h} h ${min} min` : `${h} h`),
  },

  keyNames: { space: 'Space' },

  nav: {
    label: 'Navigation',
    hint: 'Go to another part of the app',
    home: 'fretvision, library',
    practice: 'Practice',
    addSongFirst: 'Add a song first',
    library: 'Library',
    progress: 'Progress',
    search: 'search',
    collapse: 'collapse',
    toggleSidebar: 'Collapse or expand the sidebar',
  },

  palette: {
    title: 'Search songs',
    description: 'Type a title or artist and pick a song to practise',
    shortDescription: 'Type a title or artist',
    placeholder: 'Title or artist…',
    loading: 'Loading songs…',
    empty: 'Nothing matches. Try just the title or the artist.',
    pinned: 'Pinned',
    all: 'All songs',
    pinnedMark: 'pinned',
    move: 'select',
    open: 'practise',
    close: 'close',
  },

  library: {
    title: 'Library',
    songs: (n) => counted(n, 'song', 'songs'),
    search: 'Search songs',
    searchShort: 'Search songs…',
    errorTitle: 'Can’t load the song list',
    errorBody:
      'The dev server is not answering. Check that bun run dev is running and try again.',
    emptyTitle: 'The library is empty',
    emptyBody:
      'Put an .alphatex file in songs/public or songs/private and check again. Importing from Guitar Pro and from screenshots is still in the works.',
    emptyAction: 'Check again',
    foldersBefore: 'Songs are .alphatex files from the ',
    foldersAnd: ' and ',
    foldersAfter: ' folders.',
    pinned: 'Pinned',
    pinHint: 'Pin a song and it stays at the top of the list.',
    all: 'All songs',
    pin: (name) => `Pin ${name}`,
    unpin: (name) => `Unpin ${name}`,
    last: 'Last practised',
    continue: 'Keep practising',
    loading: 'Loading songs…',
  },

  stats: {
    unmeasured: (sessions) => `, ${sessions}, accuracy not measured yet`,
    best: (sessions, pct) => `, ${sessions}, best accuracy ${pct}`,
  },

  progress: {
    title: 'Progress',
    songs: 'Songs',
    sessions: 'Sessions',
    time: 'Practice time',
    hoursUnit: 'h',
    last: (day) => `practised ${day}`,
    rowLabel: (name, sessions, time, best) =>
      `${name}: ${sessions}, ${time}${best === null ? '' : `, best ${best}`}. Keep practising`,
    loop: (first, last) => `loop, ${bars(first, last)}`,
    toEnd: 'to the end',
    stopped: 'stopped early',
    tempo: (what, tempo) => `${what}, tempo ${tempo}%`,
    streak: (n) => `streak ${n}`,
    recent: 'Recent sessions',
    older: 'Show older',
    emptyTitle: 'Nothing here yet',
    emptyBody:
      'Play a song to the end or practise a loop. Your time, accuracy and recent sessions will show up here.',
    toLibrary: 'Go to the library',
  },

  practice: {
    title: 'Practice',
    notFound: 'Song not found',
    panel: 'Practice panel',
    tabStrip: 'Tab strip',
    position: (bar, total, beat, beats) =>
      `bar ${bar}/${total} · ${beat}/${beats}`,
    songError:
      'Can’t load this song. Go back to the library and pick another one.',
    sheetTitle: 'Sections and chords',
    sheetDescription: 'Song parts and the notes to play now and next',
    back: 'Back to the library',
    noCamera: 'No camera',
    viewGroup: 'Picture and sound',
    mirrorHint: 'Flip the picture like a mirror',
    neck: 'Neck',
    neckHint: 'Show fingers on the neck and check them',
    mic: 'Mic',
    micHint: 'Listen to the guitar through the microphone',
    hidePanel: 'Hide panel',
    showPanel: 'Show sections and chords',
    hit: (beat) => `Hit, note ${beat}`,
    miss: (beat) => `Missed, note ${beat}`,
  },

  status: {
    bar: 'Bar',
    note: 'Note',
    video: 'Video',
    fps: 'FPS',
    sound: 'Sound',
    model: 'Model',
    neck: 'Neck',
    hand: 'Hand',
    off: 'off',
    loading: 'loading…',
    missing: 'no file',
    error: 'error',
    searching: 'searching',
    locked: 'found',
    unsure: 'unsure',
  },

  notices: {
    modelMissing: 'No neck model. Train one and run ml/export_onnx.py.',
    modelError: (message) => `The neck model failed: ${message}`,
    waiting: 'Waiting for you to play',
    orPress: 'or press',
    tuningApplied: (shift) => `Your guitar sounds ${shift}, tuning adjusted`,
    undo: 'Undo',
    tuningAsk: (shift) => `Notes sound ${shift}. Adjust the tuning?`,
    adjust: 'Adjust',
    tuningTune: (heard, expected) =>
      `I hear ${heard} instead of ${expected}. Different tuning?`,
    calibrate: 'Calibrate',
    tooFast: 'Too fast, holding the last position',
    spokenSearching: 'Looking for the neck',
    spokenLocked: 'Neck found',
    spokenUnsure: 'Losing the neck, holding the last position',
  },

  media: {
    noCameraApi: 'This browser doesn’t give access to the camera.',
    cameraLost: 'The camera disconnected. Pick it again.',
    cameraN: (n) => `Camera ${n}`,
    noMicApi: 'This browser doesn’t give access to the microphone.',
    micLost: 'The microphone disconnected.',
    denied:
      'Access was not allowed. Allow it in the browser settings and reload.',
    notFound: 'Device not found.',
    busy: 'Another app is using the device.',
  },

  tuning: {
    title: 'Guitar tuning',
    button: 'Tuning',
    aria: (summary) => `Guitar tuning: ${summary}`,
    intro: 'The microphone checks what you play against it.',
    standard: 'Standard',
    calibrateHint:
      'Play the open strings one by one, starting with the thickest. You can also strum them all at once.',
    calibrate: 'Calibrate',
    micAndCalibrate: 'Turn on mic and calibrate',
    // "4 semitones higher", "1 semitone lower"
    shift: (semitones) => {
      const n = Math.abs(semitones)
      return `${n} ${enPlural(n, 'semitone', 'semitones')} ${semitones > 0 ? 'higher' : 'lower'}`
    },
  },

  transport: {
    play: 'Play',
    pause: 'Pause',
    tempo: 'Tempo',
    tempoHint: 'Slower or faster by 5%',
    loop: 'A–B loop',
    loopAria: (range) => `Loop, ${range}`,
    loopOff: 'Turn off the loop',
    loopHint: 'Loop this section or drag across bars',
    wait: 'Wait for me',
    waitShort: 'Wait',
    waitHint: 'The cursor waits until you play',
    prev: 'Previous note',
    next: 'Next note',
    aids: 'Practice aids',
    metronome: 'Metronome',
    countIn: 'Count-in',
    countInHint: 'Count 1-2-3-4 before the start',
    help: 'Help',
    fullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
  },

  panel: {
    rest: 'Rest',
    songEnd: 'End of the song',
    openString: (s) => `string ${s} open`,
    fretted: (s, fret, finger) => `string ${s}, fret ${fret}, finger ${finger}`,
    sections: 'Sections',
    sectionsLabel: 'Song sections',
    loopSection: (name) => `Loop ${name}`,
    loopOff: 'Turn off the loop',
    loopThis: 'Loop this section',
    chord: 'Chord',
    now: 'Now',
    next: 'Next',
  },

  sections: {
    start: 'Beginning',
    bars: (first, last) =>
      first === last ? `Bar ${first}` : `Bars ${first}–${last}`,
  },

  tab: {
    failed: 'Couldn’t draw the tab.',
    drawing: 'Drawing the tab…',
  },

  help: {
    title: 'Help',
    description: 'What the marks on the neck mean and which keys work.',
    marks: 'What the marks mean',
    keys: 'Shortcuts',
    keysNote:
      'They work anywhere on the practice screen, except in text fields.',
    tour: 'Start the tutorial again',
  },

  shortcuts: {
    toggle: 'Play and pause',
    step: 'Previous and next note',
    loop: 'Loop start and end at the current bar',
    tempo: 'Slower or faster by 5%',
    wait: 'Wait for me',
    confirm: 'Move on while the cursor waits',
    metronome: 'Metronome',
    fullscreen: 'Camera view in full screen',
    help: 'Help: marks and shortcuts',
  },

  boot: {
    label: 'Getting practice ready',
    title: 'Setting up practice',
    note: 'The first time, the models are downloaded. After that it starts faster.',
    ready: 'Ready',
    camera: 'Camera',
    tab: 'Tab',
    neckModel: 'Neck model',
    handModel: 'Hand model',
    cameraReady: 'ready',
    cameraFailed: 'failed',
    cameraStarting: 'starting',
    tabReady: 'ready',
    tabMissing: 'missing',
    tabLoading: 'loading',
    modelWaiting: 'waiting',
    modelOff: 'off',
    modelMissing: 'no file',
    modelFailed: 'failed',
    modelReady: 'ready',
    modelStarting: 'starting',
    modelDownloading: 'downloading',
  },

  summary: {
    micOff:
      'The microphone was off, so there was nothing to measure accuracy from. Turn it on next time.',
    nothingHeard:
      'The microphone didn’t hear any note it could judge. Play louder or sit closer to the microphone.',
    judged: (judged, visits, byMic, byFingers) =>
      `Judged ${judged} of ${counted(visits, 'beat', 'beats')}: ${byMic} by the microphone${
        byFingers ? `, ${byFingers} by the camera` : ''
      }.`,
    rest: ' The rest went unjudged and don’t count toward the score.',
    song: 'Song finished',
    loop: 'Loop finished',
    where: (song, where, tempo) =>
      `${song}${where ? `, ${where}` : ''}, tempo ${tempo}%`,
    time: 'Time',
    accuracy: 'Accuracy',
    streak: 'Longest streak',
    none: 'none',
    hardest: 'Hardest bars',
    loopBar: (bar, misses, judged) =>
      `Loop bar ${bar}: ${counted(misses, 'mistake', 'mistakes')} out of ${judged}`,
    bar: (bar) => `Bar ${bar}`,
    misses: (misses, judged) =>
      `${counted(misses, 'mistake', 'mistakes')} out of ${judged}`,
    loopIt: 'Loop',
    clean: 'Not a single mistake in the judged bars.',
    slower: '10% slower',
    again: 'Play again',
  },

  settings: {
    title: 'Settings',
    description: 'Saved right away, on this device.',
    language: 'Language',
    languageHint: 'Starts out matching your browser.',
    tuningIntro: 'The microphone checks what you play against it.',
    firstSteps: 'First steps',
    firstStepsHint: 'Camera, neck and microphone again, step by step.',
    rerun: 'Run setup again',
    cameraNames:
      'Camera names show up once the browser has had access to a camera.',
    overlay: 'On the neck',
    fingerNumbers: 'Finger numbers',
    fingerNumbersHint: 'The 1-4 on a dot says which finger to use.',
    noteNames: 'Note names',
    noteNamesHint: 'The note’s name above its dot, in your guitar’s tuning.',
    fretNumbers: 'Fret numbers',
    fretNumbersHint: 'A small 3, 5, 7, 9 and 12 above the neck.',
    strings: 'String lines',
    stringsHint: 'Dashed lines along the strings.',
    guitar: 'Guitar',
    right: 'Right-handed',
    left: 'Left-handed',
    leftHint:
      'Neck in your right hand. The neck model gets a flipped picture, and the fingers are checked on your right hand.',
    rightHint: 'Neck in your left hand, the right hand plucks.',
    models: 'Models',
    neck: 'Neck',
    hand: 'Hand',
    off: 'off',
    loading: 'loading…',
    missing: 'no file',
    error: 'error',
    perFrame: 'Time per video frame, averaged over the last few.',
    modelsLater:
      'The neck and hand models start with the camera on the practice screen. Their live timings show up there.',
    keys: 'Practice screen shortcuts',
  },

  wizard: {
    title: 'Setup',
    step: (n, of) => `Step ${n} of ${of}`,
    close: 'Close setup',
    finish: 'Go to the library',
    titles: [
      'Camera',
      'Get the whole neck in the frame',
      'Microphone and tuning',
      'All set',
    ],
    cameraBody:
      'An iPhone on a tripod works best, placed so it sees the whole neck. Pick it from the list if it didn’t turn on by itself.',
    noCamera:
      'Without a camera, the tab, the metronome and listening through the microphone still work. You can turn the camera on later in the settings.',
    neckBody:
      'From the nut to the 12th fret, with both edges of the neck. When the neck is found, its outline flashes once.',
    neckFound: 'Neck found. You can go on.',
    neckNoCamera:
      'Without a camera picture the neck can’t be found. Skip this step and come back to it later from the settings.',
    neckMissing:
      'The neck model file is missing (public/models), so this step can’t be done now. Skip it.',
    neckError: (message) => `The neck model didn’t start: ${message}`,
    almost: 'Almost there, hold the guitar still for a moment…',
    micBody:
      'The microphone listens for whether a note really sounded. First it measures your guitar’s tuning from the open strings.',
    micStarting: 'Starting the microphone…',
    noMic:
      'Without a microphone the dots still show what to play, but the sound isn’t checked. You can skip this step.',
    calibrateHint:
      'Play the open low E string, the thickest one, then the others. You can also strum them all at once.',
    saveSoFar: 'Save what I heard so far',
    saved: (summary) => `Tuning saved: ${summary}`,
    again: 'Measure again',
    doneBody:
      'Pick a song in the library. You can change all of this later in the settings.',
    camera: 'Camera',
    cameraSkipped: 'skipped, you can turn it on when you practise',
    neck: 'Neck',
    neckOk: 'found',
    neckNotYet: 'not checked yet',
    tuning: 'Tuning',
    tuningDefault: 'standard, not measured',
    tuningEarlier: (summary) => `${summary}, saved earlier`,
  },

  tour: {
    label: 'Tutorial',
    spoken: (n, of, title, body) => `Step ${n} of ${of}. ${title}. ${body}`,
    example: (title) => `Example: ${title}`,
    replay: 'Show again',
    waitOn: 'Turn on “Wait for me”',
    waitIsOn: 'On',
    notNow: 'Not now',
    try: 'Try it',
    steps: tourSteps,
  },

  // "fret 7 on the thinnest string with your index finger (1) and the thickest
  // string open"
  describe: {
    open: (string) => `${stringName(string)} open`,
    fretted: (fret, string, finger) => {
      const name = FINGER[finger]
      const by = name
        ? `with your ${name} finger (${finger})`
        : `with finger ${finger}`
      return `fret ${fret} on ${stringName(string)} ${by}`
    },
    and: ' and ',
  },

  legend: {
    title: 'What the marks mean',
    button: 'Legend',
    tour: 'Start the tutorial from the beginning',
    rows: legendRows,
  },

  coach: {
    title: 'First beat',
    waiting: (what) =>
      `Play ${what || 'what the marks show'}. The cursor is waiting for you.`,
    done: 'Got it. It waits like this on every note, and Space stops the song.',
    micOff: 'The microphone is off, so only the camera checks you.',
  },
}
