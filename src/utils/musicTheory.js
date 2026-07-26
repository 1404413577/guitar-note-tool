const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const DEGREE_NAMES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', '#5', '6', 'b7', '7'];

export const STANDARD_TUNING_DISPLAY = [
  { name: 'e', midi: 64 },
  { name: 'B', midi: 59 },
  { name: 'G', midi: 55 },
  { name: 'D', midi: 50 },
  { name: 'A', midi: 45 },
  { name: 'E', midi: 40 }
];

const NAMED_STRING_MIDI = { e: 64, B: 59, G: 55, D: 50, A: 45, E: 40 };

const CHORDS = [
  { suffix: '', label: '大三和弦', intervals: [0, 4, 7], required: [4] },
  { suffix: 'm', label: '小三和弦', intervals: [0, 3, 7], required: [3] },
  { suffix: '5', label: '强力和弦', intervals: [0, 7], required: [0, 7], missingThirdAllowed: true },
  { suffix: 'dim', label: '减三和弦', intervals: [0, 3, 6], required: [3, 6] },
  { suffix: 'aug', label: '增三和弦', intervals: [0, 4, 8], required: [4, 8] },
  { suffix: 'sus2', label: '挂二和弦', intervals: [0, 2, 7], required: [2, 7], missingThirdAllowed: true },
  { suffix: 'sus4', label: '挂四和弦', intervals: [0, 5, 7], required: [5, 7], missingThirdAllowed: true },
  { suffix: '6', label: '六和弦', intervals: [0, 4, 7, 9], required: [4, 9] },
  { suffix: 'm6', label: '小六和弦', intervals: [0, 3, 7, 9], required: [3, 9] },
  { suffix: 'maj7', label: '大七和弦', intervals: [0, 4, 7, 11], required: [4, 11], allowRootOmission: true },
  { suffix: '7', label: '属七和弦', intervals: [0, 4, 7, 10], required: [4, 10], allowRootOmission: true },
  { suffix: 'm7', label: '小七和弦', intervals: [0, 3, 7, 10], required: [3, 10], allowRootOmission: true },
  { suffix: 'm7b5', label: '半减七和弦', intervals: [0, 3, 6, 10], required: [3, 6, 10], allowRootOmission: true },
  { suffix: 'dim7', label: '减七和弦', intervals: [0, 3, 6, 9], required: [3, 6, 9], allowRootOmission: true },
  { suffix: 'add9', label: '加九和弦', intervals: [0, 2, 4, 7], required: [2, 4] },
  { suffix: '9', label: '属九和弦', intervals: [0, 2, 4, 7, 10], required: [2, 4, 10], allowRootOmission: true }
];

const SCALES = [
  { name: '自然大调', intervals: [0, 2, 4, 5, 7, 9, 11] },
  { name: '自然小调', intervals: [0, 2, 3, 5, 7, 8, 10] },
  { name: '和声小调', intervals: [0, 2, 3, 5, 7, 8, 11] },
  { name: '旋律小调', intervals: [0, 2, 3, 5, 7, 9, 11] },
  { name: '大调五声音阶', intervals: [0, 2, 4, 7, 9] },
  { name: '小调五声音阶', intervals: [0, 3, 5, 7, 10] },
  { name: '布鲁斯音阶', intervals: [0, 3, 5, 6, 7, 10] },
  { name: '多利亚调式', intervals: [0, 2, 3, 5, 7, 9, 10] },
  { name: '弗里几亚调式', intervals: [0, 1, 3, 5, 7, 8, 10] },
  { name: '利底亚调式', intervals: [0, 2, 4, 6, 7, 9, 11] },
  { name: '混合利底亚调式', intervals: [0, 2, 4, 5, 7, 9, 10] },
  { name: '洛克里亚调式', intervals: [0, 1, 3, 5, 6, 8, 10] }
];

