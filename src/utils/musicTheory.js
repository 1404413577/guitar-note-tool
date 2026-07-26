// src/utils/musicTheory.js

// 标准吉他 6 根弦从粗到细（6弦到1弦）的空弦音 MIDI 音高或音名索引 (C=0)
// E2=40, A2=45, D3=50, G3=55, B3=59, E4=64
const stringBaseNotes = [40, 45, 50, 55, 59, 64];

const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// 常见和弦字典（相对根音的半音阶差集合）
const chordDictionary = {
  'Major': [0, 4, 7],
  'Minor': [0, 3, 7],
  'Major 7th': [0, 4, 7, 11],
  'Minor 7th': [0, 3, 7, 10],
  'Dominant 7th': [0, 4, 7, 10],
  'Suspended 4th': [0, 5, 7],
  'Power Chord (5)': [0, 7],
  'Diminished': [0, 3, 6],
  'Augmented': [0, 4, 8]
};

// 常见音阶字典
const scaleDictionary = {
  'Major Scale (自然大调)': [0, 2, 4, 5, 7, 9, 11],
  'Natural Minor (自然小调)': [0, 2, 3, 5, 7, 8, 10],
  'Major Pentatonic (大调五声)': [0, 2, 4, 7, 9],
  'Minor Pentatonic (小调五声)': [0, 3, 5, 10],
  'Blues Scale (布鲁斯音阶)': [0, 3, 5, 6, 7, 10]
};

/**
 * 分析指板上当前所有的标记点，返回识别出的和弦与音阶
 * @param {Array} parsedLines 指板解析后的数据
 */
export const analyzeFretboard = (parsedLines) => {
  const activeNotes = []; // 收集所有被按下的绝对音高 (0-11)

  parsedLines.forEach((stringObj, sIdx) => {
    const baseNote = stringBaseNotes[sIdx];
    stringObj.frets.forEach((fretVal, fIdx) => {
      if (fretVal && fretVal.trim() !== '') {
        // 计算绝对音高索引 (0-11)
        const midiNote = baseNote + (fIdx + 1); // 假设品格从 1 开始，0 是空弦
        const pitchClass = midiNote % 12;
        activeNotes.push({
          pitchClass,
          noteName: noteNames[pitchClass],
          string: sIdx + 1,
          fret: fIdx + 1
        });
      }
    });
  });

  if (activeNotes.length === 0) {
    return { chords: [], scales: [], notes: [] };
  }

  // 去重获取所有出现的音名
  const uniquePitchClasses = [...new Set(activeNotes.map(n => n.pitchClass))].sort((a, b) => a - b);
  const uniqueNoteNames = uniquePitchClasses.map(pc => noteNames[pc]);

  // 1. 和弦识别尝试（以最低音或每个音作为根音匹配）
  const detectedChords = [];
  const rootCandidates = uniquePitchClasses; // 简化：以出现的音作为根音尝试

  rootCandidates.forEach(root => {
    // 计算其他音相对于该根音的半音差
    const intervals = uniquePitchClasses.map(pc => (pc - root + 12) % 12).sort((a, b) => a - b);
    
    for (const [chordName, chordIntervals] of Object.entries(chordDictionary)) {
      // 检查 chordIntervals 是否完全包含在 intervals 中（或者高度吻合）
      const isMatch = chordIntervals.every(interval => intervals.includes(interval));
      if (isMatch && chordIntervals.length >= 2) {
        detectedChords.push({
          name: `${noteNames[root]} ${chordName}`,
          root: noteNames[root],
          type: chordName
        });
      }
    }
  });

  // 2. 音阶识别尝试
  const detectedScales = [];
  rootCandidates.forEach(root => {
    const intervals = uniquePitchClasses.map(pc => (pc - root + 12) % 12).sort((a, b) => a - b);
    
    for (const [scaleName, scaleIntervals] of Object.entries(scaleDictionary)) {
      // 检查当前按下的音是否全部属于该音阶
      const isSubset = intervals.every(interval => scaleIntervals.includes(interval));
      if (isSubset && uniquePitchClasses.length >= 3) {
        detectedScales.push({
          name: `${noteNames[root]} ${scaleName}`
        });
      }
    }
  });

  return {
    notes: uniqueNoteNames,
    chords: Array.from(new Set(detectedChords.map(c => c.name))),
    scales: Array.from(new Set(detectedScales.map(s => s.name)))
  };
};