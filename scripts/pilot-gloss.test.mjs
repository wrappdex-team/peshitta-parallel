import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import test from "node:test";

function load(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

const john = {
  ...load("src/data/words/john/1.json").v,
  ...load("src/data/words/john/1.2.json").v,
};
const matthew = load("src/data/words/matthew/6.json").v;

function at(book, verse, index) {
  const list = (book === "john" ? john : matthew)[String(verse)];
  assert.ok(list, `${book} ${verse}`);
  return list[index - 1];
}

test("John 1 and the Lord's Prayer are fully covered by draft tokens", () => {
  assert.equal(Object.keys(john).length, 51);
  for (const verse of ["9", "10", "11", "12", "13"]) assert.ok(matthew[verse]?.length);
  const tokens = [...Object.values(john), ...["9", "10", "11", "12", "13"].map((verse) => matthew[verse])].flat();
  assert.equal(tokens.length, 676);
  assert.ok(tokens.every((token) => token.prov === "draft-ai" || token.prov === "draft-loop"));
  assert.equal(tokens.some((token) => token.prov === "reviewed" || token.rv), false);
});

test("the phase 1 acceptance glosses are the verse-correct literals", () => {
  assert.equal(at("john", 3, 3).g, "was");
  assert.equal(at("john", 3, 3).ctx, "came to be");
  assert.equal(at("john", 3, 7).g, "it was");
  assert.equal(at("john", 3, 7).ctx, "came to be");
  assert.equal(at("john", 9, 9).g, "into the world");
  assert.equal(at("john", 15, 2).g, "testified");
  assert.equal(at("matthew", 10, 1).g, "may it come");
  assert.equal(at("matthew", 10, 3).g, "may it be");
  assert.equal(at("matthew", 10, 3).ctx, "be done");
  assert.equal(at("matthew", 13, 10).g, "is");
  assert.equal(at("matthew", 9, 8).say, "shmakh");
  assert.equal(at("matthew", 10, 2).say, "malkuthakh");
  assert.equal(at("matthew", 10, 4).say, "sebyanakh");
});

test("in-range hand-sample rows that were wrong are no longer those glosses", () => {
  const fixed = [
    ["john", 3, 3, "he was"],
    ["john", 3, 7, "she was"],
    ["john", 7, 8, "we believe"],
    ["john", 9, 9, "forever"],
    ["john", 10, 8, "knew it"],
    ["john", 12, 7, "of children"],
    ["john", 12, 11, "of believers"],
    ["john", 13, 2, "of not"],
    ["john", 14, 6, "and seeing"],
    ["john", 14, 13, "of he filled"],
    ["john", 15, 2, "I testify"],
    ["john", 15, 8, "of I said"],
    ["john", 15, 9, "of after me"],
    ["john", 15, 15, "of before me"],
    ["john", 17, 5, "are given"],
    ["matthew", 10, 3, "he shall be"],
    ["matthew", 13, 10, "she, that"],
  ];
  for (const [book, verse, index, wrong] of fixed) {
    assert.notEqual(at(book, verse, index).g, wrong, `${book} ${verse}:${index}`);
  }
});

test("each John 1 part file stays under the 8 KB gzip cap", () => {
  for (const path of ["src/data/words/john/1.json", "src/data/words/john/1.2.json", "src/data/words/matthew/6.json"]) {
    assert.ok(gzipSync(readFileSync(path)).length <= 8192, path);
  }
});
