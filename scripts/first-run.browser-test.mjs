// First-run reading card against the local production build.
// Needs `npm run build:check` and Playwright Chromium. Run with `npm run test:browser`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import { startBuiltServer } from "./serve-built.mjs";

const INSTALL = "Would you like to install INjeel as an app?";
const READING = "How would you like to read?";

function dialog(page, name = READING) {
  return page.getByRole("dialog", { name });
}

async function declineInstall(page) {
  const install = dialog(page, INSTALL);
  await install.waitFor();
  await install.getByRole("button", { name: "No", exact: true }).click();
  await dialog(page, READING).waitFor();
}

async function assertHit(scope, name, label, viewport) {
  const hit = await scope.getByRole("button", { name, exact: true }).evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return {
      width: rect.width,
      height: rect.height,
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      hit: top === node || (!!top && node.contains(top)),
    };
  });
  assert.ok(
    hit.width + 0.5 >= 44 && hit.height + 0.5 >= 44,
    `${label} ${name} is ${hit.width}×${hit.height}`,
  );
  assert.ok(hit.left >= -1 && hit.top >= -1, `${label} ${name} starts off screen`);
  assert.ok(
    hit.right <= viewport.width + 1 && hit.bottom <= viewport.height + 1,
    `${label} ${name} ends off screen`,
  );
  assert.equal(hit.hit, true, `${label} ${name} is covered`);
}

async function openFresh(browser, viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  return { context, page };
}

async function prefsOf(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("peshitta-parallel") || "null"));
}

async function verseFace(page) {
  return page.locator("#v-1").evaluate((verse) => {
    const syriac = [...verse.querySelectorAll("[lang='syr']")].filter((node) => {
      if (!(node instanceof HTMLElement)) return false;
      if (node.hidden || node.closest("[hidden]")) return false;
      const box = node.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    });
    return {
      text: (verse.textContent ?? "").replace(/\s+/g, " ").trim(),
      syriac: syriac.length,
    };
  });
}

test("the server HTML keeps the verse and omits the first-run card", async () => {
  const server = await startBuiltServer();
  try {
    const html = await fetch(`${server.url}/read/john/1`).then((response) => response.text());
    assert.match(html, /In the beginning was the Word/);
    assert.doesNotMatch(html, /How would you like to read/);
    assert.doesNotMatch(html, /Would you like to install INjeel as an app/);
  } finally {
    await server.close();
  }
});

