#!/usr/bin/env python3
"""Positions de mots du mushaf حفص (pages 1–604) alignées sur assets/quran.

Télécharge le texte et les numéros de ligne (API Quran.com, mushaf médinois),
puis place chaque mot sur la ligne détectée dans le JPEG de l'application.
"""

from __future__ import annotations

import gzip
import json
import re
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
IMG_DIR = ROOT / "assets" / "quran"
GZ_DIR = ROOT / "assets" / "word_data" / "pages_gz"
SEARCH_PATH = ROOT / "assets" / "search" / "ayah_search.json"
CACHE = Path("/tmp/hafs-api-pages")

# Centres des 15 lignes sur une planche de hauteur 1552 (page 3).
CANON_CENTERS = np.array(
    [71.5, 169, 261, 354, 448, 542, 637, 732, 827, 920, 1014, 1107, 1205, 1299, 1391],
    dtype=np.float64,
)
CANON_HEIGHT = 1552.0

HAFS_AYAHS = {
    1: 7, 2: 286, 3: 200, 4: 176, 5: 120, 6: 165, 7: 206, 8: 75, 9: 129,
    10: 109, 11: 123, 12: 111, 13: 43, 14: 52, 15: 99, 16: 128, 17: 111,
    18: 110, 19: 98, 20: 135, 21: 112, 22: 78, 23: 118, 24: 64, 25: 77,
    26: 227, 27: 93, 28: 88, 29: 69, 30: 60, 31: 34, 32: 30, 33: 73, 34: 54,
    35: 45, 36: 83, 37: 182, 38: 88, 39: 75, 40: 85, 41: 54, 42: 53, 43: 89,
    44: 59, 45: 37, 46: 35, 47: 38, 48: 29, 49: 18, 50: 45, 51: 60, 52: 49,
    53: 62, 54: 55, 55: 78, 56: 96, 57: 29, 58: 22, 59: 24, 60: 13, 61: 14,
    62: 11, 63: 11, 64: 18, 65: 12, 66: 12, 67: 30, 68: 52, 69: 52, 70: 44,
    71: 28, 72: 28, 73: 20, 74: 56, 75: 40, 76: 31, 77: 50, 78: 40, 79: 46,
    80: 42, 81: 29, 82: 19, 83: 36, 84: 25, 85: 22, 86: 17, 87: 19, 88: 26,
    89: 30, 90: 20, 91: 15, 92: 21, 93: 11, 94: 8, 95: 8, 96: 19, 97: 5,
    98: 8, 99: 8, 100: 11, 101: 11, 102: 8, 103: 3, 104: 9, 105: 5, 106: 4,
    107: 7, 108: 3, 109: 6, 110: 3, 111: 5, 112: 4, 113: 5, 114: 6,
}

DIACRITICS = re.compile(
    r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]"
)
LETTERS = re.compile(r"[\u0621-\u063A\u0641-\u064A\u0671]")


def fetch_page(page: int) -> dict:
    CACHE.mkdir(parents=True, exist_ok=True)
    dest = CACHE / f"{page}.json"
    if dest.exists() and dest.stat().st_size > 80:
        return json.loads(dest.read_text(encoding="utf-8"))
    url = (
        "https://api.quran.com/api/v4/verses/by_page/"
        f"{page}?words=true&word_fields=text_uthmani&per_page=300"
    )
    req = urllib.request.Request(url, headers={"User-Agent": "quran-hafs-layouts/1.0"})
    last_error: Exception | None = None
    for _ in range(4):
        try:
            with urllib.request.urlopen(req, timeout=40) as res:
                payload = json.load(res)
            dest.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            return payload
        except Exception as exc:  # noqa: BLE001 — retry réseau
            last_error = exc
    raise RuntimeError(f"page {page}: {last_error}")


def word_text(word: dict) -> str:
    raw = word.get("text_uthmani") or word.get("text") or ""
    return raw if isinstance(raw, str) else ""


def letter_weight(text: str, is_end: bool) -> float:
    if is_end:
        return 2.4
    letters = LETTERS.findall(DIACRITICS.sub("", text))
    return float(max(1, len(letters)))


def content_x(im: np.ndarray) -> tuple[int, int]:
    height, width = im.shape[:2]
    y0, y1 = int(height * 0.22), int(height * 0.78)
    sample = im[y0:y1:3]
    white = (
        (sample[:, :, 0] > 232)
        & (sample[:, :, 1] > 232)
        & (sample[:, :, 2] > 220)
    )
    counts = white.sum(axis=0)
    inside = counts > white.shape[0] * 0.28
    best: tuple[int, int] | None = None
    start: int | None = None
    flags = np.append(inside, False)
    for i, flag in enumerate(flags):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            if best is None or i - start > best[1] - best[0]:
                best = (start, i - 1)
            start = None
    if best is None:
        return 30, width - 30
    return max(0, best[0] + 8), min(width - 1, best[1] - 8)


