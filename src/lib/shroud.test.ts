import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  shroudRepeat,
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

test("a finished reading is a stat, and it does not change the cloth size", () => {
  const done = progress(total);
  assert.equal(done.touched, done.chapters);
  assert.equal(done.times, 1);
  assert.equal(yourReadingNote(done), "Read through 1×");
  const almost = progress(total - 1);
  assert.equal(almost.percent, 100);
  assert.equal(almost.times, 0);
  assert.equal(yourReadingNote(almost), `${total - 1} of ${total}`);
});

test("the cloth repeats at its own aspect down a long page", () => {
  const page = 14000;
  const view = 844;
  const phone = shroudRepeat(page, view, 390, false);
  assert.equal(phone.width, 340);
  assert.ok(Math.abs(phone.tileHeight / phone.width - 5575 / 1389) < 0.02);
  assert.ok(phone.count > 1, `phone copies ${phone.count}`);
  assert.equal(phone.height, phone.count * phone.tileHeight);
  const end = page - view;
  assert.ok(phone.lag * end + phone.height >= page, "phone cloth ends early");
  for (const scroll of [0, page / 2, end]) {
    const top = phone.lag * scroll;
    assert.ok(top <= scroll + 1);
    assert.ok(top + phone.height >= scroll + view - 1, `phone gap at ${scroll}`);
  }

  const desktop = shroudRepeat(page, 900, 1440, false);
  assert.equal(desktop.width, 720);
  assert.ok(desktop.count > 1);
  assert.ok(desktop.lag * (page - 900) + desktop.height >= page);

  const still = shroudRepeat(page, view, 390, true);
  assert.equal(still.lag, 0);
  assert.ok(still.height >= page);
  assert.equal(shroudRepeat(900, 844, 200, false).width, 200);
});