const unique = values => [...new Set(values)];
const relativeIntervals = (pitchClasses, root) => unique(
  pitchClasses.map(pitchClass => (pitchClass - root + 12) % 12)
).sort((a, b) => a - b);

export const resolveStringBaseMidi = (name, index, stringCount = 6) => {
  const trimmedName = String(name || '').trim();
  if (Object.prototype.hasOwnProperty.call(NAMED_STRING_MIDI, trimmedName)) return NAMED_STRING_MIDI[trimmedName];
  if (stringCount === STANDARD_TUNING_DISPLAY.length) return STANDARD_TUNING_DISPLAY[index]?.midi ?? null;
  return null;
};

const collectActiveNotes = (parsedLines, capo = 0, startFret = 1) => {
  const notes = [];
  parsedLines.forEach((stringData, stringIndex) => {
    const baseMidi = Number.isFinite(stringData.baseMidi)
      ? stringData.baseMidi
      : resolveStringBaseMidi(stringData.name, stringIndex, parsedLines.length);
    if (!Number.isFinite(baseMidi)) return;

    stringData.frets.forEach((marker, fretIndex) => {
      if (!String(marker || '').trim()) return;
      const fret = fretIndex + startFret;
      const midi = baseMidi + capo + fret;
      notes.push({ midi, pitchClass: midi % 12, stringIndex, fret });
    });
  });
  return notes;
};

const formatIntervalList = (intervals, noteNames, root) => intervals
  .map(interval => `${DEGREE_NAMES[interval]}(${noteNames[(root + interval) % 12]})`)
  .join(' · ');

const detectChords = (pitchClasses, bassPitchClass, noteNames, options) => {
  const candidates = [];
  const selectedTonic = Number.isInteger(options.tonicPitchClass) ? options.tonicPitchClass : null;

  for (let root = 0; root < 12; root += 1) {
    const actualIntervals = relativeIntervals(pitchClasses, root);
    CHORDS.forEach(chord => {
      const rootPresent = actualIntervals.includes(0);
      if (!rootPresent && !chord.allowRootOmission) return;
      const requiredMatched = chord.required.filter(interval => actualIntervals.includes(interval)).length;
      const requiredCoverage = requiredMatched / chord.required.length;
      if (requiredCoverage < 1) return;

      const hasMajorThird = actualIntervals.includes(4);
      const hasMinorThird = actualIntervals.includes(3);
      const missingThird = !chord.missingThirdAllowed && !hasMajorThird && !hasMinorThird;
      if (missingThird) return;

      const matched = chord.intervals.filter(interval => actualIntervals.includes(interval)).length;
      const missingIntervals = chord.intervals.filter(interval => !actualIntervals.includes(interval));
      const extraIntervals = actualIntervals.filter(interval => !chord.intervals.includes(interval));
      const precision = matched / actualIntervals.length;
      const exactMatch = missingIntervals.length === 0 && extraIntervals.length === 0;
      const bassIsRoot = bassPitchClass === root;
      const bassIsChordTone = chord.intervals.includes((bassPitchClass - root + 12) % 12);
      const score = requiredCoverage * 50
        + precision * 25
        + (rootPresent ? 10 : -8)
        + (bassIsRoot ? 10 : (bassIsChordTone ? 5 : 0))
        + (exactMatch ? 10 : 0)
        + (selectedTonic === root ? 6 : 0)
        - extraIntervals.length * 5
        - missingIntervals.length * 8;

      if (score < 62) return;
      const rootName = noteNames[root];
      const bassName = noteNames[bassPitchClass];
      const inversion = bassPitchClass !== root && bassIsChordTone ? `/${bassName}` : '';
      const presentChordIntervals = chord.intervals.filter(interval => actualIntervals.includes(interval));
      candidates.push({
        name: `${rootName}${chord.suffix}${inversion}`,
        label: chord.label,
        rootPitchClass: root,
        root: rootName,
        bass: bassName,
        score: Math.round(score),
        exactMatch,
        rootOmitted: !rootPresent,
        missing: missingIntervals.map(interval => noteNames[(root + interval) % 12]),
        extras: extraIntervals.map(interval => noteNames[(root + interval) % 12]),
        composition: presentChordIntervals.map(interval => noteNames[(root + interval) % 12]),
        degrees: formatIntervalList(presentChordIntervals, noteNames, root)
      });
    });
  }

  const bestScore = Math.max(0, ...candidates.map(candidate => candidate.score));
  return candidates
    .filter(candidate => candidate.score >= bestScore - 10)
    .sort((a, b) => b.score - a.score || Number(b.exactMatch) - Number(a.exactMatch) || a.name.localeCompare(b.name))
    .slice(0, 3);
};

