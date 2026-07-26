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

    expect(result.scales).toContain('A 小调五声音阶');
  });

  it('includes the bass note when recognizing an inversion', () => {
    const result = analyzeFretboard([
      markedNote(51), // E3
      markedNote(54), // G3
      markedNote(59)  // C4
    ]);

    expect(result.chords).toContain('C/E');
  });

  it('applies capo transposition before analyzing marked notes', () => {
    const result = analyzeFretboard([
      markedNote(50), // D# with fret one, raised to E by capo one
      markedNote(55), // G -> A
      markedNote(59)  // C -> C#
    ], { capo: 1 });

    expect(result.notes).toEqual(['C#', 'E', 'A']);
    expect(result.chords).toContain('A/C#');
  });

  it('recognizes marked open strings when the board starts at fret zero', () => {
    const result = analyzeFretboard([
      markedNote(60),
      markedNote(64),
      markedNote(67)
    ], { startFret: 0 });

    expect(result.chords).toContain('C');
    expect(result.chordDetails[0]).toMatchObject({ label: '大三和弦', exactMatch: true });
  });
});
