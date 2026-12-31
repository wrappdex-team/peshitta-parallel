import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const overrides = JSON.parse(readFileSync(join(root, "src/data/gloss-overrides.json"), "utf8"));
const lex = JSON.parse(readFileSync(join(root, "src/data/lexicon.json"), "utf8"));
const scripture = readFileSync(join(root, "src/lib/scripture.ts"), "utf8");
const sheet = readFileSync(join(root, "src/components/word-study.tsx"), "utf8");

function gloss(key) {
  const pin = overrides[key];
  if (pin == null) return null;
  return typeof pin === "string" ? pin : pin.g;
}

test("low-confidence peels are labeled gloss unsettled", () => {
  assert.match(scripture, /export const GLOSS_UNSETTLED = "gloss unsettled"/);
  assert.match(scripture, /function confidentParse/);
  assert.match(scripture, /gloss: GLOSS_UNSETTLED/);
});

test("salt, lamb, village, who, sixty, tongue, sixth, Yonah, and brother are pinned", () => {
  assert.equal(gloss("mark:9:50:ܡܠܚܐ"), "salt");
  assert.equal(overrides["mark:9:50:ܡܠܚܐ"].r, "melḥā");
  assert.equal(overrides["mark:9:50:ܡܠܚܐ"].root, "ܡܠܚ");
  assert.equal(gloss("mark:9:49:ܡܠܚܐ"), "salt");
  assert.equal(gloss("luke:14:34:ܡܠܚܐ"), "salt");
  assert.equal(gloss("john:1:29:ܐܡܪܗ"), "the Lamb");
  assert.equal(gloss("john:1:36:ܐܡܪܗ"), "the Lamb");
  assert.equal(gloss("luke:24:13:ܠܩܪܝܬܐ"), "to the village");
  assert.equal(gloss("mark:5:26:ܐܝܕܐ"), "who");
  assert.equal(gloss("1timothy:5:9:ܐܝܕܐ"), "who");
  assert.equal(gloss("luke:24:13:ܫܬܝܢ"), "sixty");
  assert.equal(gloss("james:3:6:ܠܫܢܐ"), "the tongue");
  assert.equal(gloss("revelation:6:12:ܕܫܬܐ"), "sixth");
  assert.equal(gloss("john:21:17:ܝܘܢܐ"), "Yonah");
  assert.equal(gloss("matthew:16:17:ܕܝܘܢܐ"), "of Yonah");
  assert.equal(gloss("matthew:10:2:ܐܚܘܗܝ"), "his brother");
  assert.equal(gloss("1john:2:10:ܠܐܚܘܗܝ"), "to his brother");
});

test("sample errors and gender leftovers are pinned to the verse sense", () => {
  assert.equal(gloss("matthew:1:18:ܝܠܕܗ"), "his birth");
  assert.equal(gloss("mark:5:33:ܘܐܡܪܬ"), "and she said");
  assert.equal(gloss("luke:8:5:ܘܐܟܠܬܗ"), "and it ate it");
  assert.equal(gloss("james:1:27:ܗܝ"), "it, that");
  assert.equal(gloss("matthew:9:22:ܠܗ"), "to her");
  assert.equal(gloss("luke:1:28:ܠܗ"), "to her");
  assert.equal(gloss("revelation:18:5:ܒܗ"), "in her");
  assert.equal(gloss("philemon:1:15:ܫܢܝ"), "for a time");
  assert.equal(gloss("philemon:1:23:ܕܥܡܝ"), "with me");
  assert.equal(gloss("galatians:4:1:ܛܠܐ"), "a child");
});

test("Mark 9:49 sacrifice is the whole word, not a split into sister", () => {
  assert.equal(lex["ܕܒܚܬܐ"]?.g, "sacrifice");
  assert.equal(lex["ܒܣܝܡܬܐ"]?.g, "pleasant");
  assert.equal(lex["ܒܥܠܬܐ"]?.g, "pretext");
  assert.equal(gloss("mark:9:50:ܗܘܘ"), "be");
  assert.equal(gloss("mark:9:49:ܒܢܘܪܐ"), "with fire");
  assert.equal(gloss("2timothy:1:6:ܒܣܝܡ"), "by the laying");
  assert.match(scripture, /if \(direct\) return \{ word, gloss: direct.g/);
});

test("mixed ܠܗ verses pin each occurrence, not the whole verse", () => {
  assert.equal(overrides["matthew:14:9:1:ܠܗ"], "to him");
  assert.equal(overrides["matthew:14:9:9:ܠܗ"], "to her");
  assert.equal(overrides["matthew:20:21:3:ܠܗ"], "to her");
  assert.equal(overrides["john:4:17:1:ܠܗ"], "to him");
  assert.equal(overrides["john:4:17:6:ܠܗ"], "to her");
  assert.equal(overrides["luke:11:28:9:ܠܗ"], "it");
  assert.equal(overrides["matthew:14:9:ܠܗ"], undefined);
  assert.match(scripture, /place\.at/);
});

test("lexicon glosses are modern English and every entry names its source", () => {
  const archaic = /\b(ye|thou|thee|thy|thine|art|hath|doth|hast|shalt|wilt)\b/i;
  const bad = Object.entries(lex).filter(([, entry]) => archaic.test(entry.g));
  assert.equal(bad.length, 0, bad.slice(0, 5).map(([word, entry]) => `${word} ${entry.g}`).join("; "));
  assert.equal(lex["ܕܒܚܬܐ"]?.src, "Jennings 1926");
  assert.equal(Object.values(lex).every((entry) => entry.src === "project gloss" || entry.src === "Jennings 1926"), true);
});

test("an unreviewed word sheet always shows the draft line", () => {
  assert.match(sheet, /Draft, not reviewed by a scholar/);
  assert.match(sheet, /Source: \{study\.source\}/);
});

test("a carded sheet uses the card prefixes, lemma root, and card pronunciation", () => {
  assert.match(sheet, /token\.pre/);
  assert.match(sheet, /token\.prf/);
  assert.match(sheet, /lemma\?\.root/);
  assert.match(sheet, /token\?\.say/);
  assert.match(sheet, /studyForToken\(rawStudy, token, lemma\)/);
});
