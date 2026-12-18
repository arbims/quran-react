#!/usr/bin/env python3
"""Recalage des coordonnées CC0 de noureddin/quran-pages sur nos JPEG Hafs.

Usage : python3 scripts/align-hafs-layouts.py [pages...] [--write]
Nécessite numpy, Pillow et scipy. Les images de référence Dar-ul-Ma'refa
servent uniquement au recalage pixel à pixel et ne sont pas redistribuées.
"""

import argparse
import gzip
import json
import math
import tempfile
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.optimize import minimize

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://raw.githubusercontent.com/noureddin/quran-pages/HEAD/2"
CACHE = Path(tempfile.gettempdir()) / "hafs-tajwid-reference"


def fetch(path):
    dest = CACHE / path
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(f"{BASE}/{path}", timeout=15) as response:
                    dest.write_bytes(response.read())
                break
            except OSError:
                if attempt == 2:
                    raise
    return dest


def reference_image(page):
    sub = f"776x1053-jpg/{page}.jpg" if page <= 2 else f"776x1053-webp/{page}.webp"
    return Image.open(fetch(f"pages/{sub}"))


def ink(image):
    # La couleur de tajwid fait partie du texte, y compris les gris légers.
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    return np.clip((251 - rgb.min(axis=2)) / 200, 0, 1)


def register(page, reference, target):
    # Approximations du recadrage des bordures, affinées pour chaque JPEG.
    if page <= 2:
        sx, sy, dx, dy = 1.209, 1.208, 45 if page == 1 else 15, 70
        x0, x1, y0, y1 = 156, 600, 255, 835
    else:
        sx, sy, dx, dy = 1.56, 1.56, -25 if page % 2 else -176, -29
        x0 = 45 if page % 2 else 141
        x1, y0, y1 = x0 + 580, 50, 958
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    params = np.array([sx * cx + dx, sy * cy + dy, sx * 300, sy * 300])

    for step, blur in [(8, 3.2), (5, 1.4), (4, 0.7)]:
        yy, xx = np.mgrid[y0:y1:step, x0:x1:step]
        u, v = (xx.ravel() - cx) / 300, (yy.ravel() - cy) / 300
        ref = gaussian_filter(reference, blur)[yy, xx].ravel()
        dst = gaussian_filter(target, blur * 1.4)
        aa = (ref - ref.mean()) / ref.std()

        def loss(p):
            bb = map_coordinates(dst, [v * p[3] + p[1], u * p[2] + p[0]], order=1)
            return -float(np.mean(aa * (bb - bb.mean()))) / max(0.001, float(bb.std()))

        params = minimize(loss, params, method="Powell", options={"maxiter": 20}).x
    score = -loss(params)
    sx, sy = params[2:] / 300
    dx, dy = params[:2] - (sx * cx, sy * cy)
    return score, (sx, sy, dx, dy)


def load_layout(page):
    path = ROOT / f"assets/word_data/pages_gz/{page}.json.gz"
    return path, json.loads(gzip.decompress(path.read_bytes()))


def ayah_groups(page, data, words):
    page_data = {key: values[page - 1] for key, values in data.items()}
    if page == 600:
        # Le deuxième titre et sa basmala sont indexés un mot trop tôt.
        page_data.update(headers=[11, 60], basmalaat=[12, 61])
    if page == 602:
        page_data.update(headers=[0, 23, 57], basmalaat=[1, 24, 58])
    excluded = set(page_data["headers"]) | set(page_data["basmalaat"])
    markers = set(page_data["ayat"])
    raw_groups = [([], None)]
    for line, end in enumerate(page_data["lineends"], 1):
        start = 0 if line == 1 else page_data["lineends"][line - 2] + 1
        for i in range(start, end + 1):
            if i in excluded:
                continue
            ref = (page_data["words"][i], line)
            if i in markers:
                raw_groups[-1] = (raw_groups[-1][0], ref)
                raw_groups.append(([], None))
            else:
                raw_groups[-1][0].append(ref)
    groups = [([], None)]
    for word in words:
        if word["marker"]:
            groups[-1] = (groups[-1][0], word)
            groups.append(([], None))
        else:
            groups[-1][0].append(word)
    if len(raw_groups) != len(groups):
        raise ValueError(f"page {page} : nombre de médaillons différent")
    yield from zip(raw_groups, groups)


def bounds(rect, transform, shape):
    x, y, w, h = rect
    sx, sy, dx, dy = transform
    height, width = shape
    return (
        max(0, round(x * sx + dx)), max(0, round(y * sy + dy)),
        min(width, round((x + w) * sx + dx)), min(height, round((y + h) * sy + dy)),
    )


def trim(rect, pixels):
    x0, y0, x1, y1 = rect
    # Les cellules de référence se touchent. Couper à l'intérieur de ces
    # cellules (sans marge écran) protège les voisins et les médaillons.
    region = pixels[y0:y1, x0:x1]
    ys, xs = np.where(region >= 0.12)
    if len(xs) < 4:
        raise ValueError(f"cellule sans encre : {rect}")
    left = max(0, int(xs.min()) - 2)
    right = min(x1 - x0, int(xs.max()) + 3)
    top = max(0, int(ys.min()) - 2)
    bottom = min(y1 - y0, int(ys.max()) + 3)
    return [x0 + left, y0 + top, right - left, bottom - top]


