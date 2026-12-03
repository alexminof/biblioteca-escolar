"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../assets/core.js");

function book(overrides) {
  return Object.assign(
    {
      id: "b1",
      title: "Cuentos de la selva",
      author: "Quiroga, Horacio",
      category: "Cuentos y relatos",
      publisher: "Losada",
      year: "1990",
      copiesTotal: 3,
      copiesAvailable: 2
    },
    overrides
  );
}

test("normalizeText ignores accents and punctuation", () => {
  assert.equal(C.normalizeText("  El Jardín del Abuelo  "), "el jardin del abuelo");
  assert.equal(C.normalizeText("¡Hola, mundo!"), "hola mundo");
});

test("filterBooks matches title, author and category", () => {
  const books = [
    book(),
    book({
      id: "b2",
      title: "Ciencias Naturales 6",
      author: "Bahamonde, Nora",
      category: "Textos escolares"
    })
  ];

  assert.equal(C.filterBooks(books, { query: "jardin" }).length, 0);
  assert.equal(C.filterBooks(books, { query: "jardín" }).length, 0);
  assert.equal(C.filterBooks(books, { query: "quiroga" }).length, 1);
  assert.equal(C.filterBooks(books, { query: "ciencias" }).length, 1);
  assert.equal(C.filterBooks(books, { query: "textos escolares" }).length, 1);
  assert.equal(C.filterBooks(books, { category: "Cuentos y relatos" }).length, 1);
});

test("filterBooks is accent-insensitive and supports multiple terms", () => {
  const books = [book({ title: "El jardín del abuelo", author: "Maine, Margarita" })];
  assert.equal(C.filterBooks(books, { query: "jardin margarita" }).length, 1);
  assert.equal(C.filterBooks(books, { query: "jardin quiroga" }).length, 0);
});

test("filterBooks filters by availability", () => {
  const books = [
    book({ id: "a", copiesTotal: 2, copiesAvailable: 2 }),
    book({ id: "b", copiesTotal: 2, copiesAvailable: 1 }),
    book({ id: "c", copiesTotal: 2, copiesAvailable: 0 })
  ];

  assert.equal(C.filterBooks(books, { availability: "available" }).length, 2);
  assert.equal(C.filterBooks(books, { availability: "unavailable" }).length, 1);
  assert.equal(C.filterBooks(books, { availability: "loaned" }).length, 2);
});

test("sortBooks sorts by title, author and copies", () => {
  const books = [
    book({ id: "b", title: "Zorro", author: "Alvarez", copiesTotal: 1 }),
    book({ id: "a", title: "Árbol", author: "Zapata", copiesTotal: 9 })
  ];

  assert.deepEqual(
    C.sortBooks(books, "title-asc").map((item) => item.id),
    ["a", "b"]
  );
  assert.deepEqual(
    C.sortBooks(books, "author-asc").map((item) => item.id),
    ["b", "a"]
  );
  assert.deepEqual(
    C.sortBooks(books, "copies-desc").map((item) => item.id),
    ["a", "b"]
  );
});

test("dates are handled as local calendar dates", () => {
  assert.equal(C.todayISO(new Date(2026, 11, 3)), "2026-12-03");
  assert.equal(C.addDaysISO("2026-12-03", 14), "2026-12-17");
  assert.equal(C.addDaysISO("2026-01-31", 1), "2026-02-01");
  assert.equal(C.daysBetween("2026-12-03", "2026-12-17"), 14);
  assert.equal(C.formatDate("2026-12-03"), "03/12/2026");
  assert.equal(C.parseISODate("2026-02-30"), null);
});

test("loanStatus detects overdue, due today and returned loans", () => {
  assert.equal(C.loanStatus({ dueAt: "2026-12-01" }, "2026-12-03").key, "overdue");
  assert.equal(C.loanStatus({ dueAt: "2026-12-03" }, "2026-12-03").key, "due-today");
  assert.equal(C.loanStatus({ dueAt: "2026-12-20" }, "2026-12-03").key, "active");
  assert.equal(
    C.loanStatus({ dueAt: "2026-01-01", returnedAt: "2026-01-02" }, "2026-12-03").key,
    "returned"
  );
});

test("computeStats counts titles, copies, loans and overdue loans", () => {
  const books = [
    book({ id: "a", copiesTotal: 3, copiesAvailable: 1 }),
    book({ id: "b", copiesTotal: 2, copiesAvailable: 2 })
  ];
  const loans = [
    { id: "l1", bookId: "a", dueAt: "2026-12-01" },
    { id: "l2", bookId: "a", dueAt: "2026-12-20" },
    { id: "l3", bookId: "b", dueAt: "2026-01-01", returnedAt: "2026-01-02" }
  ];
  const stats = C.computeStats(books, loans, "2026-12-03");
  assert.deepEqual(stats, {
    titles: 2,
    totalCopies: 5,
    available: 3,
    onLoan: 2,
    overdue: 1
  });
});

test("reconcileBooks derives availability from active loans", () => {
  const books = [book({ id: "a", copiesTotal: 3, copiesAvailable: 3 })];
  const loans = [{ id: "l1", bookId: "a" }, { id: "l2", bookId: "a" }];
  assert.equal(C.reconcileBooks(books, loans)[0].copiesAvailable, 1);
  assert.equal(
    C.reconcileBooks(books, loans.concat([{ id: "l3", bookId: "a" }]))[0].copiesAvailable,
    0
  );
});

test("validateBook rejects missing title and invalid copies", () => {
  assert.deepEqual(C.validateBook({ title: "", copiesTotal: 1 }), {
    title: "El título es obligatorio."
  });
  assert.ok(C.validateBook({ title: "Libro", copiesTotal: 0 }).copiesTotal);
  assert.ok(C.validateBook({ title: "Libro", copiesTotal: 1.5 }).copiesTotal);
  assert.ok(C.validateBook({ title: "Libro", copiesTotal: 1, year: "20" }).year);
  assert.deepEqual(C.validateBook({ title: "Libro", copiesTotal: 1, year: "2007" }), {});
});

test("validateLoan checks book stock, student and dates", () => {
  const available = book({ copiesAvailable: 1 });
  assert.deepEqual(
    C.validateLoan(
      { studentName: "Ana", loanedAt: "2026-12-03", dueAt: "2026-12-17" },
      available
    ),
    {}
  );
  assert.ok(
    C.validateLoan(
      { studentName: "", loanedAt: "2026-12-03", dueAt: "2026-12-17" },
      available
    ).studentName
  );
  assert.ok(
    C.validateLoan(
      { studentName: "Ana", loanedAt: "2026-12-10", dueAt: "2026-12-01" },
      available
    ).dueAt
  );
  assert.ok(
    C.validateLoan(
      { studentName: "Ana", loanedAt: "2026-12-03", dueAt: "2026-12-17" },
      book({ copiesAvailable: 0 })
    ).bookId
  );
});

test("CSV export uses semicolons, BOM and escapes quotes", () => {
  const csv = C.booksToCSV([
    book({ title: 'Un libro; con "comillas"', notes: "línea 1\nlínea 2" })
  ]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /Título;Autor;Categoría/);
  assert.match(csv, /"Un libro; con ""comillas"""/);
  assert.match(csv, /"línea 1\nlínea 2"/);
});
