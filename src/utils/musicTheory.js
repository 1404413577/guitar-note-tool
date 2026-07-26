const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const STANDARD_TUNING_DISPLAY = [
  { name: 'e', midi: 64 },
  { name: 'B', midi: 59 },
  { name: 'G', midi: 55 },
  { name: 'D', midi: 50 },
  { name: 'A', midi: 45 },
  { name: 'E', midi: 40 }
];

const NAMED_STRING_MIDI = {
  e: 64,
  B: 59,
  G: 55,
  D: 50,
  A: 45,
  E: 40
};

const CHORDS = [
  { suffix: '', label: 'Major', intervals: [0, 4, 7], required: [0, 4] },
  { suffix: 'm', label: 'Minor', intervals: [0, 3, 7], required: [0, 3] },
  { suffix: '5', label: 'Power Chord', intervals: [0, 7], required: [0, 7] },
  { suffix: 'dim', label: 'Diminished', intervals: [0, 3, 6], required: [0, 3, 6] },
  { suffix: 'aug', label: 'Augmented', intervals: [0, 4, 8], required: [0, 4, 8] },
  { suffix: 'sus2', label: 'Suspended 2nd', intervals: [0, 2, 7], required: [0, 2] },
  { suffix: 'sus4', label: 'Suspended 4th', intervals: [0, 5, 7], required: [0, 5] },
  { suffix: '6', label: 'Major 6th', intervals: [0, 4, 7, 9], required: [0, 4, 9] },
  { suffix: 'm6', label: 'Minor 6th', intervals: [0, 3, 7, 9], required: [0, 3, 9] },
  { suffix: 'maj7', label: 'Major 7th', intervals: [0, 4, 7, 11], required: [0, 4, 11] },
  { suffix: '7', label: 'Dominant 7th', intervals: [0, 4, 7, 10], required: [0, 4, 10] },
  { suffix: 'm7', label: 'Minor 7th', intervals: [0, 3, 7, 10], required: [0, 3, 10] },
  { suffix: 'm7b5', label: 'Half-diminished', intervals: [0, 3, 6, 10], required: [0, 3, 6, 10] },
  { suffix: 'dim7', label: 'Diminished 7th', intervals: [0, 3, 6, 9], required: [0, 3, 6, 9] },
  { suffix: 'add9', label: 'Add 9', intervals: [0, 2, 4, 7], required: [0, 2, 4] },
  { suffix: '9', label: 'Dominant 9th', intervals: [0, 2, 4, 7, 10], required: [0, 2, 4, 10] }
];