test("a first visit can choose a layout, quick start, or leave", { timeout: 180000 }, async () => {
  const server = await startBuiltServer();
  const browser = await chromium.launch({ headless: true, timeout: 30000 });
  try {
    const fresh = await openFresh(browser);
    await fresh.page.goto(`${server.url}/`, { waitUntil: "load" });
    const card = dialog(fresh.page, INSTALL);
    await card.waitFor();
    const named = await card.evaluate((node) => ({
      role: node.getAttribute("role"),
      modal: node.getAttribute("aria-modal"),
      label: node.getAttribute("aria-label"),
      focused: node.contains(document.activeElement),
      step: node.querySelector("[data-first-run-card]")?.getAttribute("data-first-run-step"),
    }));
    assert.equal(named.role, "dialog");
    assert.equal(named.modal, "true");
    assert.equal(named.label, INSTALL);
    assert.equal(named.focused, true);
    assert.equal(named.step, "ask");

    await fresh.page.waitForFunction(() => localStorage.getItem("injeel-annotations") !== null);
    const before = await fresh.page.evaluate(() => Object.keys(localStorage).sort());
    await declineInstall(fresh.page);
    const reading = dialog(fresh.page, READING);
    await reading.getByRole("button", { name: "Quick start (English)" }).click();
    await reading.waitFor({ state: "hidden" });
    const quick = await prefsOf(fresh.page);
    assert.equal(quick.face, "tr");
    assert.equal(quick.lang, "en");
    assert.equal(quick.intro, 1);
    const added = (await fresh.page.evaluate(() => Object.keys(localStorage).sort())).filter(
      (key) => !before.includes(key),
    );
    assert.deepEqual(added, ["peshitta-parallel"]);
    await fresh.page.waitForFunction(() => {
      const main = document.querySelector("main");
      return !!main && (main === document.activeElement || main.contains(document.activeElement));
    });

    await fresh.page.goto(`${server.url}/read/john/1`, { waitUntil: "load" });
    await dialog(fresh.page).waitFor({ state: "hidden" });
    const english = await verseFace(fresh.page);
    assert.match(english.text, /In the beginning was the Word/);
    assert.equal(english.syriac, 0);
    await fresh.page.reload({ waitUntil: "load" });
    await fresh.page.locator("#v-1").waitFor();
    assert.equal(await fresh.page.locator("dialog[open]").count(), 0);
    await fresh.context.close();

    const spanish = await openFresh(browser);
    await spanish.page.goto(`${server.url}/`, { waitUntil: "load" });
    await declineInstall(spanish.page);
    const choice = dialog(spanish.page, READING);
    await choice.getByRole("radio", { name: "Syriac side by side" }).check();
    await choice.getByRole("radio", { name: "Español" }).check();
    await choice.getByRole("button", { name: "Start reading" }).click();
    await choice.waitFor({ state: "hidden" });
    const chosen = await prefsOf(spanish.page);
    assert.equal(chosen.face, "both");
    assert.equal(chosen.lang, "es");
    assert.equal(chosen.intro, 1);
    await spanish.page.goto(`${server.url}/read/john/1`, { waitUntil: "load" });
    await spanish.page.getByText("En el principio era la Palabra").waitFor({ timeout: 20000 });
    const both = await verseFace(spanish.page);
    assert.match(both.text, /En el principio era la Palabra/);
    assert.doesNotMatch(both.text, /Elohim/);
    assert.ok(both.syriac > 0, "Syriac column is missing");
    await spanish.page.reload({ waitUntil: "load" });
    await spanish.page.locator("#v-1").waitFor();
    assert.equal(await spanish.page.locator("dialog[open]").count(), 0);
    await spanish.context.close();

    const escape = await openFresh(browser);
    await escape.page.goto(`${server.url}/`, { waitUntil: "load" });
    await dialog(escape.page, INSTALL).waitFor();
    await escape.page.waitForFunction(() => localStorage.getItem("injeel-annotations") !== null);
    const keysBefore = await escape.page.evaluate(() => Object.keys(localStorage).sort());
    await escape.page.keyboard.press("Escape");
    await dialog(escape.page, INSTALL).waitFor({ state: "hidden" });
    const left = await prefsOf(escape.page);
    assert.equal(left.face, "tr");
    assert.equal(left.lang, "en");
    assert.equal(left.intro, 1);
    const keysAdded = (await escape.page.evaluate(() => Object.keys(localStorage).sort())).filter(
      (key) => !keysBefore.includes(key),
    );
    assert.deepEqual(keysAdded, ["peshitta-parallel"]);
    await escape.context.close();

    const returning = await openFresh(browser);
    await returning.page.addInitScript(() => {
      localStorage.setItem(
        "peshitta-parallel",
        JSON.stringify({ theme: "day", lang: "fr", face: "both", lang2: "none" }),
      );
    });
    await returning.page.goto(`${server.url}/`, { waitUntil: "load" });
    await returning.page.getByRole("link", { name: /Open John/ }).waitFor();
    assert.equal(await returning.page.locator("dialog[open]").count(), 0);
    await returning.context.close();
  } finally {
    await browser.close().catch(() => {});
    await server.close();
  }
});

const KNOWN_KEYS = [
  "peshitta-parallel",
  "injeel-annotations",
  "injeel-readings",
  "injeel-help",
  "injeel-declaration",
  "injeel-studio",
];

