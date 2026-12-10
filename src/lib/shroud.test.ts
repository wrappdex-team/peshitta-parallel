import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  shroudEarned,
  shroudSize,
  yourReadingNote,
  yourReadingPercent,
  type ReadingWhole,
} from "./shroud.ts";

const catalog = JSON.parse(
  readFileSync(new URL("../data/catalog.json", import.meta.url), "utf8"),
) as {
  id: string;
  chapters: number;
}[];

/** Same figures as testamentProgress, without loading the reader. */
function progress(readThrough: number): ReadingWhole {
  let chapters = 0;
  let touched = 0;
  let times = Infinity;
  let left = readThrough;
  for (const book of catalog) {
    chapters += book.chapters;
    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
      const read = left > 0 ? 1 : 0;
      if (left > 0) left -= 1;
      if (read > 0) touched += 1;
      if (read < times) times = read;
    }
  }
  if (!Number.isFinite(times)) times = 0;
  return {
    times,
    touched,
    chapters,
    percent: chapters ? Math.round((touched / chapters) * 100) : 0,
    nextPercent: 0,
  };
}

const total = catalog.reduce((sum, book) => sum + book.chapters, 0);

test("the home reading percent is the first pass, then the next time through", () => {
  const partial = progress(10);
  assert.equal(yourReadingPercent(partial), partial.percent);
  assert.equal(partial.times, 0);
  assert.equal(yourReadingNote(partial), `${partial.touched} of ${partial.chapters}`);

  const done = progress(total);
  assert.equal(done.times, 1);
  assert.equal(done.percent, 100);
  assert.equal(yourReadingPercent(done), 0);
  assert.equal(yourReadingNote(done), "Read through 1×");
  assert.equal(yourReadingNote(progress(total - 1)), `${total - 1} of ${total}`);
  assert.equal(
    yourReadingNote({ times: 2, touched: total, chapters: total, nextPercent: 40 }),
    "Read through 2× · next 40%",
  );
});

test("the shroud stays locked until every chapter is read, not a rounded 100%", () => {
  assert.equal(shroudEarned({ touched: 0, chapters: total }), false);
  assert.equal(shroudEarned(progress(1)), false);
  assert.equal(shroudEarned(progress(total - 2)), false);
  const almost = progress(total - 1);
  assert.equal(almost.times, 0);
  assert.equal(almost.touched, total - 1);
  assert.equal(almost.percent, 100);
  assert.equal(shroudEarned(almost), false);
});

test("finishing every chapter unlocks the shroud", () => {
  const done = progress(total);
  assert.equal(done.touched, done.chapters);
  assert.equal(yourReadingPercent(done), 0);
  assert.equal(shroudEarned(done), true);
  assert.equal(shroudEarned({ touched: total, chapters: total }), true);
});

test("the cloth keeps its aspect and still covers a long page", () => {
  const page = 3600;
  const view = 844;
  const sized = shroudSize(page, view, false);
  assert.ok(Math.abs(sized.height / sized.width - 5575 / 1389) < 0.02);
  assert.ok(sized.height >= page);
  const end = page - view;
  const bottom = sized.lag * end + sized.height;
  assert.ok(bottom >= page, `cloth ends early ${bottom} < ${page}`);
  assert.equal(shroudSize(page, view, true).lag, 0);
});
