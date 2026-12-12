import assert from "node:assert/strict";
import { test } from "node:test";
import {
  installGuide,
  installSurface,
  isRunningStandalone,
  runInstallPrompt,
} from "./install-prompt.ts";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";

test("an iPhone, and an iPad pretending to be a Mac, get the home-screen steps", () => {
  assert.equal(installSurface(IPHONE), "ios");
  assert.equal(installSurface(SAFARI, "MacIntel", 5), "ios");
  const guide = installGuide("ios");
  assert.equal(guide.title, "Add it from Safari");
  assert.equal(guide.line, "Tap Share, then Add to Home Screen.");
  assert.doesNotMatch(guide.title, /Would you like/i);
});

test("Android, desktop Safari, and other browsers each get one line, not a second question", () => {
  assert.equal(installSurface(ANDROID), "android");
  assert.match(installGuide("android").line, /Install app/);
  assert.match(installGuide("android").line, /Add to Home screen/);
  assert.equal(installSurface(SAFARI, "MacIntel", 0), "safari");
  assert.match(installGuide("safari").line, /Add to Dock/);
  assert.equal(installSurface(CHROME), "menu");
  assert.match(installGuide("menu").line, /Install app/);
  assert.match(installGuide("menu").line, /Add to Home Screen/);
  for (const surface of ["ios", "android", "safari", "menu"] as const) {
    const guide = installGuide(surface);
    assert.equal(guide.line.includes("\n"), false, surface);
    assert.doesNotMatch(guide.title, /Would you like/i);
  }
});

test("with no browser prompt, install reports unavailable and stores nothing", async () => {
  assert.equal(isRunningStandalone(), false);
  assert.equal(await runInstallPrompt(), "unavailable");
});
