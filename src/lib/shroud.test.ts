import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { shroudEarned, yourReadingPercent, type ReadingWhole } from "./shroud.ts";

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
    percent: chapters ? Math.round((touched / chapters) * 100) : 0,
    nextPercent: 0,
  };
}

const total = catalog.reduce((sum, book) => sum + book.chapters, 0);

test("the home reading percent is the first pass, then the next time through", () => {
  const partial = progress(10);
  assert.equal(yourReadingPercent(partial), partial.percent);
  assert.equal(partial.times, 0);

  const done = progress(total);
  assert.equal(done.times, 1);
  assert.equal(done.percent, 100);
  assert.equal(yourReadingPercent(done), 0);
});

test("the shroud stays locked until the reading percent reaches 100", () => {
  assert.equal(shroudEarned({ times: 0, percent: 0, nextPercent: 0 }), false);
  assert.equal(shroudEarned(progress(1)), false);
  assert.equal(shroudEarned(progress(total - 2)), false);
  const almost = progress(total - 1);
  assert.equal(almost.times, 0);
  assert.equal(almost.percent, 100);
  assert.equal(shroudEarned(almost), true);
});

test("finishing every chapter unlocks the shroud even though the tile moves on", () => {
  const done = progress(total);
  assert.equal(yourReadingPercent(done), 0);
  assert.equal(shroudEarned(done), true);
  assert.equal(shroudEarned({ times: 2, percent: 100, nextPercent: 40 }), true);
});