def text_bands(im: np.ndarray, x0: int, x1: int) -> list[tuple[int, int]]:
    crop = im[:, x0:x1:2]
    lum = crop.mean(axis=2)
    sat = crop.max(axis=2) - crop.min(axis=2)
    ink = (lum < 140) | ((sat > 40) & (lum < 220))
    row = ink.sum(axis=1)
    width = max(1, crop.shape[1])
    flags = row > max(8, width * 0.035)
    kernel = np.ones(3, dtype=np.int16)
    smooth = np.convolve(flags.astype(np.int16), kernel, mode="same") >= 2
    bands: list[tuple[int, int]] = []
    start: int | None = None
    padded = np.append(smooth, False)
    height = im.shape[0]
    for y, flag in enumerate(padded):
        if flag and start is None:
            start = y
        elif not flag and start is not None:
            if 30 <= y - start <= 140 and start > 32 and y < height - 8:
                bands.append((start, y - 1))
            start = None
    return bands


def line_boxes(
    page: int,
    height: int,
    bands: list[tuple[int, int]],
    api_lines: list[int],
) -> dict[int, tuple[int, int]]:
    if height < 1500:
        # Planches d'ouverture : bannière de sourate, et parfois une basmala
        # hors verset, au-dessus des lignes réellement indexées.
        core = [b for b in bands if b[0] < height * 0.78 and (b[1] - b[0]) >= 45]
        while len(core) > len(api_lines):
            top, bottom = core[-1]
            if top > height * 0.72 and (bottom - top) < 55:
                core.pop()
            else:
                core.pop(0)
        if len(core) != len(api_lines):
            raise RuntimeError(
                f"page {page}: {len(core)} bandes pour {len(api_lines)} lignes {api_lines}"
            )
        return {line: band for line, band in zip(api_lines, core)}

    scale = height / CANON_HEIGHT
    grid = CANON_CENTERS * scale
    centers = [((a + b) / 2, (a, b)) for a, b in bands]
    boxes: dict[int, tuple[int, int]] = {}
    for line in api_lines:
        gy = float(grid[line - 1])
        nearest = min(centers, key=lambda item: abs(item[0] - gy))
        if abs(nearest[0] - gy) <= 42:
            boxes[line] = nearest[1]
        else:
            boxes[line] = (int(gy - 32), int(gy + 32))
    return boxes


def place_line(
    words: list[dict], x0: int, x1: int, top: int, bottom: int
) -> None:
    if not words:
        return
    weights = [letter_weight(w["text"], w["end"]) for w in words]
    gap = max(2, int((x1 - x0) * 0.008))
    gaps = gap * max(0, len(words) - 1)
    avail = max(len(words), (x1 - x0) - gaps)
    total = sum(weights) or 1.0
    cursor = x1
    y = top + 2
    h = max(12, bottom - top - 4)
    for word, weight in zip(words, weights):
        width = max(8, int(avail * (weight / total)))
        cursor -= width
        left = max(0, cursor)
        word["rect"] = [left, y, width, h]
        word["parts"] = [word["rect"]]
        if word["end"]:
            word["marker"] = word["rect"]
        cursor -= gap