def split_cell(rect, ratios, pixels):
    x0, y0, x1, y1 = rect
    projection = pixels[y0:y1, x0:x1].sum(axis=0)
    cuts = [x0]
    for ratio in ratios:
        expected = round((x1 - x0) * ratio)
        radius = min(13, (x1 - x0) // 10)
        i = min(
            range(max(cuts[-1] - x0 + 1, expected - radius), min(x1 - x0, expected + radius + 1)),
            key=lambda i: projection[i - 1:i + 2].sum() + abs(i - expected) * 0.3,
        )
        cuts.append(x0 + i)
    cuts.append(x1)
    return list(reversed([(a, y0, b, y1) for a, b in zip(cuts, cuts[1:])]))


def align_words(page, layout, data, transform, pixels):
    def assign(word, cell, line):
        rect = trim(cell, pixels)
        word.update(rect=rect, parts=[rect], line=line, marker=rect if word["marker"] else None)

    for (refs, ref_marker), (words, marker) in ayah_groups(page, data, layout["words"]):
        cells = [(bounds(r, transform, pixels.shape), line) for r, line in refs]
        if len(cells) != len(words):
            key = (words[0]["surah"], words[0]["ayah"])
            if key == (1, 1) and len(cells) == 1 and len(words) == 4:
                # La basmala numérotée d'Al-Fatiha est une cellule dans la source.
                ratios, index = (0.23, 0.36, 0.45), 0
            elif key in {(4, 78), (18, 49), (25, 7), (70, 36)} and len(cells) == len(words) - 1:
                # La source regroupe مال et le mot qui le suit.
                index = next(i for i, w in enumerate(words) if "مَالِ" in w["text"])
                ratios = (0.59,)
            else:
                raise ValueError(f"page {page}, {key}: {len(cells)} cellules pour {len(words)} mots")
            cell, line = cells[index]
            cells[index:index + 1] = [(r, line) for r in split_cell(cell, ratios, pixels)]
        for word, (cell, line) in zip(words, cells, strict=True):
            assign(word, cell, line)
        if marker:
            cell, line = ref_marker
            assign(marker, bounds(cell, transform, pixels.shape), line)

    if page == 379:
        # Dans notre tirage, بسم est au début de la ligne 10. Les deux
        # lignes sont recomposées autour de ce mot, pas simplement décalées.
        by_id = {word["id"]: word for word in layout["words"]}
        for line, first, top, bottom, cuts in [
            (9, 77, 520, 581, [640, 570, 534, 485, 447, 345, 297, 251, 207, 173, 80, 19]),
            (10, 88, 581, 640, [640, 595, 553, 465, 399, 350, 312, 258, 221, 161, 63, 19]),
        ]:
            for i, (right, left) in enumerate(zip(cuts, cuts[1:]), first):
                cell = tuple(round(n * 1000 / 659) for n in (left, top, right, bottom))
                assign(by_id[f"p0379-w{i:03d}"], cell, line)
        # Garder le petit symbole de prosternation à côté du médaillon 26.
        marker = next(w for w in layout["words"] if w["ayah"] == 26 and w["marker"])
        cell = tuple(round(n * 1000 / 659) for n in (178, 334, 223, 391))
        assign(marker, cell, 6)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pages", type=int, nargs="*")
    parser.add_argument("--diagnose", action="store_true")
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--preview", type=Path)
    args = parser.parse_args()
    keys = ("words", "lineends", "ayat", "headers", "basmalaat")
    data = {key: json.loads(fetch(f"data/{key}.json").read_bytes()) for key in keys}
    pages = args.pages or range(1, 605)
    if args.diagnose:
        for page in pages:
            _, layout = load_layout(page)
            for (refs, _), (words, _) in ayah_groups(page, data, layout["words"]):
                if len(refs) != len(words):
                    print(page, len(refs), len(words), [(w["surah"], w["ayah"], w["text"]) for w in words])
        return

    def align(page):
        path, layout = load_layout(page)
        with Image.open(ROOT / f"assets/quran/page_{page:03d}.jpg") as scan:
            pixels = ink(scan)
            with reference_image(page) as reference:
                score, transform = register(page, ink(reference), pixels)
            if score < 0.88:
                raise ValueError(f"page {page}: recalage trop incertain ({score:.3f})")
            align_words(page, layout, data, transform, pixels)
            if args.preview:
                preview = scan.copy()
                draw = ImageDraw.Draw(preview)
                for w in layout["words"]:
                    x, y, width, height = w["rect"]
                    draw.rectangle((x, y, x + width - 1, y + height - 1), outline="blue" if w["marker"] else "red")
                args.preview.mkdir(parents=True, exist_ok=True)
                preview.save(args.preview / f"hafs-{page:03d}.png")
        payload = json.dumps(layout, ensure_ascii=False, separators=(",", ":")).encode()
        return path, gzip.compress(payload, mtime=0), score

    results, errors = [], []
    with ThreadPoolExecutor(max_workers=12) as pool:
        jobs = {pool.submit(align, page): page for page in pages}
        for i, job in enumerate(as_completed(jobs), 1):
            page = jobs[job]
            try:
                result = job.result()
                results.append(result)
                if result[2] < 0.96:
                    print(f"page {page}: corrélation {result[2]:.4f}", flush=True)
            except Exception as error:
                errors.append(page)
                print(f"page {page}: {error}", flush=True)
            if i % 100 == 0:
                print(f"{i}/{len(pages)} pages vérifiées", flush=True)
    if errors:
        raise SystemExit(f"Échec du recalage : {sorted(errors)}. Aucun plan remplacé.")
    for path, compressed, _ in results:
        if args.write:
            path.write_bytes(compressed)
    print(f"{len(results)} pages alignées, corrélation minimale {min(r[2] for r in results):.4f}")


if __name__ == "__main__":
    main()
