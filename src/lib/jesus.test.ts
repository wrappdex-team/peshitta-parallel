import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  englishPhrases,
  englishWhich,
  speechOf,
  speechSpans,
  syriacPhrases,
} from "./jesus.ts";

type Verse = { v: number; en: string; sy: string };
type Book = { chapters: Verse[][] };

const books = ["matthew", "mark", "luke", "john", "acts", "revelation"] as const;
const docs = Object.fromEntries(
  books.map((id) => [id, JSON.parse(readFileSync(new URL(`../data/nt/${id}.json`, import.meta.url), "utf8")) as Book]),
) as Record<(typeof books)[number], Book>;

function verse(book: (typeof books)[number], chapter: number, v: number) {
  const row = docs[book].chapters[chapter - 1]?.find((item) => item.v === v);
  assert.ok(row, `${book} ${chapter}:${v}`);
  return row;
}

/** The English that is painted red. Null when the verse is not his voice. */
function redEnglish(book: (typeof books)[number], chapter: number, v: number) {
  const row = verse(book, chapter, v);
  const speech = speechOf(book, chapter, v);
  if (!speech) return null;
  const phrases = englishPhrases(book, chapter, v, row.en);
  if (!phrases) return row.en;
  const spans = speechSpans(row.en, phrases, englishWhich(book, chapter, v));
  assert.ok(spans, `${book} ${chapter}:${v} english phrase is not in the verse`);
  return spans.filter((span) => span.red).map((span) => span.text).join("");
}

function redSyriac(book: (typeof books)[number], chapter: number, v: number) {
  const row = verse(book, chapter, v);
  const mark = syriacPhrases(book, chapter, v, row.sy, row.en);
  if (!mark) return null;
  const spans = speechSpans(row.sy, mark.say, mark.which);
  assert.ok(spans, `${book} ${chapter}:${v} syriac phrase is not in the verse`);
  return spans.filter((span) => span.red).map((span) => span.text).join("");
}

test("Pilate's questions are not red, and Y'shua's answers are", () => {
  assert.equal(redEnglish("matthew", 27, 11), "You have said.");
  assert.equal(redEnglish("mark", 15, 2), "You have said.");
  assert.equal(redEnglish("luke", 23, 3), "You have said.");
  assert.equal(redEnglish("john", 18, 35), null);
  assert.equal(
    redEnglish("john", 18, 37),
    "You have said that I am a king. For this I was born, and for this I came into the world, that I might testify to the truth. Everyone who is of the truth hears my voice.",
  );
  assert.equal(redEnglish("john", 19, 11)?.startsWith("You would have no authority"), true);
  for (const [book, chapter, v] of [
    ["matthew", 27, 11],
    ["mark", 15, 2],
    ["luke", 23, 3],
    ["john", 18, 37],
  ] as const) {
    const line = redEnglish(book, chapter, v) ?? "";
    assert.equal(line.includes("Pilatos"), false, `${book} ${chapter}:${v}`);
    assert.equal(line.includes("Are you the king"), false, `${book} ${chapter}:${v}`);
  }
  const syriac = redSyriac("john", 18, 37) ?? "";
  assert.equal(syriac.includes("ܦܝܠܛܘܣ"), false);
  assert.equal(syriac.startsWith("ܐܢܬ ܐܡܪܬ"), true);
});

