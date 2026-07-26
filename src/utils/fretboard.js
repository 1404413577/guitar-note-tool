import { resolveStringBaseMidi } from '@/utils/musicTheory.js';

const NOTE_TO_PITCH_CLASS = {
  C: 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  F: 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11
};

export const TUNING_PRESETS = [
  { id: 'standard', label: '标准调弦', tuning: 'E4 B3 G3 D3 A2 E2' },
  { id: 'drop-d', label: 'Drop D', tuning: 'E4 B3 G3 D3 A2 D2' },
  { id: 'half-step-down', label: '降半音', tuning: 'Eb4 Bb3 Gb3 Db3 Ab2 Eb2' },
  { id: 'dadgad', label: 'DADGAD', tuning: 'D4 A3 G3 D3 A2 D2' },
  { id: 'open-g', label: 'Open G', tuning: 'D4 B3 G3 D3 G2 D2' },
  { id: 'custom', label: '自定义', tuning: '' }
];

export const KEY_OPTIONS = [
  { value: 'auto', label: '自动判断' },
  ...['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
    .map(value => ({ value, label: value }))
];

const normalizeAccidental = value => String(value || '')
  .replace(/♯/g, '#')
  .replace(/♭/g, 'b');

export const parseTuningToken = token => {
  const match = normalizeAccidental(token).trim().match(/^([A-Ga-g])([#b]?)(-?\d)$/);
  if (!match) return null;
  const name = `${match[1].toUpperCase()}${match[2]}`;
  const pitchClass = NOTE_TO_PITCH_CLASS[name.toUpperCase()];
  const octave = Number(match[3]);
  if (!Number.isInteger(pitchClass) || octave < -1 || octave > 8) return null;
  return { token: `${match[1].toUpperCase()}${match[2]}${octave}`, name, pitchClass, midi: (octave + 1) * 12 + pitchClass };
};

export const parseTuning = value => String(value || '')
  .trim()
  .split(/[\s,]+/)
  .filter(Boolean)
  .map(parseTuningToken);

export const getPitchClass = value => {
  if (!value || value === 'auto') return null;
  return NOTE_TO_PITCH_CLASS[normalizeAccidental(value).toUpperCase()] ?? null;
};

const parseDirective = (line, config) => {
  const match = line.match(/^@(\w+)\s+(.+)$/);
  if (!match) return false;
  const key = match[1].toLowerCase();
  const value = match[2].trim();
  if (key === 'tuning') config.tuning = value;
  else if (key === 'capo') {
    const capo = Number.parseInt(value, 10);
    if (!Number.isInteger(capo) || capo < 0 || capo > 12) return false;
    config.capo = capo;
  } else if (key === 'start') {
    if (value !== '0' && value !== '1') return false;
    config.startFret = Number(value);
  } else if (key === 'view') {
    if (value.toLowerCase() !== 'left' && value.toLowerCase() !== 'right') return false;
    config.view = value.toLowerCase();
  } else if (key === 'key') {
    if (value !== 'auto' && getPitchClass(value) == null) return false;
    config.key = value;
  } else return false;
  return true;
};

const parseStringLine = line => {
  const firstPipe = line.indexOf('|');
  if (firstPipe === -1) return null;
  const name = line.slice(0, firstPipe).trim();
  let fretSource = line.slice(firstPipe + 1).trim();
  if (fretSource.endsWith('|')) fretSource = fretSource.slice(0, -1);
  return {
    name,
    frets: fretSource.split('|').map(value => value.replace(/-/g, '').trim())
  };
};

export const parseFretboard = rawSource => {
  const source = String(rawSource || '').replace(/\r\n?/g, '\n');
  const config = { tuning: '', capo: 0, startFret: 1, view: 'right', key: 'auto' };
  const warnings = [];
  const stringLines = [];

  source.split('\n').map(line => line.trim()).filter(Boolean).forEach(line => {
    if (line.startsWith('@')) {
      if (!parseDirective(line, config)) warnings.push(`无法识别配置：${line}`);
      return;
    }
    const parsed = parseStringLine(line);
    if (parsed) stringLines.push(parsed);
  });

  const explicitTuning = parseTuning(config.tuning);
  const tuningIsValid = explicitTuning.length === stringLines.length && explicitTuning.every(Boolean);
  if (config.tuning && !tuningIsValid) warnings.push(`调弦需要提供 ${stringLines.length} 个带八度的音名`);

  const strings = stringLines.map((stringData, index, allLines) => {
    const tuningNote = tuningIsValid ? explicitTuning[index] : null;
    return {
      ...stringData,
      displayName: tuningNote?.name || stringData.name,
      tuningToken: tuningNote?.token || '',
      baseMidi: tuningNote?.midi ?? resolveStringBaseMidi(stringData.name, index, allLines.length)
    };
  });

  const fallbackTuning = strings.map((stringData, index) => {
    if (stringData.tuningToken) return stringData.tuningToken;
    const standard = TUNING_PRESETS[0].tuning.split(' ')[index];
    return standard || '';
  }).filter(Boolean);

  return {
    source,
    config: {
      ...config,
      tuning: tuningIsValid ? explicitTuning.map(note => note.token).join(' ') : fallbackTuning.join(' '),
      tuningTokens: tuningIsValid ? explicitTuning.map(note => note.token) : fallbackTuning,
      tonicPitchClass: getPitchClass(config.key),
      preferFlats: /b/.test(config.key)
    },
    strings,
    warnings
  };
};

export const serializeFretboard = model => {
  const strings = Array.isArray(model?.strings) ? model.strings : [];
  const config = model?.config || {};
  const maxNameLength = Math.max(1, ...strings.map(stringData => String(stringData.displayName || stringData.name || '').length));
  const tuning = String(config.tuning || '').trim();
  const directives = [
    tuning ? `@tuning ${tuning}` : '',
    `@capo ${Math.min(12, Math.max(0, Number.parseInt(config.capo, 10) || 0))}`,
    `@start ${config.startFret === 0 ? 0 : 1}`,
    `@view ${config.view === 'left' ? 'left' : 'right'}`,
    `@key ${config.key && config.key !== 'auto' ? config.key : 'auto'}`
  ].filter(Boolean);
  const lines = strings.map(stringData => {
    const name = String(stringData.displayName || stringData.name || '').padStart(maxNameLength, ' ');
    const frets = stringData.frets.map(value => value ? `-${value}-` : '---').join('|');
    return `${name} |${frets}|`;
  });
  return [...directives, ...lines].join('\n') + '\n';
};

export const replaceFretboardBlock = (markdown, blockIndex, body) => {
  let currentIndex = -1;
  return String(markdown || '').replace(/(```fretboard[^\n]*\n)([\s\S]*?)(```)/gi, (match, opening, source, closing) => {
    currentIndex += 1;
    return currentIndex === blockIndex ? `${opening}${body}${closing}` : match;
  });
};

export const findTuningPreset = tuning => TUNING_PRESETS.find(preset => preset.tuning === tuning)?.id || 'custom';