function isBlue(value) {
  return (
    /rgb\(\s*0\s*,\s*117\s*,\s*255\s*\)/i.test(value) ||
    String(value).toLowerCase() === "accentcolor"
  );
}

test("the card stays up until the visitor answers", { timeout: 180000 }, async () => {
  const server = await startBuiltServer();
  const browser = await chromium.launch({ headless: true, timeout: 30000 });
  try {
    const fresh = await openFresh(browser);
    await fresh.page.goto(`${server.url}/read/john/3`, { waitUntil: "load" });
    await dialog(fresh.page, INSTALL).waitFor();
    await fresh.page.waitForTimeout(2000);
    const pending = await prefsOf(fresh.page);
    assert.equal(pending.intro, 0);
    assert.equal(pending.last.book, "john");
    assert.equal(pending.last.chapter, 3);
    const keys = await fresh.page.evaluate(() => Object.keys(localStorage).sort());
    assert.deepEqual(
      keys.filter((key) => !KNOWN_KEYS.includes(key)),
      [],
    );
    await fresh.page.reload({ waitUntil: "load" });
    await dialog(fresh.page, INSTALL).waitFor();
    await fresh.page.goto(`${server.url}/`, { waitUntil: "load" });
    await dialog(fresh.page, INSTALL).waitFor();
    assert.equal((await prefsOf(fresh.page)).intro, 0);
    await fresh.context.close();

    const both = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const tabA = await both.newPage();
    const tabB = await both.newPage();
    tabA.setDefaultTimeout(15000);
    tabB.setDefaultTimeout(15000);
    await tabA.goto(`${server.url}/read/john/1`, { waitUntil: "load" });
    await tabB.goto(`${server.url}/read/john/1`, { waitUntil: "load" });
    await dialog(tabA, INSTALL).waitFor();
    await dialog(tabB, INSTALL).waitFor();
    await tabA.waitForFunction(() => window.__prefsWatch === true);
    await tabB.waitForFunction(() => window.__prefsWatch === true);
    await declineInstall(tabA);
    await dialog(tabA).getByRole("button", { name: "Quick start (English)" }).click();
    await dialog(tabA).waitFor({ state: "hidden" });
    await dialog(tabB, INSTALL).waitFor({ state: "hidden" });
    await tabB.waitForTimeout(400);
    assert.equal(await tabB.locator("dialog[open]").count(), 0);
    const answered = await prefsOf(tabB);
    assert.equal(answered.face, "tr");
    assert.equal(answered.lang, "en");
    assert.equal(answered.intro, 1);
    await both.close();
  } finally {
    await browser.close().catch(() => {});
    await server.close();
  }
});

