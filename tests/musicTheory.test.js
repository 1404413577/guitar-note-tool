import { describe, expect, it } from 'vitest';
import { analyzeFretboard, resolveStringBaseMidi } from '@/utils/musicTheory';

const markedNote = baseMidi => ({ name: '', baseMidi, frets: ['1'] });

describe('standard guitar tuning', () => {
  it('maps the displayed high-to-low string order to the correct MIDI notes', () => {
    const names = ['e', 'B', 'G', 'D', 'A', 'E'];
    expect(names.map((name, index) => resolveStringBaseMidi(name, index, names.length)))
      .toEqual([64, 59, 55, 50, 45, 40]);
  });
});

describe('fretboard theory analysis', () => {
  it('recognizes the complete A minor pentatonic collection', () => {
    const result = analyzeFretboard([
      markedNote(56), // A
      markedNote(59), // C
      markedNote(61), // D
      markedNote(63), // E
      markedNote(66)  // G
    ]);

    expect(result.scales).toContain('A Minor Pentatonic (小调五声)');
  });

  it('includes the bass note when recognizing an inversion', () => {
    const result = analyzeFretboard([
      markedNote(51), // E3
      markedNote(54), // G3
      markedNote(59)  // C4
    ]);

    expect(result.chords).toContain('C/E');
  });
});