def build_page(page: int, payload: dict) -> tuple[dict, list[dict]]:
    path = IMG_DIR / f"page_{page:03d}.jpg"
    with Image.open(path) as image:
        im = np.asarray(image.convert("RGB"))
    height, width = im.shape[:2]
    x0, x1 = content_x(im)
    bands = text_bands(im, x0, x1)

    by_line: dict[int, list[dict]] = defaultdict(list)
    ayah_rows: list[dict] = []
    order = 0
    for verse in payload["verses"]:
        surah_s, ayah_s = verse["verse_key"].split(":")
        surah, ayah = int(surah_s), int(ayah_s)
        pieces: list[str] = []
        ids: list[str] = []
        for raw in verse["words"]:
            kind = raw.get("char_type_name") or "word"
            is_end = kind != "word"
            text = "" if is_end else word_text(raw).strip()
            if not is_end and not text:
                continue
            order += 1
            line = int(raw["line_number"])
            item = {
                "id": f"p{page:04d}-w{order:03d}",
                "text": text,
                "line": line,
                "surah": surah,
                "ayah": ayah,
                "end": is_end,
                "marker": None,
                "rect": [],
                "parts": [],
            }
            by_line[line].append(item)
            if not is_end:
                pieces.append(text)
                ids.append(item["id"])
        if pieces:
            ayah_rows.append(
                {
                    "page": page,
                    "sourceId": f"{surah}:{ayah}",
                    "surah": surah,
                    "sourceAyah": ayah,
                    "text": " ".join(pieces),
                    "wordIds": ids,
                }
            )

    api_lines = sorted(by_line)
    boxes = line_boxes(page, height, bands, api_lines)
    words: list[dict] = []
    for line in api_lines:
        top, bottom = boxes[line]
        place_line(by_line[line], x0, x1, top, bottom)
        for item in by_line[line]:
            words.append(
                {
                    "id": item["id"],
                    "text": item["text"],
                    "line": item["line"],
                    "rect": item["rect"],
                    "parts": item["parts"],
                    "surah": item["surah"],
                    "ayah": item["ayah"],
                    "marker": item["marker"],
                }
            )
    layout = {"page": page, "width": width, "height": height, "words": words}
    return layout, ayah_rows


def write_data_ts() -> None:
    lines = [
        "// Images du mushaf حفص (JPEG, pages 1–604). Require paresseux.",
        "import { FIRST_PAGE, LAST_PAGE } from './constants';",
        "",
        "type AssetModule = number;",
        "type AssetLoader = () => AssetModule;",
        "",
        "const pageImageLoaders: { [pageNumber: number]: AssetLoader } = {",
    ]
    for page in range(1, 605):
        lines.append(
            f'  {page}: () => require("@/assets/quran/page_{page:03d}.jpg"),'
        )
    lines += [
        "};",
        "",
        "export const getQuranPageSource = (pageNumber: number): AssetModule => {",
        "  const n = pageNumber < FIRST_PAGE ? FIRST_PAGE : pageNumber > LAST_PAGE ? LAST_PAGE : pageNumber;",
        "  const loader = pageImageLoaders[n] ?? pageImageLoaders[FIRST_PAGE];",
        "  return loader();",
        "};",
        "",
        "export { surahStartPages } from './surahStartPages';",
        "",
    ]
    (ROOT / "lib/quran-reader/data.ts").write_text("\n".join(lines), encoding="utf-8")


def write_word_assets() -> None:
    lines = [
        "// Positions de mots حفص — require paresseux des .json.gz",
        "type AssetModule = number;",
        "type AssetLoader = () => AssetModule;",
        "",
        "const wordLayoutGzLoaders: Record<number, AssetLoader> = {",
    ]
    for page in range(1, 605):
        lines.append(
            f'  {page}: () => require("@/assets/word_data/pages_gz/{page}.json.gz"),'
        )
    lines += [
        "};",
        "",
        "export function getWordLayoutGzModule(page: number): AssetModule | undefined {",
        "  const loader = wordLayoutGzLoaders[page];",
        "  return loader ? loader() : undefined;",
        "}",
        "",
    ]
    (ROOT / "lib/quran-reader/word-data/wordLayoutAssets.ts").write_text(
        "\n".join(lines), encoding="utf-8"
    )


def write_surah_pages(starts: dict[int, int]) -> None:
    lines = [
        "// Pages de début de sourate — mushaf حفص (1–604)",
        "export const surahStartPages: { [key: number]: number } = {",
    ]
    for surah in range(1, 115):
        lines.append(f"  {surah}: {starts[surah]},")
    lines.append("};")
    lines.append("")
    (ROOT / "lib/quran-reader/surahStartPages.ts").write_text(
        "\n".join(lines), encoding="utf-8"
    )


def patch_surahs(starts: dict[int, int], spans: dict[int, int]) -> None:
    path = ROOT / "data" / "surahs.ts"
    text = path.read_text(encoding="utf-8")

    def repl(match: re.Match[str]) -> str:
        surah = int(match.group(1))
        return (
            f"id: {surah}, {match.group(2)}startPage: {starts[surah]}, pages: {spans[surah]} }}"
        )

    pattern = re.compile(
        r"id: (\d+), (name_ar: \".*?\", name_en: \"(?:\\.|[^\"])*\", )startPage: \d+, pages: \d+ \}"
    )
    updated, count = pattern.subn(repl, text)
    if count != 114:
        raise RuntimeError(f"surahs.ts: {count} remplacements, 114 attendus")
    path.write_text(updated, encoding="utf-8")


