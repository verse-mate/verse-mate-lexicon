import { describe, expect, test } from 'bun:test';
import { BOOK_SLUGS, entryForBook, loadAlignmentFor, loadStrongsIndex, lookupLemma } from '../src/index';
import { LEXICON } from '../src/lemmas';

const LUKE = 42;
const JAMES = 59;
const MATTHEW = 40;
const PHILIPPIANS = 50;
const UNKNOWN_BOOK = 999;

const jamesNote = LEXICON.peirasmos.notes;

describe('a passage-bound note stays in its passage', () => {
  test('Luke 11 does not show the James note for peirasmos', async () => {
    for (const lite of [false, true]) {
      const luke = await loadAlignmentFor(LUKE, 11, { lite });
      const entry = luke?.lexicon.peirasmos;
      expect(entry?.basicGloss).toBeTruthy();
      expect(entry?.notes).toBeUndefined();
    }
  });

  test('James 1 keeps it', async () => {
    for (const lite of [false, true]) {
      const james = await loadAlignmentFor(JAMES, 1, { lite });
      expect(james?.lexicon.peirasmos?.notes).toBe(jamesNote);
    }
  });

  test('lookupLemma honours the book', async () => {
    expect((await lookupLemma('peirasmos', LUKE))?.notes).toBeUndefined();
    expect((await lookupLemma('peirasmos', JAMES))?.notes).toBe(jamesNote);
  });

  test('an entry from the Strong\'s index is scoped with entryForBook', async () => {
    const bundled = (await loadStrongsIndex()).G3986;
    expect(entryForBook(bundled, LUKE).notes).toBeUndefined();
    expect(entryForBook(bundled, JAMES).notes).toBe(jamesNote);
    expect(entryForBook(bundled, UNKNOWN_BOOK).notes).toBeUndefined();
  });

  test('reading James first does not leak its notes into the next book', async () => {
    for (const lite of [false, true]) {
      const james = await loadAlignmentFor(JAMES, 1, { lite });
      expect(james?.lexicon.peirasmos?.notes).toBe(jamesNote);
      const matthew = await loadAlignmentFor(MATTHEW, 6, { lite });
      expect(matthew?.lexicon.peirasmos?.basicGloss).toBeTruthy();
      expect(matthew?.lexicon.peirasmos?.notes).toBeUndefined();
    }
  });

  test('a note with no scope shows everywhere', async () => {
    expect(LEXICON.theos.notesScope).toBeUndefined();
    const luke = await loadAlignmentFor(LUKE, 11);
    expect(luke?.lexicon.theos?.notes).toBe(LEXICON.theos.notes);
  });

  test('every note that names James is scoped to James', () => {
    const unscoped = Object.entries(LEXICON)
      .filter(([, e]) => e.notes && /\bJames\b/.test(e.notes) && !e.notesScope?.includes('james'))
      .map(([k]) => k);
    expect(unscoped).toEqual([]);
  });

  test('a note that cites bare verse numbers without naming its book is scoped', () => {
    const bareVerse = /\bvv?\.?\s*\d|\bverses?\s+\d/i;
    const book = /\b(Gen|Genesis|Phil|Philippians|James|Jas)\b/;
    const unscoped = Object.entries(LEXICON)
      .filter(([, e]) => e.notes && bareVerse.test(e.notes) && !book.test(e.notes) && !e.notesScope)
      .map(([k]) => k);
    expect(unscoped).toEqual([]);
  });

  test('desmos keeps its Philippians note in Philippians only', async () => {
    for (const lite of [false, true]) {
      const phil = await loadAlignmentFor(PHILIPPIANS, 1, { lite });
      const luke = await loadAlignmentFor(LUKE, 8, { lite });
      expect(phil?.lexicon.desmos?.notes).toBe(LEXICON.desmos.notes);
      expect(luke?.lexicon.desmos?.basicGloss).toBeTruthy();
      expect(luke?.lexicon.desmos?.notes).toBeUndefined();
    }
  });

  test('every scope names a real book', () => {
    const books = new Set(Object.values(BOOK_SLUGS));
    const unknown = Object.entries(LEXICON).flatMap(([k, e]) =>
      (e.notesScope ?? []).filter((book) => !books.has(book)).map((book) => `${k}: ${book}`),
    );
    expect(unknown).toEqual([]);
  });
});
