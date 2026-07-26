let audioContext = null;
let masterGain = null;

export const midiToFrequency = (midiNote) => 440 * Math.pow(2, (midiNote - 69) / 12);

const getAudioEngine = () => {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('当前浏览器不支持 Web Audio API');
    audioContext = new AudioContextClass();
    masterGain = audioContext.createGain();
    masterGain.gain.value = 0.8;
    masterGain.connect(audioContext.destination);
  }

  if (audioContext.state === 'suspended') audioContext.resume();
  return { audioContext, masterGain };
};

/**
 * Play a reference note using an explicit MIDI base note for the string.
 * Fret zero represents an open string.
 */
export const playGuitarNote = (baseMidi, fret = 0) => {
  if (!Number.isFinite(baseMidi) || !Number.isFinite(fret)) return;

  const engine = getAudioEngine();
  const now = engine.audioContext.currentTime;
  const oscillator = engine.audioContext.createOscillator();
  const gainNode = engine.audioContext.createGain();

  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(midiToFrequency(baseMidi + fret), now);
  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(0.35, now + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

  oscillator.connect(gainNode);
  gainNode.connect(engine.masterGain);
  oscillator.start(now);
  oscillator.stop(now + 1.5);
};
