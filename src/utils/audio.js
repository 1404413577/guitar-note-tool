// src/utils/audio.js
let audioCtx = null;

// 吉他标准定弦 (从粗到细: 6弦E, 5弦A, 4弦D, 3弦G, 2弦B, 1弦e) 的标准频率 (Hz)
const stringStandardFrequencies = [
  82.41,  // 6弦 E2
  110.00, // 5弦 A2
  146.83, // 4弦 D3
  196.00, // 3弦 G3
  246.94, // 2弦 B3
  329.63  // 1弦 E4 (高音e)
];

/**
 * 播放吉他特定弦和品格的标准音
 * @param {Number} stringIndex 弦的索引 (0代表6弦粗音，5代表1弦细音)
 * @param {Number} fret 品格数 (0代表空弦)
 */
export const playGuitarNote = (stringIndex, fret) => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  // 获取对应弦的空弦标准基频
  const baseFreq = stringStandardFrequencies[stringIndex];
  if (baseFreq === undefined) return;

  // 十二平均律计算当前品格频率：频率 = 空弦基频 * 2^(品数/12)
  const freq = baseFreq * Math.pow(2, fret / 12);

  const osc = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  // 使用三角波 (triangle) 模拟吉他柔和、温暖的弦乐音色
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

  // 模拟拨弦的动态音量包络 (ADSR)
  gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
  gainNode.gain.linearRampToValueAtTime(0.4, audioCtx.currentTime + 0.03); // 快速起音
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.5); // 1.5秒自然衰减

  osc.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  osc.start();
  osc.stop(audioCtx.currentTime + 1.5);
};