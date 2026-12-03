"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadSeed() {
  const file = path.join(__dirname, "..", "assets", "seed.js");
  const code = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { filename: file });
  return sandbox.window;
}

const seed = loadSeed();

test("seed has the expected number of titles and copies", () => {
  assert.equal(seed.SEED_BOOKS.length, 2215);
  const totalCopies = seed.SEED_BOOKS.reduce((sum, book) => sum + book.copiesTotal, 0);
  assert.equal(totalCopies, 7877);
  assert.equal(seed.SEED_META.totalBooks, 2215);
  assert.equal(seed.SEED_META.totalCopies, 7877);
  assert.equal(seed.SEED_META.totalRows, 7877);
});

test("every seed book is valid and has a unique id", () => {
  const ids = new Set();
  seed.SEED_BOOKS.forEach((book) => {
    assert.ok(book.id, "missing id");
    assert.ok(!ids.has(book.id), "duplicate id: " + book.id);
    ids.add(book.id);
    assert.ok(book.title && book.title.trim(), "missing title");
    assert.ok(book.author && book.author.trim(), "missing author");
    assert.ok(book.category && book.category.trim(), "missing category");
    assert.ok(Number.isInteger(book.copiesTotal) && book.copiesTotal > 0, "invalid copies");
    assert.equal(typeof book.publisher, "string");
    assert.equal(typeof book.year, "string");
  });
});

test("seed does not contain school identification data", () => {
  const haystack = JSON.stringify(seed.SEED_BOOKS);
  assert.doesNotMatch(haystack, /E\.E\.P/i);
  assert.doesNotMatch(haystack, /\bB\.P\.\s*N/i);
  assert.doesNotMatch(haystack, /N[º°]\s*737/);
  assert.doesNotMatch(haystack, /N[º°]\s*488/);
  assert.doesNotMatch(haystack, /\b737\b/);
  assert.doesNotMatch(haystack, /\b488\b/);
});

test("author variants were merged without losing copies", () => {
  const lobo = seed.SEED_BOOKS.find((book) => book.title === "Lobo Hambriento");
  assert.ok(lobo);
  assert.equal(lobo.copiesTotal, 210);

  const jardin = seed.SEED_BOOKS.find((book) => book.title === "El jardín del abuelo");
  assert.ok(jardin);
  assert.equal(jardin.copiesTotal, 180);
});

test("seed categories are consistent", () => {
  const allowed = new Set([
    "Textos escolares",
    "Literatura",
    "Cuentos y relatos",
    "Novela",
    "Poesía",
    "Teatro",
    "Referencia",
    "General"
  ]);
  seed.SEED_BOOKS.forEach((book) => {
    assert.ok(allowed.has(book.category), "unexpected category: " + book.category);
  });
});