test("the buttons stay on screen and the card is centred", { timeout: 180000 }, async () => {
  const server = await startBuiltServer();
  const browser = await chromium.launch({ headless: true, timeout: 30000 });
  try {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 1280, height: 800 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
      { width: 206, height: 457 },
    ]) {
      const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      await page.goto(`${server.url}/`, { waitUntil: "load" });
      const install = dialog(page, INSTALL);
      await install.waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      const label = `${viewport.width}×${viewport.height}`;
      const motion = await install
        .locator("> div")
        .evaluate((node) => getComputedStyle(node).animationName);
      assert.equal(motion, "none", `${label} still animates`);
      const scroll = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      assert.ok(scroll <= 1, `${label} horizontal scroll ${scroll}`);

      for (const name of ["Yes", "No"]) await assertHit(install, name, label, viewport);
      const installTitle = await install
        .getByRole("heading", { name: INSTALL })
        .evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom };
        });
      assert.ok(
        installTitle.top >= -1 && installTitle.bottom <= viewport.height + 1,
        `${label} install title is off screen (${installTitle.top}, ${installTitle.bottom})`,
      );

      await install.getByRole("button", { name: "No", exact: true }).click();
      const card = dialog(page, READING);
      await card.waitFor();
      assert.equal(
        await page.locator("[data-first-run-step]").getAttribute("data-first-run-step"),
        "setup",
        `${label} No did not open setup`,
      );
      assert.equal(await page.getByText("Add to Home Screen").count(), 0, `${label} No showed the hint`);

      for (const name of ["Start reading", "Quick start (English)", "Back"]) {
        await assertHit(card, name, label, viewport);
      }

      const layout = await page.locator("[data-first-run-card]").evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const langs = node.querySelector(".first-run-langs");
        const row = node.querySelector(".first-run-langs label");
        const columns = langs
          ? getComputedStyle(langs).gridTemplateColumns.split(" ").filter(Boolean).length
          : 0;
        return {
          width: rect.width,
          height: rect.height,
          center: rect.left + rect.width / 2,
          columns,
          row: row ? row.getBoundingClientRect().height : 0,
        };
      });
      const title = await card.getByRole("heading", { name: READING }).evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom };
      });
      assert.ok(
        title.top >= -1 && title.bottom <= viewport.height + 1,
        `${label} title is off screen (${title.top}, ${title.bottom})`,
      );
      const pageChoice = await card
        .getByRole("radio", { name: "One language only" })
        .evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom, height: rect.height };
        });
      assert.ok(pageChoice.height + 0.5 >= 44, `${label} page row is ${pageChoice.height}`);
      assert.ok(
        pageChoice.top >= -1 && pageChoice.bottom <= viewport.height + 1,
        `${label} page row is off screen`,
      );
      const arabic = await card.getByRole("radio", { name: "العربية" }).evaluate((input) => {
        const name = input.closest("label")?.querySelector("[lang]");
        return { lang: name?.getAttribute("lang") ?? "", dir: name?.getAttribute("dir") ?? "" };
      });
      assert.equal(arabic.lang, "ar", label);
      assert.equal(arabic.dir, "rtl", label);
      assert.ok(layout.row + 0.5 >= 44, `${label} language row is ${layout.row}`);
      if (layout.width >= 360)
        assert.equal(layout.columns, 2, `${label} columns ${layout.columns}`);
      else assert.equal(layout.columns, 1, `${label} columns ${layout.columns}`);

      if (viewport.width === 1280) {
        assert.ok(
          Math.abs(layout.center - viewport.width / 2) <= 8,
          `${label} centre ${layout.center}`,
        );
        assert.ok(layout.height < viewport.height, `${label} card height ${layout.height}`);
        const selected = await card
          .getByRole("radio", { name: "One language only" })
          .evaluate((input) => {
            const row = input.closest("label");
            const rowStyle = row ? getComputedStyle(row) : null;
            const inputStyle = getComputedStyle(input);
            return {
              color: rowStyle ? rowStyle.color : "",
              background: rowStyle ? rowStyle.backgroundColor : "",
              accent: inputStyle.accentColor,
              shadow: rowStyle ? rowStyle.boxShadow : "",
            };
          });
        assert.equal(isBlue(selected.color), false, selected.color);
        assert.equal(isBlue(selected.background), false, selected.background);
        assert.equal(isBlue(selected.accent), false, selected.accent);
        await page.waitForFunction(() => {
          const el = document.activeElement;
          return el instanceof HTMLInputElement && el.name === "read-face";
        });
        const focus = await page.evaluate(() => {
          const el = document.activeElement;
          const row = el instanceof HTMLElement ? el.closest("label") : null;
          if (!row) return { ok: false, shadow: "", tag: el ? el.tagName : "" };
          const shadow = getComputedStyle(row).boxShadow;
          return { ok: shadow !== "none" && shadow !== "", shadow, tag: el.tagName };
        });
        assert.equal(focus.ok, true, `${label} focus ${focus.tag} ${focus.shadow}`);
        assert.equal(isBlue(focus.shadow), false, focus.shadow);
      }
      await context.close();
    }
  } finally {
    await browser.close().catch(() => {});
    await server.close();
  }
});

