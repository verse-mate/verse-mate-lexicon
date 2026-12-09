import { describe, expect, test } from 'bun:test';
import contextual from '../src/generated/_contextual.json';
import { BOOK_SLUGS, entryForBook, loadAlignmentFor, lookupLemma } from '../src/index';
import { LEXICON } from '../src/lemmas';
import type { LexEntry } from '../src/types';

const LUKE = 42;
const JAMES = 59;

describe('hand notes read the same in every book', () => {
  test('Luke 11 and James 1 show the same note for peirasmos', async () => {
    for (const lite of [false, true]) {
      const luke = await loadAlignmentFor(LUKE, 11, { lite });
      const james = await loadAlignmentFor(JAMES, 1, { lite });
      expect(luke?.lexicon.peirasmos?.notes).toBe(LEXICON.peirasmos.notes);
      expect(james?.lexicon.peirasmos?.notes).toBe(LEXICON.peirasmos.notes);
    }
    expect((await lookupLemma('peirasmos', LUKE))?.notes).toBe(LEXICON.peirasmos.notes);
  });

  test('no hand note is written as commentary on one passage', () => {
    const bareVerse = /\bvv?\.?\s*\d|\bverses?\s+\d/i;
    const book = /\b(Gen|Genesis|Phil|Philippians|James|Jas)\b/;
    const deictic = /^Here\b|\bthis (verse|passage|letter|chapter)\b|\bthe (whole )?letter\b/i;
    const passageBound = Object.entries(LEXICON)
      .filter(([, e]) => deictic.test(e.notes ?? '') || (bareVerse.test(e.notes ?? '') && !book.test(e.notes ?? '')))
      .map(([k]) => k);
    expect(passageBound).toEqual([]);
  });

  test('only reviewed notes name the letters the hand entries were written for', () => {
    const reviewed = [
      'apologia', 'chairo', 'chalinagogeo', 'dipsuchos', 'epigeios', 'hagnos', 'hemera', 'hupakoe', 'morphe',
      'onoma', 'parousia', 'phroneo', 'prokope', 'proseuche', 'shalom', 'tapeinophrosune', 'teleios',
    ];
    const naming = Object.entries(LEXICON)
      .filter(([, e]) => /\b(James|Jas|Philippians|Phil)\b/.test(e.notes ?? ''))
      .map(([k]) => k)
      .sort();
    expect(naming).toEqual(reviewed);
  });

  test('the James reading of a word comes as its in-this-verse gloss', async () => {
    for (const lite of [false, true]) {
      const james = await loadAlignmentFor(JAMES, 1, { lite });
      const adelphoi = james?.verses['2']?.find((t) => t.contextual && t.lemma === 'adelphos');
      expect(adelphoi?.contextual).toBeTruthy();
      expect(adelphoi?.contextual).toBe((contextual as Record<string, string>)['james:1:2:adelphos']);
    }
  });

  test('every in-this-verse gloss is keyed to a word in its verse', async () => {
    const missing: string[] = [];
    for (const key of Object.keys(contextual)) {
      if (key === '_meta') continue;
      const [book, chapter, verse, lemma] = key.split(':');
      const file = Bun.file(`${import.meta.dir}/../src/generated/${book}-${chapter}.json`);
      const verses = (await file.exists()) ? (await file.json()).verses : {};
      if (!(verses[verse] ?? []).some((t: { lemma: string }) => t.lemma === lemma)) missing.push(key);
    }
    expect(missing).toEqual([]);
  });
});

describe('a word with a hand-curated entry opens that entry', () => {
  test('love in Leviticus 19:18 opens ahav, the entry its gloss was written for', async () => {
    for (const lite of [false, true]) {
      const leviticus = await loadAlignmentFor(3, 19, { lite });
      const love = leviticus?.verses['18']?.find((t) => t.contextual);
      expect(love?.lemma).toBe('ahav');
      expect(leviticus?.lexicon.ahav?.notes).toBe(LEXICON.ahav.notes);
    }
  });
});

describe('a scoped note stays in its books', () => {
  const scoped: LexEntry = { ...LEXICON.peirasmos, notes: 'scoped', notesScope: ['james'] };

  test('entryForBook keeps the note in scope and drops it elsewhere', () => {
    expect(entryForBook(scoped, JAMES).notes).toBe('scoped');
    expect(entryForBook(scoped, LUKE).notes).toBeUndefined();
    expect(entryForBook(scoped, 999).notes).toBeUndefined();
  });

  test('every scope names a real book', () => {
    const books = new Set(Object.values(BOOK_SLUGS));
    const unknown = Object.entries(LEXICON).flatMap(([k, e]) =>
      (e.notesScope ?? []).filter((book) => !books.has(book)).map((book) => `${k}: ${book}`),
    );
    expect(unknown).toEqual([]);
  });
});