def patch_catalog(starts: dict[int, int]) -> None:
    path = ROOT / "data" / "catalog.ts"
    text = path.read_text(encoding="utf-8")
    text = text.replace(
        "/** Compteurs de versets selon le mushaf قالون (Warsh), pas حفص. */",
        "/** Compteurs de versets du mushaf حفص عن عاصم (604 pages). */",
    )
    text = text.replace("surahStartPages[s.id] ?? 2", "surahStartPages[s.id] ?? 1")
    text = text.replace("{ number: 1, startPage: 2 }", "{ number: 1, startPage: 1 }")

    def repl(match: re.Match[str]) -> str:
        surah = int(match.group(1))
        return f"id: {surah}{match.group(2)}ayahCount: {HAFS_AYAHS[surah]}"

    pattern = re.compile(r"id: (\d+)(.*?)ayahCount: \d+", re.S)
    updated, count = pattern.subn(repl, text, count=114)
    if count != 114:
        raise RuntimeError(f"catalog.ts: {count} ayahCount, 114 attendus")
    # Le motif non-gourmand s'arrête au premier ayahCount de chaque objet.
    missing = [i for i in range(1, 115) if f"id: {i}," in updated and f"ayahCount: {HAFS_AYAHS[i]}" not in updated]
    if missing:
        raise RuntimeError(f"catalog ayah manquants: {missing[:8]}")
    if starts[1] != 1:
        raise RuntimeError(f"الفاتحة devrait commencer page 1, pas {starts[1]}")
    path.write_text(updated, encoding="utf-8")


def main() -> None:
    print("téléchargement des 604 pages…")
    payloads: dict[int, dict] = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(fetch_page, page): page for page in range(1, 605)}
        done = 0
        for future in as_completed(futures):
            page = futures[future]
            payloads[page] = future.result()
            done += 1
            if done % 100 == 0:
                print(f"  {done}/604")

    GZ_DIR.mkdir(parents=True, exist_ok=True)
    SEARCH_PATH.parent.mkdir(parents=True, exist_ok=True)

    surah_pages: dict[int, set[int]] = defaultdict(set)
    ayah_max: dict[int, int] = defaultdict(int)
    search_by_id: dict[str, dict] = {}
    snap_far = 0

    for page in range(1, 605):
        layout, rows = build_page(page, payloads[page])
        raw = json.dumps(layout, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        (GZ_DIR / f"{page}.json.gz").write_bytes(gzip.compress(raw, compresslevel=9))
        for word in layout["words"]:
            if word["surah"] and word["ayah"] and word["text"]:
                surah_pages[word["surah"]].add(page)
                ayah_max[word["surah"]] = max(ayah_max[word["surah"]], word["ayah"])
        for row in rows:
            key = row["sourceId"]
            current = search_by_id.get(key)
            if current is None:
                search_by_id[key] = {
                    "page": row["page"],
                    "sourceId": key,
                    "surah": row["surah"],
                    "sourceAyah": row["sourceAyah"],
                    "searchText": row["text"],
                    "text": row["text"],
                    "wordIds": row["wordIds"],
                }
            else:
                current["searchText"] = f"{current['searchText']} {row['text']}"
                current["text"] = current["searchText"]
                current["wordIds"].extend(row["wordIds"])
        if page % 100 == 0:
            print(f"  images {page}/604")

    mismatches = [
        (surah, ayah_max[surah], HAFS_AYAHS[surah])
        for surah in range(1, 115)
        if ayah_max[surah] != HAFS_AYAHS[surah]
    ]
    if mismatches:
        raise RuntimeError(f"compteurs de versets inattendus: {mismatches}")

    starts = {surah: min(surah_pages[surah]) for surah in range(1, 115)}
    spans = {
        surah: max(surah_pages[surah]) - starts[surah] + 1 for surah in range(1, 115)
    }
    write_surah_pages(starts)
    patch_surahs(starts, spans)
    patch_catalog(starts)
    write_data_ts()
    write_word_assets()

    ordered = [search_by_id[f"{s}:{a}"] for s in range(1, 115) for a in range(1, HAFS_AYAHS[s] + 1)]
    if len(ordered) != 6236:
        raise RuntimeError(f"index de recherche: {len(ordered)} versets, 6236 attendus")
    SEARCH_PATH.write_text(
        json.dumps(ordered, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"ok — fatiha p{starts[1]}, baqara p{starts[2]} ({spans[2]} p.), "
        f"a'la p{starts[87]}, nas p{starts[114]}, search {len(ordered)}"
    )
    print("snap_far", snap_far)


if __name__ == "__main__":
    main()