const RETURNING = JSON.stringify({ lang: "es", face: "both", intro: 1 });

async function reopenReading(browser, url) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(`${url}/`, { waitUntil: "load" });
  await page.evaluate((stored) => {
    localStorage.setItem("peshitta-parallel", stored);
  }, RETURNING);
  await page.reload({ waitUntil: "load" });
  await page.getByRole("link", { name: /Open John/ }).waitFor();
  assert.equal(await dialog(page).count(), 0);
  await page.getByRole("button", { name: "Books" }).click();
  await page.getByRole("button", { name: "Choose how you read" }).click();
  const card = dialog(page);
  await card.waitFor();
  await page.waitForFunction(() => {
    const open = document.querySelector("dialog[open]");
    const lang = open?.querySelector("input[name='read-lang']:checked");
    const face = open?.querySelector("input[name='read-face']:checked");
    return (
      lang?.closest("label")?.textContent?.includes("Español") === true &&
      face?.closest("label")?.textContent?.includes("Syriac side by side") === true
    );
  });
  return { context, page, card };
}

async function storageSnapshot(page) {
  return page.evaluate(() => ({
    localKeys: Object.keys(localStorage).sort(),
    sessionKeys: Object.keys(sessionStorage).sort(),
  }));
}

async function assertStillSpanish(page, before) {
  const prefs = await prefsOf(page);
  assert.equal(prefs.lang, "es");
  assert.equal(prefs.face, "both");
  assert.equal(prefs.intro, 1);
  const after = await storageSnapshot(page);
  assert.deepEqual(after.localKeys, before.localKeys);
  assert.deepEqual(after.sessionKeys, before.sessionKeys);
  await page.waitForFunction(() => {
    if (document.querySelector("dialog[open]")) return false;
    const active = document.activeElement;
    const main = document.querySelector("main");
    const onChoose =
      active instanceof HTMLElement && (active.textContent ?? "").includes("Choose how you read");
    const onMain = active === main || (!!main && main.contains(active));
    return onChoose || onMain;
  });
  assert.equal(await page.locator("dialog[open]").count(), 0);
}

async function assertSpanishVerse(page) {
  await page.goto(`${new URL(page.url()).origin}/read/john/1`, { waitUntil: "load" });
  await dialog(page).waitFor({ state: "hidden" });
  await page.getByText("En el principio era la Palabra").waitFor({ timeout: 20000 });
  const verse = await verseFace(page);
  assert.match(verse.text, /En el principio era la Palabra/);
  assert.ok(verse.syriac > 0, "Syriac column is missing");
  const prefs = await prefsOf(page);
  assert.equal(prefs.lang, "es");
  assert.equal(prefs.face, "both");
  assert.equal(prefs.intro, 1);
}