const detectScales = (pitchClasses, noteNames, options) => {
  if (pitchClasses.length < 3) return [];
  const selectedTonic = Number.isInteger(options.tonicPitchClass) ? options.tonicPitchClass : null;
  const roots = selectedTonic == null ? [...Array(12).keys()] : [...new Set([selectedTonic, ...pitchClasses])];
  const candidates = [];

  roots.forEach(root => {
    const actualIntervals = relativeIntervals(pitchClasses, root);
    SCALES.forEach(scale => {
      const matchedIntervals = actualIntervals.filter(interval => scale.intervals.includes(interval));
      const precision = matchedIntervals.length / actualIntervals.length;
      const coverage = matchedIntervals.length / scale.intervals.length;
      const minimumCoverage = selectedTonic === root ? 0.4 : 0.55;
      if (precision < 1 || coverage < minimumCoverage) return;
      const score = precision * 60
        + coverage * 30
        + (actualIntervals.includes(0) ? 5 : 0)
        + (selectedTonic === root ? 10 : 0);
      if (score < 78) return;
      candidates.push({
        name: `${noteNames[root]} ${scale.name}`,
        root: noteNames[root],
        scale: scale.name,
        score: Math.round(score),
        coverage: Math.round(coverage * 100),
        degrees: formatIntervalList(matchedIntervals, noteNames, root)
      });
    });
  });

  return candidates.sort((a, b) => b.score - a.score || b.coverage - a.coverage).slice(0, 3);
};

export const analyzeFretboard = (parsedLines, options = {}) => {
  const capo = Math.min(12, Math.max(0, Number.parseInt(options.capo, 10) || 0));
  const startFret = options.startFret === 0 ? 0 : 1;
  const activeNotes = collectActiveNotes(Array.isArray(parsedLines) ? parsedLines : [], capo, startFret);
  if (activeNotes.length === 0) {
    return { chords: [], chordDetails: [], scales: [], scaleDetails: [], notes: [], noteDetails: [] };
  }

  const noteNames = options.preferFlats ? NOTE_NAMES_FLAT : NOTE_NAMES_SHARP;
  const pitchClasses = unique(activeNotes.map(note => note.pitchClass)).sort((a, b) => a - b);
  const bassPitchClass = activeNotes.reduce((lowest, note) => note.midi < lowest.midi ? note : lowest).pitchClass;
  const chordDetails = detectChords(pitchClasses, bassPitchClass, noteNames, options);
  const scaleDetails = detectScales(pitchClasses, noteNames, options);
  const degreeRoot = Number.isInteger(options.tonicPitchClass)
    ? options.tonicPitchClass
    : (chordDetails[0]?.rootPitchClass ?? null);

  return {
    notes: pitchClasses.map(pitchClass => noteNames[pitchClass]),
    noteDetails: pitchClasses.map(pitchClass => ({
      name: noteNames[pitchClass],
      degree: degreeRoot == null ? null : DEGREE_NAMES[(pitchClass - degreeRoot + 12) % 12]
    })),
    bass: noteNames[bassPitchClass],
    chords: chordDetails.map(chord => chord.name),
    chordDetails,
    scales: scaleDetails.map(scale => scale.name),
    scaleDetails
  };
};
