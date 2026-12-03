/*
 * Pure helpers shared by the app and the tests.
 * Loaded as a classic script (no build step, works from file://).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.BibliotecaCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CATEGORY_ORDER = [
    "Textos escolares",
    "Literatura",
    "Cuentos y relatos",
    "Novela",
    "Poesía",
    "Teatro",
    "Referencia",
    "General"
  ];

  function text(value) {
    return String(value == null ? "" : value);
  }

  function normalizeText(value) {
    return text(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function trim(value) {
    return text(value).replace(/\s+/g, " ").trim();
  }

  function toInt(value, fallback) {
    var n = Number(value);
    if (!isFinite(n)) return fallback;
    return Math.trunc(n);
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO(date) {
    var d = date instanceof Date ? date : new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function parseISODate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(iso))) return null;
    var parts = iso.split("-").map(Number);
    var dt = new Date(parts[0], parts[1] - 1, parts[2]);
    if (
      dt.getFullYear() !== parts[0] ||
      dt.getMonth() !== parts[1] - 1 ||
      dt.getDate() !== parts[2]
    ) {
      return null;
    }
    return dt;
  }

  function addDaysISO(iso, days) {
    var dt = parseISODate(iso);
    if (!dt) return "";
    dt.setDate(dt.getDate() + Number(days || 0));
    return todayISO(dt);
  }

  function daysBetween(fromISO, toISO) {
    var a = parseISODate(fromISO);
    var b = parseISODate(toISO);
    if (!a || !b) return 0;
    var utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function formatDate(iso) {
    var dt = parseISODate(iso);
    if (!dt) return "—";
    return pad2(dt.getDate()) + "/" + pad2(dt.getMonth() + 1) + "/" + dt.getFullYear();
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return (
      pad2(d.getDate()) +
      "/" +
      pad2(d.getMonth() + 1) +
      "/" +
      d.getFullYear() +
      " " +
      pad2(d.getHours()) +
      ":" +
      pad2(d.getMinutes())
    );
  }

  function makeId(prefix) {
    var random;
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      random = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    } else {
      random = Math.random().toString(36).slice(2, 10);
    }
    return (prefix || "id") + "_" + Date.now().toString(36) + random;
  }

  function bookSearchText(book) {
    return normalizeText(
      [book.title, book.author, book.category, book.publisher, book.year].join(" ")
    );
  }

  function filterBooks(books, options) {
    var opts = options || {};
    var terms = normalizeText(opts.query).split(" ").filter(Boolean);
    var category = opts.category || "all";
    var availability = opts.availability || "all";

    return books.filter(function (book) {
      if (category !== "all" && book.category !== category) return false;

      if (availability === "available" && book.copiesAvailable <= 0) return false;
      if (availability === "unavailable" && book.copiesAvailable > 0) return false;
      if (availability === "loaned" && book.copiesAvailable >= book.copiesTotal) {
        return false;
      }

      if (!terms.length) return true;
      var haystack = bookSearchText(book);
      return terms.every(function (term) {
        return haystack.indexOf(term) !== -1;
      });
    });
  }

  function sortBooks(books, sort) {
    var copy = books.slice();
    var byTitle = function (a, b) {
      return text(a.title).localeCompare(text(b.title), "es", { sensitivity: "base" });
    };
    var byAuthor = function (a, b) {
      return text(a.author).localeCompare(text(b.author), "es", { sensitivity: "base" });
    };

    copy.sort(function (a, b) {
      if (sort === "author-asc") {
        return byAuthor(a, b) || byTitle(a, b);
      }
      if (sort === "copies-desc") {
        return b.copiesTotal - a.copiesTotal || byTitle(a, b);
      }
      if (sort === "available-desc") {
        return b.copiesAvailable - a.copiesAvailable || byTitle(a, b);
      }
      return byTitle(a, b) || byAuthor(a, b);
    });
    return copy;
  }

  function activeLoans(loans) {
    return (loans || []).filter(function (loan) {
      return !loan.returnedAt;
    });
  }

  function loansForBook(loans, bookId) {
    return (loans || []).filter(function (loan) {
      return loan.bookId === bookId;
    });
  }

  function activeLoanCount(loans, bookId) {
    return (loans || []).filter(function (loan) {
      return loan.bookId === bookId && !loan.returnedAt;
    }).length;
  }

  function loanStatus(loan, today) {
    var now = today || todayISO();
    if (loan.returnedAt) {
      return { key: "returned", label: "Devuelto" };
    }
    if (loan.dueAt && loan.dueAt < now) {
      return { key: "overdue", label: "Vencido" };
    }
    if (loan.dueAt && loan.dueAt === now) {
      return { key: "due-today", label: "Vence hoy" };
    }
    return { key: "active", label: "En préstamo" };
  }

  function computeStats(books, loans, today) {
    var now = today || todayISO();
    var active = activeLoans(loans);
    var totalCopies = 0;
    var available = 0;

    books.forEach(function (book) {
      totalCopies += Math.max(0, toInt(book.copiesTotal, 0));
      available += Math.max(0, toInt(book.copiesAvailable, 0));
    });

    return {
      titles: books.length,
      totalCopies: totalCopies,
      available: available,
      onLoan: active.length,
      overdue: active.filter(function (loan) {
        return loan.dueAt && loan.dueAt < now;
      }).length
    };
  }

  function reconcileBooks(books, loans) {
    return (books || []).map(function (book) {
      var total = Math.max(0, toInt(book.copiesTotal, 0));
      var onLoan = activeLoanCount(loans, book.id);
      return Object.assign({}, book, {
        copiesTotal: total,
        copiesAvailable: Math.max(0, total - onLoan)
      });
    });
  }

  function validateBook(input) {
    var errors = {};
    if (!trim(input.title)) {
      errors.title = "El título es obligatorio.";
    }
    var copies = Number(input.copiesTotal);
    if (!Number.isInteger(copies) || copies < 1) {
      errors.copiesTotal = "La cantidad debe ser un número entero mayor a 0.";
    } else if (copies > 10000) {
      errors.copiesTotal = "La cantidad parece demasiado alta (máximo 10.000).";
    }
    if (input.year && !/^\d{4}$/.test(String(input.year))) {
      errors.year = "El año debe tener 4 dígitos.";
    }
    return errors;
  }

  function validateLoan(input, book) {
    var errors = {};
    if (!book) {
      errors.bookId = "Elige un libro.";
    } else if (book.copiesAvailable <= 0) {
      errors.bookId = "No quedan ejemplares disponibles de este libro.";
    }
    if (!trim(input.studentName)) {
      errors.studentName = "El nombre del alumno es obligatorio.";
    }
    if (!parseISODate(input.loanedAt)) {
      errors.loanedAt = "Indica una fecha de préstamo válida.";
    }
    if (!parseISODate(input.dueAt)) {
      errors.dueAt = "Indica una fecha de devolución válida.";
    } else if (parseISODate(input.loanedAt) && input.dueAt < input.loanedAt) {
      errors.dueAt = "La devolución no puede ser anterior al préstamo.";
    }
    return errors;
  }

  function categoryOptions(books) {
    var seen = {};
    (books || []).forEach(function (book) {
      if (book.category) seen[book.category] = true;
    });
    var list = Object.keys(seen);
    list.sort(function (a, b) {
      var ia = CATEGORY_ORDER.indexOf(a);
      var ib = CATEGORY_ORDER.indexOf(b);
      if (ia === -1) ia = 99;
      if (ib === -1) ib = 99;
      return ia - ib || a.localeCompare(b, "es", { sensitivity: "base" });
    });
    return list;
  }

  function csvCell(value) {
    var s = text(value);
    if (/[";\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function toCSV(headers, rows) {
    var lines = [headers.map(csvCell).join(";")];
    rows.forEach(function (row) {
      lines.push(row.map(csvCell).join(";"));
    });
    // BOM so Excel opens UTF-8 correctly.
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  function booksToCSV(books) {
    return toCSV(
      [
        "Título",
        "Autor",
        "Categoría",
        "Editorial",
        "Año",
        "Ejemplares totales",
        "Disponibles",
        "En préstamo",
        "Notas"
      ],
      books.map(function (book) {
        return [
          book.title,
          book.author,
          book.category,
          book.publisher,
          book.year,
          book.copiesTotal,
          book.copiesAvailable,
          Math.max(0, book.copiesTotal - book.copiesAvailable),
          book.notes
        ];
      })
    );
  }

  function loansToCSV(loans, today) {
    var now = today || todayISO();
    return toCSV(
      [
        "Libro",
        "Autor",
        "Alumno",
        "Curso",
        "Fecha de préstamo",
        "Devolución pactada",
        "Estado",
        "Devuelto el"
      ],
      (loans || []).map(function (loan) {
        return [
          loan.bookTitle,
          loan.bookAuthor,
          loan.studentName,
          loan.studentGroup,
          formatDate(loan.loanedAt),
          formatDate(loan.dueAt),
          loanStatus(loan, now).label,
          loan.returnedAt ? formatDate(loan.returnedAt) : ""
        ];
      })
    );
  }

  return {
    CATEGORY_ORDER: CATEGORY_ORDER,
    normalizeText: normalizeText,
    trim: trim,
    toInt: toInt,
    todayISO: todayISO,
    parseISODate: parseISODate,
    addDaysISO: addDaysISO,
    daysBetween: daysBetween,
    formatDate: formatDate,
    formatDateTime: formatDateTime,
    makeId: makeId,
    bookSearchText: bookSearchText,
    filterBooks: filterBooks,
    sortBooks: sortBooks,
    activeLoans: activeLoans,
    loansForBook: loansForBook,
    activeLoanCount: activeLoanCount,
    loanStatus: loanStatus,
    computeStats: computeStats,
    reconcileBooks: reconcileBooks,
    validateBook: validateBook,
    validateLoan: validateLoan,
    categoryOptions: categoryOptions,
    toCSV: toCSV,
    booksToCSV: booksToCSV,
    loansToCSV: loansToCSV
  };
});