test(
  "reopening the card leaves a returning visitor's reading alone",
  { timeout: 180000 },
  async () => {
    const server = await startBuiltServer();
    const browser = await chromium.launch({ headless: true, timeout: 30000 });
    try {
      const escape = await reopenReading(browser, server.url);
      const escapeBefore = await storageSnapshot(escape.page);
      await escape.page.keyboard.press("Escape");
      await escape.card.waitFor({ state: "hidden" });
      await assertStillSpanish(escape.page, escapeBefore);
      await assertSpanishVerse(escape.page);
      await escape.context.close();

      const outside = await reopenReading(browser, server.url);
      const outsideBefore = await storageSnapshot(outside.page);
      const corner = await outside.page.evaluate(() => {
        const card = document.querySelector("[data-first-run-card]");
        const box = card ? card.getBoundingClientRect() : null;
        return box ? { left: box.left, top: box.top } : null;
      });
      assert.ok(corner && (corner.left > 3 || corner.top > 3), "card covers the outside tap");
      await outside.page.mouse.click(3, 3);
      await outside.card.waitFor({ state: "hidden" });
      await assertStillSpanish(outside.page, outsideBefore);
      await assertSpanishVerse(outside.page);
      await outside.context.close();

      const cancel = await reopenReading(browser, server.url);
      const cancelBefore = await storageSnapshot(cancel.page);
      const cancelButton = cancel.card.getByRole("button", { name: "Cancel" });
      const cancelBox = await cancelButton.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      });
      assert.ok(
        cancelBox.width + 0.5 >= 44 && cancelBox.height + 0.5 >= 44,
        `${cancelBox.width}×${cancelBox.height}`,
      );
      await cancelButton.click();
      await cancel.card.waitFor({ state: "hidden" });
      await assertStillSpanish(cancel.page, cancelBefore);
      await assertSpanishVerse(cancel.page);
      await cancel.context.close();

      const chosen = await reopenReading(browser, server.url);
      await chosen.card.getByRole("radio", { name: "Deutsch" }).check();
      await chosen.card.getByRole("radio", { name: "One language only" }).check();
      await chosen.card.getByRole("button", { name: "Start reading" }).click();
      await chosen.card.waitFor({ state: "hidden" });
      const deutsch = await prefsOf(chosen.page);
      assert.equal(deutsch.lang, "de");
      assert.equal(deutsch.face, "tr");
      assert.equal(deutsch.intro, 1);
      await chosen.page.goto(`${server.url}/read/john/1`, { waitUntil: "load" });
      await chosen.page.getByText("Im Anfang war das Wort").waitFor({ timeout: 20000 });
      const verse = await verseFace(chosen.page);
      assert.match(verse.text, /Im Anfang war das Wort/);
      assert.equal(verse.syriac, 0);
      await chosen.context.close();
    } finally {
      await browser.close().catch(() => {});
      await server.close();
    }
  },
);

