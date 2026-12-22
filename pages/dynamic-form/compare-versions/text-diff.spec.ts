import { diffWords, TextPart } from './text-diff';

describe('diffWords', () => {
  const side = (parts: TextPart[], drop: 'added' | 'removed') => parts.filter(part => !part[drop]).map(part => part.value).join('');
  const marked = (parts: TextPart[], kind: 'added' | 'removed') => parts.filter(part => part[kind]).map(part => part.value);

  it('gives back both texts exactly', () => {
    const cases: [string, string][] = [
      ['', ''], ['', 'new'], ['old', ''], ['same', 'same'],
      ['First line\n\nsecond  line', 'First line\nsecond line!'],
      ['a b c d e f', 'f e d c b a'],
      ['Ένα, δύο τρία.', 'Ένα δύο, τέσσερα.'],
    ];
    for (const [older, newer] of cases) {
      const parts = diffWords(older, newer);
      expect(side(parts, 'added')).toBe(older);
      expect(side(parts, 'removed')).toBe(newer);
    }
  });

  it('marks only the words that changed', () => {
    const parts = diffWords('The old answer', 'The new answer, longer');
    expect(marked(parts, 'removed')).toEqual(['old']);
    expect(marked(parts, 'added')).toEqual(['new', ', longer']);
  });

  it('has no changes for equal texts', () => {
    expect(diffWords('Same text', 'Same text')).toEqual([{ value: 'Same text', added: false, removed: false }]);
  });

  it('marks a replaced phrase as one change', () => {
    const parts = diffWords('We fund open access fully.', 'We support green repositories fully.');
    expect(marked(parts, 'removed')).toEqual(['fund open access']);
    expect(marked(parts, 'added')).toEqual(['support green repositories']);
  });

  it('separates punctuation from words', () => {
    const parts = diffWords('yes', 'yes.');
    expect(marked(parts, 'added')).toEqual(['.']);
  });

  it('finds the fewest changes', () => {
    const parts = diffWords('a x b x c', 'a b c');
    expect(side(parts, 'added')).toBe('a x b x c');
    expect(marked(parts, 'removed').join('').replace(/\s/g, '')).toBe('xx');
  });

  it('reports texts with too many changes as replaced', () => {
    const older = Array.from({ length: 2000 }, (_, i) => `a${i}`).join(' ');
    const newer = Array.from({ length: 2000 }, (_, i) => `b${i}`).join(' ');
    const parts = diffWords(older, newer);
    expect(parts).toEqual([{ value: older, added: false, removed: true }, { value: newer, added: true, removed: false }]);
  });
});
