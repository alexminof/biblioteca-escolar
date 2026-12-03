#!/usr/bin/env python3
"""Build assets/seed.js from the library inventory PDF.

Usage:
    python tools/build_seed.py "Inventario de LIBROS 2025.pdf"

Requires pdfplumber (pip install pdfplumber).

The script only keeps bibliographic fields (title, author, publisher, year and
number of copies). It intentionally ignores page headers, school names and any
other administrative data from the PDF.
"""

import argparse
import datetime as dt
import difflib
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict

try:
    import pdfplumber
except ImportError:  # pragma: no cover
    sys.exit("Falta pdfplumber. Instala con: pip install pdfplumber")

CATEGORY_ORDER = [
    "Textos escolares",
    "Literatura",
    "Cuentos y relatos",
    "Novela",
    "Poesía",
    "Teatro",
    "Referencia",
    "General",
]


def clean(value):
    if value is None:
        return ""
    return re.sub(r"\s+", " ", str(value).replace("\n", " ")).strip()


def norm_key(value):
    value = unicodedata.normalize("NFKD", value or "")
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    value = value.lower()
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def strip_suffix(key):
    key = re.sub(
        r"\b(y otros|y otras|otros|otras|comp|compilador|compiladora|"
        r"ed|editor|editora|adap|adaptador|adaptadora|il|ilustrador|ilustradora)\b",
        " ",
        key,
    )
    return re.sub(r"\s+", " ", key).strip()


def authors_match(a, b):
    a = strip_suffix(a)
    b = strip_suffix(b)
    if not a or not b:
        return False
    if a == b:
        return True
    if a.split()[0] == b.split()[0]:
        initials_a = "".join(word[0] for word in a.split()[1:3])
        initials_b = "".join(word[0] for word in b.split()[1:3])
        if initials_a and initials_b and initials_a[0] == initials_b[0]:
            return True
    return difflib.SequenceMatcher(None, a, b).ratio() >= 0.9


def suggest_category(title):
    value = norm_key(title)
    if re.search(r"\b(diccionario|enciclopedia|atlas|almanaque|manual)\b", value):
        return "Referencia"
    if re.search(r"\b(constitucion|leyes|codigo)\b", value):
        return "Referencia"
    if re.search(r"\b(teatro)\b", value):
        return "Teatro"
    if re.search(r"\b(poesia|poemas|poemario|versos)\b", value):
        return "Poesía"
    if re.search(r"\b(cuento|cuentos|relato|relatos|fabula|fabulas|leyenda|leyendas)\b", value):
        return "Cuentos y relatos"
    if re.search(r"\b(novela)\b", value):
        return "Novela"
    if re.search(
        r"\b(lengua|matematica|matematicas|ciencias|sociales|historia|geografia|"
        r"biologia|fisica|quimica|ingles|practicas del lenguaje|formacion etica|"
        r"educacion artistica|tecnologia|zoologia)\b",
        value,
    ):
        return "Textos escolares"
    return "Literatura"


def extract_rows(pdf_path):
    rows = []
    with pdfplumber.open(pdf_path) as pdf:
        total = len(pdf.pages)
        for index, page in enumerate(pdf.pages):
            for table in page.extract_tables():
                for raw_row in table:
                    if not raw_row:
                        continue
                    cells = [clean(cell) for cell in raw_row]
                    joined = " ".join(cells).lower()
                    if "inventario" in joined and ("fecha" in joined or "autor" in joined):
                        continue
                    if len(cells) < 7:
                        cells += [""] * (8 - len(cells))
                    date, number, author, title, imprint, price, binding, signature = cells[:8]
                    if not re.match(r"^\d{1,2}/\d{1,2}/\d{2,4}$", date):
                        if not re.match(r"^\d{1,5}\b", number):
                            continue
                    if not title and not author:
                        continue
                    rows.append(
                        {
                            "page": index + 1,
                            "fecha": date,
                            "num": number,
                            "autor": author,
                            "titulo": title,
                            "pie": imprint,
                            "precio": price,
                            "encuadernacion": binding,
                            "signatura": signature,
                        }
                    )
            if (index + 1) % 50 == 0:
                print(f"  página {index + 1}/{total} · {len(rows)} filas", file=sys.stderr, flush=True)
    return rows


