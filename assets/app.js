/*
 * Biblioteca Escolar — offline inventory and lending.
 * No dependencies, no network, works from file://.
 */
(function () {
  "use strict";

  var C = window.BibliotecaCore;
  var STORAGE_KEY = "biblioteca-escolar:data:v1";
  var PAGE_SIZE = 25;
  var LOAN_PAGE_SIZE = 25;
  var DEFAULT_LOAN_DAYS = 14;

  var state = { version: 1, books: [], loans: [], settings: {} };
  var storageOk = true;

  var ui = {
    view: "inventory",
    query: "",
    category: "all",
    availability: "all",
    sort: "title-asc",
    page: 1,
    loanQuery: "",
    loanFilter: "active",
    loanPage: 1
  };

  var nf = new Intl.NumberFormat("es-AR");

  var el = function (id) {
    return document.getElementById(id);
  };

  var qs = function (selector, root) {
    return (root || document).querySelector(selector);
  };

  var qsa = function (selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  };

  var modal = el("modal");
  var modalTitle = el("modal-title");
  var modalBody = el("modal-body");
  var toasts = el("toasts");

  /* ---------- Utilities ---------- */

  function text(value) {
    return String(value == null ? "" : value);
  }

  function trim(value) {
    return text(value).replace(/\s+/g, " ").trim();
  }

  function escapeHtml(value) {
    return text(value).replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[ch];
    });
  }

  function debounce(fn, wait) {
    var timer;
    return function () {
      var args = arguments;
      var context = this;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(context, args);
      }, wait);
    };
  }

  function getBook(id) {
    for (var i = 0; i < state.books.length; i += 1) {
      if (state.books[i].id === id) return state.books[i];
    }
    return null;
  }

  function activeCountForBook(bookId) {
    return C.activeLoanCount(state.loans, bookId);
  }

  function getLoan(id) {
    for (var i = 0; i < state.loans.length; i += 1) {
      if (state.loans[i].id === id) return state.loans[i];
    }
    return null;
  }

  /* ---------- Persistence ---------- */

  function testStorage() {
    try {
      var key = "__biblioteca_test__";
      window.localStorage.setItem(key, "1");
      window.localStorage.removeItem(key);
      return true;
    } catch (error) {
      return false;
    }
  }

  function createInitialState() {
    var seed = Array.isArray(window.SEED_BOOKS) ? window.SEED_BOOKS : [];
    var books = seed
      .filter(function (book) {
        return book && trim(book.title);
      })
      .map(function (book) {
        var total = Math.max(1, C.toInt(book.copiesTotal, 1));
        return {
          id: text(book.id) || C.makeId("b"),
          title: trim(book.title),
          author: trim(book.author) || "Autor desconocido",
          category: trim(book.category) || "General",
          publisher: trim(book.publisher),
          year: /^\d{4}$/.test(text(book.year)) ? text(book.year) : "",
          copiesTotal: total,
          copiesAvailable: total,
          notes: text(book.notes),
          createdAt: new Date().toISOString()
        };
      });

    return {
      version: 1,
      books: books,
      loans: [],
      settings: {
        seededAt: new Date().toISOString(),
        lastBackupAt: null,
        source: (window.SEED_META && window.SEED_META.source) || "Inventario inicial"
      }
    };
  }

  function parseStoredState(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.books)) return null;

    var seen = {};
    var books = [];
    raw.books.forEach(function (book) {
      if (!book || !trim(book.title)) return;
      var id = text(book.id) || C.makeId("b");
      while (seen[id]) id = C.makeId("b");
      seen[id] = true;

      var total = C.toInt(book.copiesTotal, 1);
      if (total < 1) total = 1;

      books.push({
        id: id,
        title: trim(book.title),
        author: trim(book.author) || "Autor desconocido",
        category: trim(book.category) || "General",
        publisher: trim(book.publisher),
        year: /^\d{4}$/.test(text(book.year)) ? text(book.year) : "",
        copiesTotal: total,
        copiesAvailable: total,
        notes: text(book.notes),
        createdAt: text(book.createdAt) || new Date().toISOString()
      });
    });

    if (!books.length) return null;

    var byId = {};
    books.forEach(function (book) {
      byId[book.id] = book;
    });

    var loans = [];
    (Array.isArray(raw.loans) ? raw.loans : []).forEach(function (loan) {
      if (!loan || !byId[loan.bookId]) return;
      var student = trim(loan.studentName);
      if (!student) return;

      var loanedAt = C.parseISODate(loan.loanedAt) ? loan.loanedAt : C.todayISO();
      var dueAt = C.parseISODate(loan.dueAt) ? loan.dueAt : C.addDaysISO(loanedAt, DEFAULT_LOAN_DAYS);
      var returnedAt = loan.returnedAt && C.parseISODate(loan.returnedAt) ? loan.returnedAt : null;
      var book = byId[loan.bookId];

      loans.push({
        id: text(loan.id) || C.makeId("l"),
        bookId: book.id,
        bookTitle: trim(loan.bookTitle) || book.title,
        bookAuthor: trim(loan.bookAuthor) || book.author,
        studentName: student,
        studentGroup: trim(loan.studentGroup),
        loanedAt: loanedAt,
        dueAt: dueAt,
        returnedAt: returnedAt,
        createdAt: text(loan.createdAt) || new Date().toISOString()
      });
    });

    var settings = Object.assign(
      { seededAt: new Date().toISOString(), lastBackupAt: null },
      raw.settings && typeof raw.settings === "object" ? raw.settings : {}
    );

    return {
      version: 1,
      books: C.reconcileBooks(books, loans),
      loans: loans,
      settings: settings
    };
  }

  function loadState() {
    storageOk = testStorage();
    el("storage-warning").hidden = storageOk;

    var raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      raw = null;
    }

    if (!raw) {
      state = createInitialState();
      saveState();
      return;
    }

    try {
      var parsed = parseStoredState(JSON.parse(raw));
      if (!parsed) throw new Error("invalid state");
      state = parsed;
      state.books = C.reconcileBooks(state.books, state.loans);
      saveState();
    } catch (error) {
      try {
        window.localStorage.setItem(STORAGE_KEY + ":corrupt:" + Date.now(), raw);
      } catch (ignored) {
        /* ignore */
      }
      state = createInitialState();
      saveState();
      toast("No se pudo leer el guardado anterior. Se cargó el catálogo inicial.", "error");
    }
  }

  function saveState() {
    if (!storageOk) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      storageOk = false;
      el("storage-warning").hidden = false;
      toast("No se pudo guardar. Descarga una copia de seguridad antes de cerrar.", "error");
    }
  }

  /* ---------- Rendering: shared ---------- */

  function updateTabs() {
    var count = C.activeLoans(state.loans).length;
    var badge = el("loans-count");
    badge.textContent = nf.format(count);
    badge.hidden = count === 0;

    qsa(".tab").forEach(function (tab) {
      var active = tab.getAttribute("data-view") === ui.view;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });

    el("view-inventory").hidden = ui.view !== "inventory";
    el("view-loans").hidden = ui.view !== "loans";
    el("view-backup").hidden = ui.view !== "backup";
  }

  function setView(view) {
    if (["inventory", "loans", "backup"].indexOf(view) === -1) return;
    ui.view = view;
    updateTabs();
    if (view === "inventory") renderInventory();
    if (view === "loans") renderLoans();
    if (view === "backup") renderBackup();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toast(message, kind) {
    var node = document.createElement("div");
    node.className = "toast toast--" + (kind || "info");
    node.setAttribute("role", kind === "error" ? "alert" : "status");
    node.textContent = message;
    toasts.appendChild(node);
    setTimeout(function () {
      node.style.opacity = "0";
      node.style.transform = "translateY(8px)";
      setTimeout(function () {
        node.remove();
      }, 220);
    }, 3800);
  }

  /* ---------- Rendering: stats ---------- */

  function statCard(label, value, tone, hint) {
    return (
      '<article class="stat ' +
      (tone ? "stat--" + tone : "") +
      '">' +
      '<span class="stat__label">' +
      escapeHtml(label) +
      "</span>" +
      '<strong class="stat__value">' +
      nf.format(value) +
      "</strong>" +
      (hint ? '<span class="stat__hint">' + escapeHtml(hint) + "</span>" : "") +
      "</article>"
    );
  }

  function renderStats() {
    var stats = C.computeStats(state.books, state.loans);
    el("stats").innerHTML = [
      statCard("Títulos", stats.titles, "primary", "Libros distintos"),
      statCard("Ejemplares", stats.totalCopies, "", "Copias en total"),
      statCard("Disponibles", stats.available, "ok", "Para prestar ahora"),
      statCard("Prestados", stats.onLoan, "warn", "Préstamos activos"),
      statCard("Vencidos", stats.overdue, "danger", stats.overdue ? "Requieren atención" : "Sin atrasos")
    ].join("");
  }

  /* ---------- Rendering: inventory ---------- */

  function renderCategoryOptions() {
    var select = el("filter-category");
    var categories = C.categoryOptions(state.books);
    var options = ['<option value="all">Todas</option>'];
    categories.forEach(function (category) {
      options.push('<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + "</option>");
    });
    select.innerHTML = options.join("");
    if (ui.category !== "all" && categories.indexOf(ui.category) === -1) {
      ui.category = "all";
    }
    select.value = ui.category;
  }

  function bookRow(book) {
    var available = Math.max(0, C.toInt(book.copiesAvailable, 0));
    var total = Math.max(0, C.toInt(book.copiesTotal, 0));
    var onLoan = Math.max(0, total - available);
    var meta = book.publisher || "";
    if (book.year && meta.indexOf(book.year) === -1) {
      meta = meta ? meta + " · " + book.year : book.year;
    }
    var stockLabel = available === 1 ? "1 disponible" : nf.format(available) + " disponibles";
    var stockBadge =
      available > 0
        ? '<span class="badge badge--ok">' + stockLabel + "</span>"
        : '<span class="badge badge--danger">Sin disponibles</span>';
    var loanBtn = available > 0
      ? '<button type="button" class="btn btn--primary btn--sm" data-action="loan" data-id="' +
        escapeHtml(book.id) +
        '">Prestar</button>'
      : '<button type="button" class="btn btn--primary btn--sm" disabled title="No hay ejemplares disponibles">Prestar</button>';

    return (
      "<tr>" +
      "<td>" +
      '<div class="book-title">' + escapeHtml(book.title) + "</div>" +
      (meta ? '<div class="book-meta">' + escapeHtml(meta) + "</div>" : "") +
      "</td>" +
      '<td class="col-author book-author">' + escapeHtml(book.author) + "</td>" +
      '<td class="col-category"><span class="chip">' + escapeHtml(book.category) + "</span></td>" +
      '<td class="col-copies"><div class="copies">' +
      stockBadge +
      '<span class="copies__detail">de ' +
      nf.format(total) +
      (onLoan
        ? " · " + nf.format(onLoan) + (onLoan === 1 ? " prestado" : " prestados")
        : "") +
      "</span>" +
      "</div></td>" +
      '<td class="cell-actions">' +
      loanBtn +
      ' <button type="button" class="btn btn--ghost btn--sm" data-action="edit" data-id="' +
      escapeHtml(book.id) +
      '">Editar</button>' +
      "</td>" +
      "</tr>"
    );
  }

  function paginationHtml(total, page, totalPages, scope) {
    if (total <= 0) return "";
    var from = (page - 1) * (scope === "loans" ? LOAN_PAGE_SIZE : PAGE_SIZE) + 1;
    var size = scope === "loans" ? LOAN_PAGE_SIZE : PAGE_SIZE;
    var to = Math.min(total, from + size - 1);
    return (
      '<button type="button" class="btn btn--ghost btn--sm" data-page="prev" data-scope="' +
      scope +
      '"' +
      (page <= 1 ? " disabled" : "") +
      ">« Anterior</button>" +
      '<span class="pagination__info">' +
      nf.format(from) +
      "–" +
      nf.format(to) +
      " de " +
      nf.format(total) +
      " · Página " +
      page +
      " de " +
      totalPages +
      "</span>" +
      '<button type="button" class="btn btn--ghost btn--sm" data-page="next" data-scope="' +
      scope +
      '"' +
      (page >= totalPages ? " disabled" : "") +
      ">Siguiente »</button>"
    );
  }

  function renderInventory() {
    var filtered = C.filterBooks(state.books, {
      query: ui.query,
      category: ui.category,
      availability: ui.availability
    });
    var sorted = C.sortBooks(filtered, ui.sort);
    var totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    if (ui.page > totalPages) ui.page = totalPages;
    if (ui.page < 1) ui.page = 1;

    var start = (ui.page - 1) * PAGE_SIZE;
    var pageItems = sorted.slice(start, start + PAGE_SIZE);
    var body = el("books-body");
    body.innerHTML = pageItems.map(bookRow).join("");

    var hasRows = sorted.length > 0;
    el("books-table").hidden = !hasRows;
    el("books-empty").hidden = hasRows;
    el("books-pagination").innerHTML = paginationHtml(sorted.length, ui.page, totalPages, "books");

    var from = hasRows ? start + 1 : 0;
    var to = Math.min(sorted.length, start + PAGE_SIZE);
    el("results-count").textContent = hasRows
      ? "Mostrando " + nf.format(from) + "–" + nf.format(to) + " de " + nf.format(sorted.length) + (sorted.length === 1 ? " libro" : " libros")
      : "Sin resultados";

    var clear = el("clear-search");
    clear.hidden = !el("search-input").value;
  }

  /* ---------- Rendering: loans ---------- */

  function loanMatches(loan, query) {
    if (!query) return true;
    var haystack = C.normalizeText(
      [loan.studentName, loan.studentGroup, loan.bookTitle, loan.bookAuthor].join(" ")
    );
    return query
      .split(" ")
      .filter(Boolean)
      .every(function (term) {
        return haystack.indexOf(term) !== -1;
      });
  }

  function filteredLoans() {
    var now = C.todayISO();
    var query = C.normalizeText(ui.loanQuery);
    var list = state.loans.filter(function (loan) {
      if (ui.loanFilter === "active" && loan.returnedAt) return false;
      if (ui.loanFilter === "overdue" && (loan.returnedAt || !loan.dueAt || loan.dueAt >= now)) return false;
      if (ui.loanFilter === "returned" && !loan.returnedAt) return false;
      return loanMatches(loan, query);
    });

    list.sort(function (a, b) {
      if (!a.returnedAt && !b.returnedAt) {
        return text(a.dueAt).localeCompare(text(b.dueAt));
      }
      if (a.returnedAt && b.returnedAt) {
        return text(b.returnedAt).localeCompare(text(a.returnedAt));
      }
      return text(b.loanedAt).localeCompare(text(a.loanedAt));
    });
    return list;
  }

  function loanRow(loan) {
    var status = C.loanStatus(loan);
    var statusClass =
      status.key === "overdue"
        ? "badge--danger"
        : status.key === "due-today"
          ? "badge--warn"
          : status.key === "returned"
            ? "badge--neutral"
            : "badge--primary";
    var dates = '<div class="book-meta">Prestado: ' + C.formatDate(loan.loanedAt) + "</div>";
    if (loan.returnedAt) {
      dates += '<div class="book-meta">Devuelto: ' + C.formatDate(loan.returnedAt) + "</div>";
    } else {
      dates += '<div class="book-meta">Vence: ' + C.formatDate(loan.dueAt) + "</div>";
    }
    var action = loan.returnedAt
      ? ""
      : '<button type="button" class="btn btn--ghost btn--sm" data-action="return" data-id="' +
        escapeHtml(loan.id) +
        '">Devolver</button>';

    return (
      '<tr class="' + (status.key === "overdue" ? "is-overdue" : "") + '">' +
      "<td>" +
      '<div class="book-title">' + escapeHtml(loan.bookTitle) + "</div>" +
      '<div class="book-meta">' + escapeHtml(loan.bookAuthor) + "</div>" +
      "</td>" +
      "<td>" + escapeHtml(loan.studentName) + "</td>" +
      '<td class="col-group">' + (loan.studentGroup ? escapeHtml(loan.studentGroup) : "—") + "</td>" +
      "<td>" + dates + "</td>" +
      '<td><span class="badge ' + statusClass + '">' + status.label + "</span></td>" +
      '<td class="cell-actions">' + action + "</td>" +
      "</tr>"
    );
  }

  function renderLoans() {
    var list = filteredLoans();
    var totalPages = Math.max(1, Math.ceil(list.length / LOAN_PAGE_SIZE));
    if (ui.loanPage > totalPages) ui.loanPage = totalPages;
    if (ui.loanPage < 1) ui.loanPage = 1;

    var start = (ui.loanPage - 1) * LOAN_PAGE_SIZE;
    var pageItems = list.slice(start, start + LOAN_PAGE_SIZE);
    el("loans-body").innerHTML = pageItems.map(loanRow).join("");

    var hasRows = list.length > 0;
    el("loans-table").hidden = !hasRows;
    el("loans-empty").hidden = hasRows;
    el("loans-pagination").innerHTML = paginationHtml(list.length, ui.loanPage, totalPages, "loans");

    var labels = {
      active: "préstamo activo",
      overdue: "préstamo vencido",
      returned: "préstamo devuelto",
      all: "préstamo"
    };
    var noun = labels[ui.loanFilter] || "préstamo";
    el("loans-count-label").textContent = hasRows
      ? nf.format(list.length) + " " + noun + (list.length === 1 ? "" : "s") + " · página " + ui.loanPage + " de " + totalPages
      : "No hay " + noun + "s para mostrar";
  }

  /* ---------- Rendering: backup ---------- */

  function renderBackup() {
    var stats = C.computeStats(state.books, state.loans);
    var returned = state.loans.length - stats.onLoan;
    var sizeKb = Math.round(JSON.stringify(state).length / 1024);

    el("last-backup-label").textContent = state.settings.lastBackupAt
      ? "Última copia descargada: " + C.formatDateTime(state.settings.lastBackupAt)
      : "Todavía no se descargó ninguna copia de seguridad.";

    el("data-summary").innerHTML = [
      ["Títulos", nf.format(stats.titles)],
      ["Ejemplares", nf.format(stats.totalCopies)],
      ["Disponibles", nf.format(stats.available)],
      ["En préstamo", nf.format(stats.onLoan)],
      ["Vencidos", nf.format(stats.overdue)],
      ["Préstamos devueltos", nf.format(Math.max(0, returned))],
      ["Tamaño aproximado", nf.format(sizeKb) + " KB"],
      ["Guardado automático", storageOk ? "Activo" : "No disponible"]
    ]
      .map(function (pair) {
        return "<dt>" + escapeHtml(pair[0]) + "</dt><dd>" + escapeHtml(pair[1]) + "</dd>";
      })
      .join("");
  }

  function renderAll() {
    renderCategoryOptions();
    renderStats();
    renderInventory();
    renderLoans();
    renderBackup();
    updateTabs();
  }

  /* ---------- Modal helpers ---------- */

  function openModal(title, html, onReady) {
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    if (!modal.open) modal.showModal();
    var focusTarget = modalBody.querySelector("input, select, textarea, button");
    if (focusTarget) {
      setTimeout(function () {
        focusTarget.focus();
      }, 30);
    }
    if (typeof onReady === "function") onReady(modalBody);
  }

  function closeModal() {
    if (modal.open) modal.close();
    modalBody.innerHTML = "";
  }

  function setFormErrors(form, errors) {
    qsa(".is-invalid", form).forEach(function (node) {
      node.classList.remove("is-invalid");
    });
    qsa(".field-error", form).forEach(function (node) {
      node.textContent = "";
    });
    var summary = qs(".form-error-summary", form);
    if (summary) {
      summary.hidden = true;
      summary.textContent = "";
    }

    var keys = Object.keys(errors || {});
    if (!keys.length) return false;

    keys.forEach(function (name) {
      var input = form.elements[name];
      if (input) input.classList.add("is-invalid");
      var message = qs('[data-error-for="' + name + '"]', form);
      if (message) message.textContent = errors[name];
    });

    if (summary) {
      summary.hidden = false;
      summary.textContent = "Revisa los campos marcados para continuar.";
    }
    var first = form.elements[keys[0]];
    if (first && typeof first.focus === "function") first.focus();
    return true;
  }

  function formToObject(form) {
    var data = {};
    new FormData(form).forEach(function (value, key) {
      data[key] = value;
    });
    return data;
  }

  function fieldLabel(label, name, controlHtml, errorFor) {
    return (
      '<label class="field">' +
      '<span class="field__label">' +
      escapeHtml(label) +
      "</span>" +
      controlHtml +
      '<small class="field-error" data-error-for="' +
      escapeHtml(errorFor || name) +
      '"></small>' +
      "</label>"
    );
  }

  function openConfirm(options) {
    var html =
      '<div class="form">' +
      '<p class="card__text">' +
      escapeHtml(options.message) +
      "</p>" +
      '<div class="form-actions">' +
      '<button type="button" class="btn btn--ghost" data-close-modal>Cancelar</button>' +
      '<button type="button" class="btn ' +
      (options.danger ? "btn--danger" : "btn--primary") +
      '" data-confirm>' +
      escapeHtml(options.confirmLabel || "Confirmar") +
      "</button>" +
      "</div></div>";

    openModal(options.title, html, function (root) {
      qs("[data-confirm]", root).addEventListener("click", function () {
        options.onConfirm();
      });
    });
  }

  /* ---------- Book form ---------- */

  function openBookDialog(book) {
    var isEdit = !!book;
    var categories = C.categoryOptions(state.books);
    if (book && categories.indexOf(book.category) === -1) {
      categories.push(book.category);
    }

    var datalist = categories
      .map(function (category) {
        return '<option value="' + escapeHtml(category) + '"></option>';
      })
      .join("");

    var html =
      '<form class="form" novalidate>' +
      '<input type="hidden" name="id" value="' + escapeHtml(book ? book.id : "") + '">' +
      '<p class="form-error-summary" hidden></p>' +
      fieldLabel(
        "Título *",
        "title",
        '<input name="title" maxlength="200" required value="' + escapeHtml(book ? book.title : "") + '">'
      ) +
      fieldLabel(
        "Autor",
        "author",
        '<input name="author" maxlength="160" value="' + escapeHtml(book ? book.author : "") + '">'
      ) +
      fieldLabel(
        "Categoría",
        "category",
        '<input name="category" maxlength="80" list="category-list" value="' +
          escapeHtml(book ? book.category : "Literatura") +
          '">' +
          '<datalist id="category-list">' + datalist + "</datalist>"
      ) +
      '<div class="form-row">' +
      fieldLabel(
        "Editorial",
        "publisher",
        '<input name="publisher" maxlength="160" value="' + escapeHtml(book ? book.publisher : "") + '">'
      ) +
      fieldLabel(
        "Año",
        "year",
        '<input name="year" inputmode="numeric" maxlength="4" placeholder="Ej.: 2007" value="' +
          escapeHtml(book ? book.year : "") +
          '">'
      ) +
      "</div>" +
      fieldLabel(
        "Ejemplares *",
        "copiesTotal",
        '<input name="copiesTotal" type="number" min="1" step="1" required value="' +
          (book ? book.copiesTotal : 1) +
          '">'
      ) +
      fieldLabel(
        "Notas",
        "notes",
        '<textarea name="notes" rows="2" maxlength="500" placeholder="Ubicación, estado, observaciones…">' +
          escapeHtml(book ? book.notes : "") +
          "</textarea>"
      ) +
      '<div class="form-actions">' +
      (isEdit
        ? '<button type="button" class="btn btn--danger-ghost form-actions__danger" data-delete-book>Eliminar libro</button>'
        : "") +
      '<button type="button" class="btn btn--ghost" data-close-modal>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">' +
      (isEdit ? "Guardar cambios" : "Agregar libro") +
      "</button>" +
      "</div>" +
      "</form>";

    openModal(isEdit ? "Editar libro" : "Agregar libro", html, function (root) {
      var form = qs("form", root);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var data = formToObject(form);
        data.copiesTotal = Number(data.copiesTotal);
        var errors = C.validateBook(data);
        if (setFormErrors(form, errors)) return;

        if (data.id) {
          var current = getBook(data.id);
          if (!current) {
            toast("El libro ya no existe.", "error");
            closeModal();
            return;
          }
          var active = activeCountForBook(current.id);
          if (data.copiesTotal < active) {
            setFormErrors(form, {
              copiesTotal:
                "No puedes dejar menos ejemplares que préstamos activos (" + active + ")."
            });
            return;
          }
          current.title = trim(data.title);
          current.author = trim(data.author) || "Autor desconocido";
          current.category = trim(data.category) || "General";
          current.publisher = trim(data.publisher);
          current.year = trim(data.year);
          current.copiesTotal = data.copiesTotal;
          current.copiesAvailable = Math.max(0, data.copiesTotal - active);
          current.notes = trim(data.notes);
          state.loans.forEach(function (loan) {
            if (loan.bookId === current.id && !loan.returnedAt) {
              loan.bookTitle = current.title;
              loan.bookAuthor = current.author;
            }
          });
          toast("Libro actualizado.", "ok");
        } else {
          var total = data.copiesTotal;
          state.books.push({
            id: C.makeId("b"),
            title: trim(data.title),
            author: trim(data.author) || "Autor desconocido",
            category: trim(data.category) || "General",
            publisher: trim(data.publisher),
            year: trim(data.year),
            copiesTotal: total,
            copiesAvailable: total,
            notes: trim(data.notes),
            createdAt: new Date().toISOString()
          });
          toast("Libro agregado al inventario.", "ok");
        }

        state.books = C.reconcileBooks(state.books, state.loans);
        saveState();
        closeModal();
        renderAll();
      });

      var deleteButton = qs("[data-delete-book]", form);
      if (deleteButton && book) {
        deleteButton.addEventListener("click", function () {
          deleteBook(book);
        });
      }
    });
  }

  function deleteBook(book) {
    var active = activeCountForBook(book.id);
    if (active > 0) {
      toast("No se puede eliminar: tiene " + active + " préstamo(s) activo(s).", "error");
      return;
    }
    openConfirm({
      title: "Eliminar libro",
      message:
        "¿Eliminar «" +
        book.title +
        "» del inventario? El historial de préstamos se conserva.",
      confirmLabel: "Eliminar",
      danger: true,
      onConfirm: function () {
        state.books = state.books.filter(function (item) {
          return item.id !== book.id;
        });
        saveState();
        closeModal();
        renderAll();
        toast("Libro eliminado.", "ok");
      }
    });
  }

  /* ---------- Loan dialogs ---------- */

  function openLoanDialog(bookId) {
    var book = getBook(bookId);
    if (!book) {
      toast("No se encontró el libro.", "error");
      return;
    }
    if (book.copiesAvailable <= 0) {
      toast("No quedan ejemplares disponibles de este libro.", "error");
      return;
    }

    var today = C.todayISO();
    var due = C.addDaysISO(today, DEFAULT_LOAN_DAYS);
    var summary =
      '<div class="book-summary">' +
      '<div class="book-summary__title">' + escapeHtml(book.title) + "</div>" +
      '<div class="book-summary__meta">' +
      escapeHtml(book.author) +
      (book.category ? " · " + escapeHtml(book.category) : "") +
      "</div>" +
      '<div class="book-summary__stock"><span class="badge badge--ok">' +
      nf.format(book.copiesAvailable) +
      " disponibles</span> <span class=\"copies__detail\">de " +
      nf.format(book.copiesTotal) +
      "</span></div>" +
      "</div>";

    var html =
      '<form class="form" novalidate>' +
      '<input type="hidden" name="bookId" value="' + escapeHtml(book.id) + '">' +
      '<p class="form-error-summary" hidden></p>' +
      summary +
      fieldLabel(
        "Nombre del alumno *",
        "studentName",
        '<input name="studentName" maxlength="120" required autocomplete="off" placeholder="Apellido y nombre">'
      ) +
      '<div class="form-row">' +
      fieldLabel(
        "Curso / división",
        "studentGroup",
        '<input name="studentGroup" maxlength="40" placeholder="Ej.: 6.º A">'
      ) +
      fieldLabel(
        "Fecha de préstamo",
        "loanedAt",
        '<input name="loanedAt" type="date" required value="' + today + '">'
      ) +
      "</div>" +
      fieldLabel(
        "Devolución pactada *",
        "dueAt",
        '<input name="dueAt" type="date" required value="' + due + '">'
      ) +
      '<div class="form-actions">' +
      '<button type="button" class="btn btn--ghost" data-close-modal>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">Registrar préstamo</button>' +
      "</div>" +
      "</form>";

    openModal("Registrar préstamo", html, function (root) {
      var form = qs("form", root);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var data = formToObject(form);
        var target = getBook(data.bookId);
        var errors = C.validateLoan(data, target);
        if (setFormErrors(form, errors)) return;

        var loan = {
          id: C.makeId("l"),
          bookId: target.id,
          bookTitle: target.title,
          bookAuthor: target.author,
          studentName: trim(data.studentName),
          studentGroup: trim(data.studentGroup),
          loanedAt: data.loanedAt,
          dueAt: data.dueAt,
          returnedAt: null,
          createdAt: new Date().toISOString()
        };

        state.loans.push(loan);
        state.books = C.reconcileBooks(state.books, state.loans);
        saveState();
        closeModal();
        renderAll();
        toast("Préstamo registrado para " + loan.studentName + ".", "ok");
      });
    });
  }

  function openReturnDialog(loanId) {
    var loan = getLoan(loanId);
    if (!loan) {
      toast("No se encontró el préstamo.", "error");
      return;
    }
    if (loan.returnedAt) {
      toast("Este préstamo ya fue devuelto.", "info");
      return;
    }

    var today = C.todayISO();
    var html =
      '<form class="form" novalidate>' +
      '<input type="hidden" name="loanId" value="' + escapeHtml(loan.id) + '">' +
      '<p class="form-error-summary" hidden></p>' +
      '<div class="book-summary">' +
      '<div class="book-summary__title">' + escapeHtml(loan.bookTitle) + "</div>" +
      '<div class="book-summary__meta">Alumno: ' +
      escapeHtml(loan.studentName) +
      (loan.studentGroup ? " · " + escapeHtml(loan.studentGroup) : "") +
      "</div>" +
      '<div class="book-summary__meta">Prestado: ' +
      C.formatDate(loan.loanedAt) +
      " · Vencía: " +
      C.formatDate(loan.dueAt) +
      "</div>" +
      "</div>" +
      fieldLabel(
        "Fecha de devolución",
        "returnedAt",
        '<input name="returnedAt" type="date" required value="' + today + '">'
      ) +
      '<div class="form-actions">' +
      '<button type="button" class="btn btn--ghost" data-close-modal>Cancelar</button>' +
      '<button type="submit" class="btn btn--primary">Registrar devolución</button>' +
      "</div>" +
      "</form>";

    openModal("Registrar devolución", html, function (root) {
      var form = qs("form", root);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var data = formToObject(form);
        var errors = {};
        if (!C.parseISODate(data.returnedAt)) {
          errors.returnedAt = "Indica una fecha válida.";
        } else if (data.returnedAt < loan.loanedAt) {
          errors.returnedAt = "La devolución no puede ser anterior al préstamo.";
        }
        if (setFormErrors(form, errors)) return;

        loan.returnedAt = data.returnedAt;
        state.books = C.reconcileBooks(state.books, state.loans);
        saveState();
        closeModal();
        renderAll();
        toast("Devolución registrada.", "ok");
      });
    });
  }

  /* ---------- Book picker ---------- */

  function renderPickerList(query) {
    var container = qs("#picker-list", modalBody);
    if (!container) return;

    var results = C.sortBooks(
      C.filterBooks(state.books, { query: query, availability: "available" }),
      "title-asc"
    ).slice(0, 25);

    if (!results.length) {
      container.innerHTML = '<p class="picker-empty">No hay libros disponibles con esa búsqueda.</p>';
      return;
    }

    container.innerHTML = results
      .map(function (book) {
        return (
          '<button type="button" class="picker-item" data-pick-book="' +
          escapeHtml(book.id) +
          '">' +
          "<span>" +
          '<span class="picker-item__title">' + escapeHtml(book.title) + "</span>" +
          '<span class="picker-item__meta">' + escapeHtml(book.author) + "</span>" +
          "</span>" +
          '<span class="badge badge--ok">' + nf.format(book.copiesAvailable) + " disp.</span>" +
          "</button>"
        );
      })
      .join("");
  }

  function openBookPicker() {
    var html =
      '<div class="picker">' +
      '<div class="search picker-search">' +
      '<svg class="search__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"></circle>' +
      '<path d="m16.5 16.5 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>' +
      "</svg>" +
      '<input id="picker-search" type="search" placeholder="Buscar libro por título o autor…" autocomplete="off" aria-label="Buscar libro para prestar">' +
      "</div>" +
      '<div class="picker-list" id="picker-list"></div>' +
      "</div>";

    openModal("Elegir libro para prestar", html, function (root) {
      var input = qs("#picker-search", root);
      input.addEventListener(
        "input",
        debounce(function () {
          renderPickerList(input.value);
        }, 100)
      );
      renderPickerList("");
    });
  }

  /* ---------- Backup / import / export ---------- */

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      link.remove();
    }, 1200);
  }

  function downloadText(content, mime, filename) {
    downloadBlob(new Blob([content], { type: mime + ";charset=utf-8" }), filename);
  }

  function exportJson() {
    var payload = {
      app: "biblioteca-escolar",
      version: 1,
      exportedAt: new Date().toISOString(),
      books: state.books,
      loans: state.loans,
      settings: state.settings
    };
    downloadText(
      JSON.stringify(payload, null, 2),
      "application/json",
      "biblioteca-escolar-respaldo-" + C.todayISO() + ".json"
    );
    state.settings.lastBackupAt = new Date().toISOString();
    saveState();
    renderBackup();
    toast("Copia de seguridad descargada.", "ok");
  }

  function importJsonFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(reader.result);
      } catch (error) {
        toast("El archivo no es un JSON válido.", "error");
        return;
      }

      var next = parseStoredState(parsed);
      if (!next) {
        toast("El archivo no tiene el formato esperado.", "error");
        return;
      }

      openConfirm({
        title: "Restaurar copia de seguridad",
        message:
          "Se reemplazarán los datos actuales por los del archivo: " +
          next.books.length +
          " libros y " +
          next.loans.length +
          " préstamos. Esta acción no se puede deshacer.",
        confirmLabel: "Restaurar",
        danger: true,
        onConfirm: function () {
          state = next;
          saveState();
          closeModal();
          renderAll();
          setView("inventory");
          toast("Copia restaurada correctamente.", "ok");
        }
      });
    };
    reader.onerror = function () {
      toast("No se pudo leer el archivo.", "error");
    };
    reader.readAsText(file);
  }

  function exportBooksCsv() {
    downloadText(
      C.booksToCSV(state.books),
      "text/csv",
      "biblioteca-escolar-inventario-" + C.todayISO() + ".csv"
    );
    toast("Inventario exportado en CSV.", "ok");
  }

  function exportLoansCsv() {
    downloadText(
      C.loansToCSV(state.loans),
      "text/csv",
      "biblioteca-escolar-prestamos-" + C.todayISO() + ".csv"
    );
    toast("Préstamos exportados en CSV.", "ok");
  }

  function resetCatalog() {
    var seedCount = Array.isArray(window.SEED_BOOKS) ? window.SEED_BOOKS.length : 0;
    openConfirm({
      title: "Restaurar catálogo inicial",
      message:
        "Se borrarán todos los préstamos y cambios, y se volverán a cargar los " +
        nf.format(seedCount) +
        " libros del inventario 2025. Esta acción no se puede deshacer.",
      confirmLabel: "Restaurar catálogo",
      danger: true,
      onConfirm: function () {
        state = createInitialState();
        saveState();
        closeModal();
        ui.page = 1;
        ui.loanPage = 1;
        renderAll();
        setView("inventory");
        toast("Catálogo inicial restaurado.", "ok");
      }
    });
  }

  /* ---------- Events ---------- */

  function bindEvents() {
    qsa(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        setView(tab.getAttribute("data-view"));
      });
    });

    qsa("[data-go-backup]").forEach(function (button) {
      button.addEventListener("click", function () {
        setView("backup");
      });
    });

    document.addEventListener("click", function (event) {
      if (event.target.closest("[data-close-modal]")) {
        event.preventDefault();
        closeModal();
      }
    });

    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });

    modalBody.addEventListener("click", function (event) {
      var pick = event.target.closest("[data-pick-book]");
      if (!pick) return;
      var id = pick.getAttribute("data-pick-book");
      closeModal();
      setTimeout(function () {
        openLoanDialog(id);
      }, 60);
    });

    var searchInput = el("search-input");
    searchInput.addEventListener(
      "input",
      debounce(function () {
        ui.query = searchInput.value;
        ui.page = 1;
        renderInventory();
      }, 120)
    );

    el("clear-search").addEventListener("click", function () {
      searchInput.value = "";
      ui.query = "";
      ui.page = 1;
      renderInventory();
      searchInput.focus();
    });

    el("filter-category").addEventListener("change", function (event) {
      ui.category = event.target.value;
      ui.page = 1;
      renderInventory();
    });

    el("filter-availability").addEventListener("change", function (event) {
      ui.availability = event.target.value;
      ui.page = 1;
      renderInventory();
    });

    el("sort-books").addEventListener("change", function (event) {
      ui.sort = event.target.value;
      ui.page = 1;
      renderInventory();
    });

    el("btn-add-book").addEventListener("click", function () {
      openBookDialog(null);
    });

    el("books-body").addEventListener("click", function (event) {
      var button = event.target.closest("[data-action]");
      if (!button) return;
      var id = button.getAttribute("data-id");
      if (button.getAttribute("data-action") === "loan") openLoanDialog(id);
      if (button.getAttribute("data-action") === "edit") openBookDialog(getBook(id));
    });

    el("btn-print").addEventListener("click", function () {
      var filtered = C.filterBooks(state.books, {
        query: ui.query,
        category: ui.category,
        availability: ui.availability
      });
      var sorted = C.sortBooks(filtered, ui.sort);
      el("books-body").innerHTML = sorted.map(bookRow).join("");
      el("books-table").hidden = sorted.length === 0;
      el("books-empty").hidden = sorted.length > 0;
      el("print-meta").textContent =
        nf.format(sorted.length) +
        (sorted.length === 1 ? " título" : " títulos") +
        " · " +
        C.formatDate(C.todayISO());
      window.print();
    });

    window.addEventListener("afterprint", function () {
      renderInventory();
    });

    var loanSearch = el("loan-search");
    loanSearch.addEventListener(
      "input",
      debounce(function () {
        ui.loanQuery = loanSearch.value;
        ui.loanPage = 1;
        renderLoans();
      }, 120)
    );

    el("filter-loans").addEventListener("change", function (event) {
      ui.loanFilter = event.target.value;
      ui.loanPage = 1;
      renderLoans();
    });

    el("btn-new-loan").addEventListener("click", function () {
      openBookPicker();
    });

    el("loans-body").addEventListener("click", function (event) {
      var button = event.target.closest('[data-action="return"]');
      if (button) openReturnDialog(button.getAttribute("data-id"));
    });

    el("books-pagination").addEventListener("click", function (event) {
      var button = event.target.closest("[data-page]");
      if (!button || button.disabled) return;
      ui.page += button.getAttribute("data-page") === "next" ? 1 : -1;
      renderInventory();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    el("loans-pagination").addEventListener("click", function (event) {
      var button = event.target.closest("[data-page]");
      if (!button || button.disabled) return;
      ui.loanPage += button.getAttribute("data-page") === "next" ? 1 : -1;
      renderLoans();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    el("btn-export-json").addEventListener("click", exportJson);
    el("btn-import-json").addEventListener("click", function () {
      var input = el("import-file");
      input.value = "";
      input.click();
    });
    el("import-file").addEventListener("change", function (event) {
      var file = event.target.files && event.target.files[0];
      if (file) importJsonFile(file);
    });
    el("btn-export-books-csv").addEventListener("click", exportBooksCsv);
    el("btn-export-loans-csv").addEventListener("click", exportLoansCsv);
    el("btn-reset").addEventListener("click", resetCatalog);

    document.addEventListener("keydown", function (event) {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag);

      if (event.key === "/" && !typing && !modal.open) {
        event.preventDefault();
        setView("inventory");
        el("search-input").focus();
      }

      if (event.key === "Escape" && document.activeElement === el("search-input")) {
        el("search-input").value = "";
        ui.query = "";
        ui.page = 1;
        renderInventory();
      }
    });
  }

  /* ---------- Start ---------- */

  function init() {
    if (!C) {
      document.body.innerHTML =
        '<p style="padding:24px;font-family:sans-serif">No se pudo cargar la aplicación (falta core.js).</p>';
      return;
    }
    if (!Array.isArray(window.SEED_BOOKS) || !window.SEED_BOOKS.length) {
      document.body.innerHTML =
        '<p style="padding:24px;font-family:sans-serif">No se pudo cargar el catálogo inicial (falta seed.js).</p>';
      return;
    }

    loadState();
    bindEvents();
    renderAll();
    updateTabs();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
