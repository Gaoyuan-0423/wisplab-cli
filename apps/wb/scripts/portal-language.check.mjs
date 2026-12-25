import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  messages,
  resolveLanguage,
  languageUrl,
} from "../deployment/wisplab/portal/locale.js";

test("portal language preference handles deep links and unavailable or invalid storage", () => {
  assert.equal(resolveLanguage("?lang=en", "zh"), "en");
  assert.equal(resolveLanguage("?lang=zh", "en"), "zh");
  assert.equal(resolveLanguage("?lang=invalid", "en"), "en");
  assert.equal(resolveLanguage("", null), "zh");
  assert.equal(resolveLanguage("", "unexpected"), "zh");
});

test("cross-site language links retain tool mode, other parameters and fragments", () => {
  const link = new URL(
    languageUrl(
      "https://wb.wisplab.top/?mode=single&foo=bar#results",
      "en",
      "https://wisplab.top/",
    ),
  );
  assert.equal(link.hostname, "wb.wisplab.top");
  assert.equal(link.searchParams.get("mode"), "single");
  assert.equal(link.searchParams.get("foo"), "bar");
  assert.equal(link.searchParams.get("lang"), "en");
  assert.equal(link.hash, "#results");
});

test("every explicit portal text and accessibility label has both language entries", () => {
  const html = readFileSync(
    new URL("../deployment/wisplab/portal/index.html", import.meta.url),
    "utf8",
  );
  const used = new Set(
    [...html.matchAll(/data-i18n(?:-aria-label|-content|-alt)?="([^"]+)"/g)].map(
      (match) => match[1],
    ),
  );
  assert.ok(used.size > 50);
  for (const key of used) {
    assert.ok(messages[key]?.zh?.trim(), `Missing Chinese: ${key}`);
    assert.ok(messages[key]?.en?.trim(), `Missing English: ${key}`);
  }
  assert.deepEqual([...used].sort(), Object.keys(messages).sort());
});

test("portal links within the homepage point to existing sections", () => {
  const html = readFileSync(
    new URL("../deployment/wisplab/portal/index.html", import.meta.url),
    "utf8",
  );
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  for (const [, hash] of html.matchAll(/\bhref="#([^"]+)"/g)) {
    assert.ok(ids.has(hash), `Missing homepage anchor: #${hash}`);
  }
});

test("portal films load on demand and have matching Chinese and English media", () => {
  const root = new URL("../deployment/wisplab/portal/", import.meta.url);
  const html = readFileSync(new URL("index.html", root), "utf8");
  const player = html.match(/<video\b[^>]*>/g);
  assert.equal(player?.length, 1);
  assert.match(player[0], /preload="none"/);
  assert.doesNotMatch(player[0], /\b(?:src|autoplay)\b/);
  assert.doesNotMatch(html, /<source\b|<link\b[^>]*\.mp4/);

  const films = (markup) => [...markup.matchAll(/data-film="([^"]+)"/g)].map((match) => match[1]);
  const topics = films(html.match(/<section id="videos"[\s\S]*?<\/section>/)[0]);
  assert.deepEqual(topics, ["overview", "blots", "tissue", "fluorescence", "qpcr", "cli"]);
  assert.deepEqual(films(html.match(/<dialog class="film-dialog"[\s\S]*?<\/dialog>/)[0]), topics);
  for (const topic of films(html)) assert.ok(topics.includes(topic), topic);
  for (const topic of topics) {
    for (const lang of ["zh", "en"]) {
      const stem = "videos/" + topic + "-" + lang;
      const mp4 = readFileSync(new URL(stem + ".mp4", root));
      const metadata = mp4.indexOf("moov");
      assert.ok(metadata > 0 && metadata < mp4.indexOf("mdat"), stem + " needs fast start");
      assert.match(readFileSync(new URL(stem + ".vtt", root), "utf8"), /^WEBVTT\s+[\s\S]*-->/);
      assert.equal(readFileSync(new URL(stem + ".webp", root)).toString("ascii", 8, 12), "WEBP");
    }
  }
});