def fix_rows(rows):
    fixed = []
    previous_by_page = {}
    for row in rows:
        row = dict(row)
        title = clean(row["titulo"])
        author = clean(row["autor"])
        imprint = clean(row["pie"])
        price = clean(row["precio"])
        binding = clean(row["encuadernacion"])
        signature = clean(row["signatura"])

        # A handful of pages have an extra empty grid column that shifts cells.
        if not title and imprint and not re.search(
            r"\b(Bs|Buenos|Capital|Madrid|Mexico|Espa|S\.n|S\.A|19\d\d|20\d\d)\b", imprint
        ):
            title, imprint, price, binding, signature = imprint, price, binding, signature, ""

        # Sometimes the title cell is merged into the previous row.
        if not title:
            previous = previous_by_page.get(row["page"])
            if previous and previous["autor"] == author and previous["titulo"]:
                title = previous["titulo"]

        parts = [part.strip() for part in title.split("  ") if part.strip()]
        if len(parts) == 2 and norm_key(parts[0]) == norm_key(parts[1]):
            title = parts[0]

        row.update(
            titulo=title,
            autor=author,
            pie=imprint,
            precio=price,
            encuadernacion=binding,
            signatura=signature,
        )
        previous_by_page[row["page"]] = row
        fixed.append(row)
    return fixed


def build_books(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[norm_key(row["titulo"])].append(row)

    books = []
    for items in groups.values():
        author_counts = Counter(row["autor"] for row in items)
        clusters = []

        for raw_author, count in sorted(author_counts.items(), key=lambda item: (-item[1], item[0])):
            key = norm_key(raw_author)
            assigned = None
            for cluster in clusters:
                if not key and not cluster["key"]:
                    assigned = cluster
                    break
                if key and cluster["key"] and authors_match(key, cluster["key"]):
                    assigned = cluster
                    break
            if assigned is None:
                assigned = {"key": key, "variants": Counter()}
                clusters.append(assigned)
            assigned["variants"][raw_author] += count

        for cluster in clusters:
            members = [row for row in items if row["autor"] in cluster["variants"]]
            if not members:
                continue
            display_author = cluster["variants"].most_common(1)[0][0] or "Autor desconocido"
            display_title = Counter(row["titulo"] for row in members).most_common(1)[0][0]
            publisher = Counter(row["pie"] for row in members if row["pie"])
            display_publisher = publisher.most_common(1)[0][0] if publisher else ""
            years = re.findall(r"\b(19\d{2}|20\d{2})\b", display_publisher)
            books.append(
                {
                    "title": display_title,
                    "author": display_author,
                    "category": suggest_category(display_title),
                    "publisher": display_publisher,
                    "year": years[-1] if years else "",
                    "copiesTotal": len(members),
                }
            )

    merged = {}
    for book in books:
        key = (norm_key(book["title"]), norm_key(book["author"]))
        if key in merged:
            merged[key]["copiesTotal"] += book["copiesTotal"]
        else:
            merged[key] = book

    books = list(merged.values())
    books.sort(key=lambda book: (norm_key(book["title"]), norm_key(book["author"])))
    for index, book in enumerate(books, 1):
        book["id"] = f"b{index:04d}"
        book["notes"] = ""

    books.sort(
        key=lambda book: (
            CATEGORY_ORDER.index(book["category"]) if book["category"] in CATEGORY_ORDER else 99,
            norm_key(book["title"]),
            norm_key(book["author"]),
        )
    )
    for index, book in enumerate(books, 1):
        book["id"] = f"b{index:04d}"
    return books


def write_seed(books, rows, output_path):
    total_copies = sum(book["copiesTotal"] for book in books)
    meta = {
        "source": "Inventario de libros 2025",
        "generatedAt": dt.date.today().isoformat(),
        "totalRows": len(rows),
        "totalBooks": len(books),
        "totalCopies": total_copies,
    }
    lines = [
        "/* Catálogo inicial generado a partir de la planilla de inventario de libros 2025.",
        "   No editar a mano: la app guarda los cambios en el navegador. */",
        "window.SEED_BOOKS = [",
    ]
    for book in books:
        lines.append(json.dumps(book, ensure_ascii=False) + ",")
    lines.append("];")
    lines.append("window.SEED_META = " + json.dumps(meta, ensure_ascii=False) + ";")
    with open(output_path, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines) + "\n")
    return meta


def main():
    parser = argparse.ArgumentParser(description="Genera assets/seed.js desde el PDF de inventario.")
    parser.add_argument("pdf", help="Ruta al PDF de la planilla de inventario")
    parser.add_argument("--out", default="assets/seed.js", help="Archivo de salida (por defecto: assets/seed.js)")
    args = parser.parse_args()

    print("Extrayendo tablas del PDF…", file=sys.stderr)
    rows = extract_rows(args.pdf)
    print(f"Filas extraídas: {len(rows)}", file=sys.stderr)

    rows = fix_rows(rows)
    books = build_books(rows)
    meta = write_seed(books, rows, args.out)

    print(
        f"Listo: {meta['totalBooks']} títulos y {meta['totalCopies']} ejemplares en {args.out}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
