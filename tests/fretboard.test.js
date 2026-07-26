import { describe, expect, it } from 'vitest';
import {
  parseFretboard,
  parseTuningToken,
  replaceFretboardBlock,
  serializeFretboard
} from '@/utils/fretboard';

const source = `@tuning E4 B3 G3 D3 A2 D2
@capo 2
@start 0
@view left
@key Bb
e |---|-1-|
B |---|---|
G |---|---|
D |---|---|
A |---|---|
D |---|---|
`;

describe('fretboard model', () => {
  it('parses pitch names, custom tuning and display settings', () => {
    expect(parseTuningToken('Bb2')).toMatchObject({ midi: 46, name: 'Bb' });

    const model = parseFretboard(source);
    expect(model.config).toMatchObject({ capo: 2, startFret: 0, view: 'left', key: 'Bb', tonicPitchClass: 10, preferFlats: true });
    expect(model.strings.map(stringData => stringData.baseMidi)).toEqual([64, 59, 55, 50, 45, 38]);
  });

  it('round-trips directives and markers', () => {
    const serialized = serializeFretboard(parseFretboard(source));
    expect(serialized).toContain('@tuning E4 B3 G3 D3 A2 D2');
    expect(serialized).toContain('@view left');
    expect(serialized).toContain('-1-');
  });

  it('updates the selected block when two fretboards are identical', () => {
    const markdown = `\`\`\`fretboard\n${source}\`\`\`\n\n\`\`\`fretboard\n${source}\`\`\``;
    const replaced = replaceFretboardBlock(markdown, 1, '@tuning E4 B3 G3 D3 A2 E2\n');
    expect(replaced.match(/@tuning E4 B3 G3 D3 A2 D2/g)).toHaveLength(1);
    expect(replaced).toContain('@tuning E4 B3 G3 D3 A2 E2');
  });
});