test("other speakers in the same verse are not painted as his voice", () => {
  const absent: [typeof books[number], number, number, string][] = [
    ["john", 1, 49, ""],
    ["john", 4, 33, ""],
    ["john", 4, 49, ""],
    ["john", 5, 7, ""],
    ["mark", 8, 16, ""],
    ["mark", 9, 21, ""],
    ["mark", 10, 49, ""],
    ["luke", 9, 49, ""],
    ["luke", 9, 61, ""],
    ["luke", 22, 9, ""],
    ["acts", 22, 9, ""],
  ];
  for (const [book, chapter, v] of absent) assert.equal(redEnglish(book, chapter, v), null, `${book} ${chapter}:${v}`);

  const kept: [typeof books[number], number, number, string][] = [
    ["john", 1, 48, "Before Philipos called you"],
    ["matthew", 9, 28, "Do you believe that I am able to do this?"],
    ["matthew", 17, 26, "Then the children are free."],
    ["matthew", 22, 21, "Give then what is Caesar's to Caesar"],
    ["mark", 5, 9, "What is your name?"],
    ["mark", 8, 5, "How many loaves do you have?"],
    ["mark", 11, 33, "Neither do I say to you"],
    ["luke", 8, 30, "What is your name?"],
    ["luke", 22, 67, "If I tell you, you will not believe me."],
    ["luke", 22, 70, "You say that I am."],
  ];
  for (const [book, chapter, v, needle] of kept) {
    const line = redEnglish(book, chapter, v);
    assert.ok(line?.includes(needle), `${book} ${chapter}:${v} lost ${needle}: ${line}`);
    assert.equal(/Legion|Yes, our Master|We do not know|We are able|Caesar's\.|From foreigners|Seven\.|Twelve/.test(line ?? ""), false, line ?? "");
  }
  assert.equal(redEnglish("luke", 8, 30)?.includes("Legion"), false);
  assert.equal(redEnglish("mark", 8, 19)?.includes("Twelve"), false);
  assert.equal(redEnglish("mark", 12, 16)?.includes("Caesar's"), false);
});

test("narrator frames and tails are outside the red", () => {
  assert.equal(redEnglish("matthew", 3, 15), "Allow it now, for thus it is fitting for us to fulfill all righteousness.");
  assert.equal(redEnglish("matthew", 8, 3), "I will; be cleansed.");
  assert.equal(redEnglish("matthew", 14, 29), "Come.");
  assert.equal(redEnglish("luke", 23, 34), "Father, forgive them, for they do not know what they are doing.");
  assert.equal(redEnglish("john", 19, 27), "Look, your mother.");
  assert.equal(redEnglish("john", 19, 30), "Look, it is finished.");
  assert.equal(redEnglish("john", 4, 50), "Go, your son is alive.");
  assert.equal(redEnglish("mark", 10, 52), "See; your faith has given you life.");
  assert.equal(redEnglish("john", 21, 19), "Come after me.");
  assert.equal(redEnglish("luke", 9, 42), null);
  assert.equal(redEnglish("luke", 14, 4), null);
  assert.equal(redEnglish("john", 12, 33), null);
  assert.equal(redEnglish("john", 21, 11), null);
  const cry = redEnglish("mark", 15, 34) ?? "";
  assert.equal(cry.includes("that is"), false);
  assert.ok(cry.includes("Eil, Eil, lemana shabaqthani"));
  assert.ok(cry.includes("My Elohim, my Elohim, why have you left me?"));
});

test("his own words that a boundary had dropped are red again", () => {
  assert.ok(redEnglish("matthew", 13, 57)?.includes("no prophet who is little"));
  assert.equal(redEnglish("mark", 5, 30), "Who touched my clothes?");
  assert.ok(redEnglish("mark", 8, 2)?.startsWith("I have compassion"));
  assert.ok(redEnglish("mark", 8, 3)?.includes("if I send them away fasting"));
  assert.equal(
    redEnglish("matthew", 21, 25),
    "The immersion of Yochanan, from where is it? From heaven, or from men?",
  );
  assert.equal(redEnglish("matthew", 21, 26), null);
});

test("a parable he is telling stays red, and the Father and Satan do not", () => {
  assert.ok(redEnglish("luke", 14, 19)?.includes("I bought five yoke of oxen"));
  assert.ok(redEnglish("matthew", 20, 7)?.includes("No one has hired us"));
  assert.equal(redEnglish("matthew", 4, 3), null);
  assert.ok(redEnglish("matthew", 4, 4)?.includes("does not live by bread alone"));
  assert.equal(redEnglish("matthew", 3, 17), null);
  assert.equal(redEnglish("matthew", 17, 5), null);
  assert.equal(speechOf("john", 3, 16), null);
  assert.equal(speechOf("john", 3, 15)?.kind, "whole");
});

test("the second Chananya in Acts 9:10 is the call, not the narrator's naming", () => {
  const row = verse("acts", 9, 10);
  const spans = speechSpans(row.en, ["Chananya."], englishWhich("acts", 9, 10));
  assert.ok(spans);
  let at = 0;
  const redAt = spans.flatMap((span) => {
    const start = at;
    at += span.text.length;
    return span.red ? [start] : [];
  });
  assert.equal(redAt.length, 1);
  assert.ok(redAt[0] > row.en.indexOf("vision"));
  assert.ok(redAt[0] > row.en.indexOf("Chananya."));
});

test("every red phrase is an exact substring, in order", () => {
  for (const book of books) {
    docs[book].chapters.forEach((chapter, index) => {
      chapter.forEach((row) => {
        const chapterNo = index + 1;
        if (!speechOf(book, chapterNo, row.v)) return;
        const phrases = englishPhrases(book, chapterNo, row.v, row.en);
        if (phrases) assert.ok(speechSpans(row.en, phrases, englishWhich(book, chapterNo, row.v)), `${book} ${chapterNo}:${row.v}`);
        const syriac = syriacPhrases(book, chapterNo, row.v, row.sy, row.en);
        if (syriac) assert.ok(speechSpans(row.sy, syriac.say, syriac.which), `${book} ${chapterNo}:${row.v} syriac`);
      });
    });
  }
});
