#!/usr/bin/env python3
"""Importe les minutages CC BY 4.0 alignés sur les MP3 Mujawwad (voltarostudio)."""

import csv
import io
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (
    "https://huggingface.co/datasets/voltarostudio/quran-word-timings-mp3quran/"
    "resolve/42b486914413cddeb157b71ef60839d4aa2d4551/"
)
AUDIO_DIR = ROOT / "lib/quran-reader/audio"

# slug dataset → (fichier JSON, read_id, dossier audio attendu)
EDITIONS = {
    "abdulbasit": (
        "abdulbasit-abdulsamad-mujawwad",
        "abdulbasit-mujawwad-timings.json",
        "51",
        "https://cdn.mp3quran.net/audio/abdulbasit-abdulsamad/r1/",
    ),
    "husary": (
        "mahmoud-husary-mujawwad",
        "husary-mujawwad-timings.json",
        "119",
        "https://cdn.mp3quran.net/audio/mahmoud-husary/r2/",
    ),
}


def rows(filename):
    with urllib.request.urlopen(SOURCE + filename, timeout=30) as response:
        yield from csv.DictReader(io.TextIOWrapper(response, encoding="utf-8"))


def catalog_counts():
    counts = dict(
        (int(surah), int(count))
        for surah, count in re.findall(
            r"id: (\d+), [^\n]*ayahCount: (\d+)",
            (ROOT / "data/catalog.ts").read_text(),
        )
    )
    if len(counts) != 114 or sum(counts.values()) != 6236:
        raise ValueError("Le catalogue ne contient pas les 6 236 versets Hafs")
    return counts


def import_edition(slug, dataset_slug, dest_name, read_id, server):
    reciter = next(r for r in rows("reciters.csv") if r["reciter"] == dataset_slug)
    if (
        reciter["read_id"],
        reciter["riwayah"],
        reciter["audio_folder"],
    ) != (read_id, "hafs", server):
        raise ValueError(f"Enregistrement imprévu pour {slug} : {reciter}")

    counts = catalog_counts()
    timings = [[] for _ in range(114)]
    for row in rows("ayah-timings.csv"):
        if row["reciter"] != dataset_slug:
            continue
        surah, ayah, start, end = (
            int(row[key]) for key in ("surah", "ayah", "start_ms", "end_ms")
        )
        verses = timings[surah - 1]
        if ayah != len(verses) + 1 or not 0 <= start < end or (
            verses and start <= verses[-1][0]
        ):
            raise ValueError(f"Minutage invalide : {row}")
        verses.append([start, end])
    if any(len(verses) != counts[surah] for surah, verses in enumerate(timings, start=1)):
        raise ValueError(f"Minutages incomplets pour {slug}")

    dest = AUDIO_DIR / dest_name
    dest.write_text(
        "[\n" + ",\n".join(json.dumps(s, separators=(",", ":")) for s in timings) + "\n]\n"
    )
    print(f"{slug}: 6 236 versets → {dest.name}")


def main():
    targets = sys.argv[1:] or list(EDITIONS)
    for key in targets:
        if key not in EDITIONS:
            raise SystemExit(f"Édition inconnue {key!r} (choix : {', '.join(EDITIONS)})")
        import_edition(key, *EDITIONS[key])


if __name__ == "__main__":
    main()