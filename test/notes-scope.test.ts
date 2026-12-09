import { describe, expect, test } from 'bun:test';
import contextual from '../src/generated/_contextual.json';
import {
  BOOK_SLUGS,
  entryForBook,
  loadAlignmentFor,
  loadVerseGlosses,
  lookupLemma,
  strongsGlossKey,
} from '../src/index';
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
  test.each([
    [3, 19, '18', 'love', 'ahav'],
    [59, 5, '12', 'swear', 'omnyo'],
    [59, 5, '16', 'confess', 'exomologeo'],
  ])('book %i chapter %i verse %s: %s opens %s', async (book, chapter, verse, surface, slug) => {
    for (const lite of [false, true]) {
      const alignment = await loadAlignmentFor(book, chapter, { lite });
      const word = alignment?.verses[verse]?.find((t) => [t.surface].flat().some((s) => s.toLowerCase() === surface));
      expect(word?.lemma).toBe(slug);
      expect(alignment?.lexicon[slug]?.notes).toBe(LEXICON[slug].notes);
    }
  });
});

describe('glosses by verse and Strong\'s number, for translations tagged by Strong\'s', () => {
  test('James 1:2 carries the adelphos gloss under its Strong\'s number', async () => {
    const glosses = await loadVerseGlosses(JAMES, 1);
    expect(glosses[2]?.[strongsGlossKey('G80') ?? '']).toBe(
      (contextual as Record<string, string>)['james:1:2:adelphos'],
    );
    expect(glosses[2]?.[strongsGlossKey('G80') ?? '']).toBeTruthy();
  });

  test('a chapter with no glosses gives none', async () => {
    expect(await loadVerseGlosses(LUKE, 11)).toEqual({});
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