test(
  "install yes follows the browser, or shows the device steps",
  { timeout: 180000 },
  async () => {
    const server = await startBuiltServer();
    const browser = await chromium.launch({ headless: true, timeout: 30000 });
    try {
      const ios = await browser.newContext({
        viewport: { width: 390, height: 844 },
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      });
      const iosPage = await ios.newPage();
      iosPage.setDefaultTimeout(15000);
      await iosPage.goto(`${server.url}/`, { waitUntil: "load" });
      await dialog(iosPage, INSTALL).waitFor();
      await iosPage.waitForFunction(() => localStorage.getItem("injeel-annotations") !== null);
      const before = await iosPage.evaluate(() => Object.keys(localStorage).sort());
      await iosPage.getByRole("button", { name: "Yes", exact: true }).click();
      await iosPage.getByRole("heading", { name: "Add it from Safari" }).waitFor();
      await iosPage.getByText("Tap Share, then Add to Home Screen.").waitFor();
      assert.equal(await iosPage.getByRole("dialog", { name: INSTALL }).count(), 0);
      assert.equal(await iosPage.getByRole("button", { name: "Yes", exact: true }).count(), 0);
      assert.equal(await iosPage.getByRole("button", { name: "No", exact: true }).count(), 0);
      await iosPage.getByRole("button", { name: "Continue to setup" }).click();
      await dialog(iosPage, READING).waitFor();
      const mid = await iosPage.evaluate(() => Object.keys(localStorage).sort());
      assert.deepEqual(mid, before);
      await iosPage.getByRole("button", { name: "Back", exact: true }).click();
      await dialog(iosPage, INSTALL).waitFor();
      await ios.close();

      const early = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await early.addInitScript(() => {
        const original = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function (type, listener, options) {
          const result = original.call(this, type, listener, options);
          if (type === "beforeinstallprompt" && !window.__injeelEarlyFired) {
            window.__injeelEarlyFired = true;
            const event = new Event("beforeinstallprompt", { cancelable: true });
            event.prompt = () => {
              window.__injeelPrompted = (window.__injeelPrompted || 0) + 1;
              return Promise.resolve();
            };
            event.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
            this.dispatchEvent(event);
          }
          return result;
        };
      });
      const earlyPage = await early.newPage();
      earlyPage.setDefaultTimeout(15000);
      await earlyPage.goto(`${server.url}/`, { waitUntil: "load" });
      await dialog(earlyPage, INSTALL).waitFor();
      const caughtEarly = await earlyPage.evaluate(
        () => window.__injeelInstallBound === 1 && window.__injeelEarlyFired === true && !!window.__injeelInstallPrompt,
      );
      assert.equal(caughtEarly, true, "the shell missed beforeinstallprompt before hydration");
      await earlyPage.getByRole("button", { name: "Yes", exact: true }).click();
      await dialog(earlyPage, READING).waitFor();
      assert.equal(await earlyPage.evaluate(() => window.__injeelPrompted || 0), 1);
      assert.equal(await earlyPage.getByRole("button", { name: "Continue to setup" }).count(), 0);
      assert.equal(await earlyPage.getByText("Tap Share, then Add to Home Screen.").count(), 0);
      await early.close();

      const prompted = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const promptPage = await prompted.newPage();
      promptPage.setDefaultTimeout(15000);
      await promptPage.goto(`${server.url}/`, { waitUntil: "load" });
      await dialog(promptPage, INSTALL).waitFor();
      await promptPage.evaluate(() => {
        const event = new Event("beforeinstallprompt", { cancelable: true });
        event.prompt = () => {
          window.__injeelPrompted = (window.__injeelPrompted || 0) + 1;
          return Promise.resolve();
        };
        event.userChoice = Promise.resolve({ outcome: "dismissed", platform: "web" });
        window.dispatchEvent(event);
      });
      await promptPage.getByRole("button", { name: "Yes", exact: true }).click();
      await dialog(promptPage, READING).waitFor();
      assert.equal(await promptPage.evaluate(() => window.__injeelPrompted || 0), 1);
      assert.equal(await promptPage.getByText("Add to Home Screen").count(), 0);
      assert.equal(await promptPage.getByRole("button", { name: "Continue to setup" }).count(), 0);
      await prompted.close();

      const blocked = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const blockedPage = await blocked.newPage();
      blockedPage.setDefaultTimeout(15000);
      await blockedPage.goto(`${server.url}/`, { waitUntil: "load" });
      await dialog(blockedPage, INSTALL).waitFor();
      await blockedPage.evaluate(() => {
        const event = new Event("beforeinstallprompt", { cancelable: true });
        event.prompt = () => Promise.reject(new Error("blocked"));
        event.userChoice = Promise.resolve({ outcome: "dismissed" });
        window.dispatchEvent(event);
      });
      await blockedPage.getByRole("button", { name: "Yes", exact: true }).click();
      await blockedPage
        .getByRole("heading", { name: "Install it from the browser menu" })
        .waitFor();
      await blockedPage.getByText("Choose Install app, or Add to Home Screen.").waitFor();
      await blockedPage.getByRole("button", { name: "Continue to setup" }).click();
      await dialog(blockedPage, READING).waitFor();
      await blocked.close();

      const standalone = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await standalone.addInitScript(() => {
        const media = window.matchMedia.bind(window);
        window.matchMedia = (query) => {
          if (query.includes("display-mode:")) {
            return {
              matches: query.includes("standalone"),
              media: query,
              onchange: null,
              addListener() {},
              removeListener() {},
              addEventListener() {},
              removeEventListener() {},
              dispatchEvent() {
                return false;
              },
            };
          }
          return media(query);
        };
      });
      const installed = await standalone.newPage();
      installed.setDefaultTimeout(15000);
      await installed.goto(`${server.url}/`, { waitUntil: "load" });
      await dialog(installed, READING).waitFor();
      assert.equal(await installed.getByRole("button", { name: "Yes", exact: true }).count(), 0);
      assert.equal(await installed.getByText("Would you like to install").count(), 0);
      await standalone.close();
    } finally {
      await browser.close().catch(() => {});
      await server.close();
    }
  },
);