const SCALES = [
  { name: 'Major Scale (自然大调)', intervals: [0, 2, 4, 5, 7, 9, 11] },
  { name: 'Natural Minor (自然小调)', intervals: [0, 2, 3, 5, 7, 8, 10] },
  { name: 'Harmonic Minor (和声小调)', intervals: [0, 2, 3, 5, 7, 8, 11] },
  { name: 'Major Pentatonic (大调五声)', intervals: [0, 2, 4, 7, 9] },
  { name: 'Minor Pentatonic (小调五声)', intervals: [0, 3, 5, 7, 10] },
  { name: 'Blues Scale (布鲁斯音阶)', intervals: [0, 3, 5, 6, 7, 10] },
  { name: 'Dorian (多利亚)', intervals: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Mixolydian (混合利底亚)', intervals: [0, 2, 4, 5, 7, 9, 10] }
];

const unique = values => [...new Set(values)];
const relativeIntervals = (pitchClasses, root) => unique(
  pitchClasses.map(pitchClass => (pitchClass - root + 12) % 12)
).sort((a, b) => a - b);

export const resolveStringBaseMidi = (name, index, stringCount = 6) => {
  const trimmedName = String(name || '').trim();
  if (Object.prototype.hasOwnProperty.call(NAMED_STRING_MIDI, trimmedName)) {
    return NAMED_STRING_MIDI[trimmedName];
  }

  if (stringCount === STANDARD_TUNING_DISPLAY.length) {
    return STANDARD_TUNING_DISPLAY[index]?.midi ?? null;
  }

  return null;
};

const collectActiveNotes = (parsedLines) => {
  const notes = [];
  parsedLines.forEach((stringData, stringIndex) => {
    const baseMidi = Number.isFinite(stringData.baseMidi)
      ? stringData.baseMidi
      : resolveStringBaseMidi(stringData.name, stringIndex, parsedLines.length);
    if (!Number.isFinite(baseMidi)) return;

    stringData.frets.forEach((marker, fretIndex) => {
      if (!String(marker || '').trim()) return;
      const fret = fretIndex + 1;
      const midi = baseMidi + fret;
      notes.push({ midi, pitchClass: midi % 12, stringIndex, fret });
    });
  });
  return notes;
};

const detectChords = (pitchClasses, bassPitchClass, noteNames) => {
  const candidates = [];

  pitchClasses.forEach(root => {
    const actualIntervals = relativeIntervals(pitchClasses, root);
    CHORDS.forEach(chord => {
      if (!chord.required.every(interval => actualIntervals.includes(interval))) return;

      const matched = chord.intervals.filter(interval => actualIntervals.includes(interval)).length;
      const missing = chord.intervals.length - matched;
      const extras = actualIntervals.filter(interval => !chord.intervals.includes(interval)).length;
      const coverage = matched / chord.intervals.length;
      const precision = matched / actualIntervals.length;
      const score = coverage * 50 + precision * 30 + 10
        + (bassPitchClass === root ? 10 : 4)
        - missing * 12 - extras * 6;

      if (score < 65) return;
      const rootName = noteNames[root];
      const bassName = noteNames[bassPitchClass];
      const inversion = bassPitchClass !== root ? `/${bassName}` : '';
      candidates.push({
        name: `${rootName}${chord.suffix}${inversion}`,
        label: chord.label,
        root: rootName,
        bass: bassName,
        score: Math.round(score),
        extras,
        missing
      });
    });
  });

  const bestScore = Math.max(0, ...candidates.map(candidate => candidate.score));
  return candidates
    .filter(candidate => candidate.score >= bestScore - 12)
    .sort((a, b) => b.score - a.score || a.extras - b.extras || a.missing - b.missing)
    .slice(0, 3);
};

const detectScales = (pitchClasses, noteNames) => {
  if (pitchClasses.length < 3) return [];
  const candidates = [];

  pitchClasses.forEach(root => {
    const actualIntervals = relativeIntervals(pitchClasses, root);
    SCALES.forEach(scale => {
      const matched = actualIntervals.filter(interval => scale.intervals.includes(interval)).length;
      const precision = matched / actualIntervals.length;
      const coverage = matched / scale.intervals.length;
      const score = precision * 65 + coverage * 35;
      if (precision < 0.999 || score < 72) return;
      candidates.push({ name: `${noteNames[root]} ${scale.name}`, score: Math.round(score) });
    });
  });

  return candidates.sort((a, b) => b.score - a.score).slice(0, 3);
};

export const analyzeFretboard = (parsedLines, options = {}) => {
  const activeNotes = collectActiveNotes(Array.isArray(parsedLines) ? parsedLines : []);
  if (activeNotes.length === 0) {
    return { chords: [], chordDetails: [], scales: [], scaleDetails: [], notes: [] };
  }

  const noteNames = options.preferFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const pitchClasses = unique(activeNotes.map(note => note.pitchClass)).sort((a, b) => a - b);
  const bassPitchClass = activeNotes.reduce((lowest, note) => note.midi < lowest.midi ? note : lowest).pitchClass;
  const chordDetails = detectChords(pitchClasses, bassPitchClass, noteNames);
  const scaleDetails = detectScales(pitchClasses, noteNames);

  return {
    notes: pitchClasses.map(pitchClass => noteNames[pitchClass]),
    chords: chordDetails.map(chord => chord.name),
    chordDetails,
    scales: scaleDetails.map(scale => scale.name),
    scaleDetails
  };
};
