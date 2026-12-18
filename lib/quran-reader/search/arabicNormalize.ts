/** Normalisation pour la recherche (alignée sur `searchText` des données Dhibi / quran_app). */
export function normalizeArabicForSearch(input: string): string {
  let out = '';
  for (const ch of input) {
    const rune = ch.codePointAt(0)!;
    if (isIgnorable(rune)) continue;
    out += String.fromCodePoint(canonicalLetter(rune));
  }
  return out;
}

function isIgnorable(rune: number): boolean {
  if (rune === 0x0640) return true;
  if (rune >= 0x064b && rune <= 0x065f) return true;
  // Supprimer l'alif suscrit, mais garder ٱ pour le normaliser en ا.
  if (rune === 0x0670) return true;
  if (rune === 0x0657 || rune === 0x0658) return true;
  if (rune === 0x06d6 || rune === 0x06d7) return true;
  if (rune >= 0x06d9 && rune <= 0x06ed) return true;
  if (rune === 0x08f0 || rune === 0x08f1 || rune === 0x08f2) return true;
  if (rune === 0x08f3 || rune === 0x08f4) return true;
  if (rune >= 0x0610 && rune <= 0x0615) return true;
  if (rune === 0x0656) return true;
  if (rune === 0x06e5 || rune === 0x06e6) return true;
  if (rune === 0x06df || rune === 0x06e0 || rune === 0x06e2) return true;
  if (rune === 0x06e3 || rune === 0x06e4) return true;
  if (rune === 0x06e7 || rune === 0x06e8) return true;
  if (rune === 0x06ea || rune === 0x06eb || rune === 0x06ec) return true;
  if (rune === 0x06d8 || rune === 0xfdef) return true;
  if (rune >= 0x08d4 && rune <= 0x08e1) return true;
  if (rune >= 0x08e3 && rune <= 0x08ef) return true;
  if (rune >= 0x08f8 && rune <= 0x08fe) return true;
  if (rune === 0x06dd || rune === 0x06de || rune === 0x06dc || rune === 0x06d6) return true;
  if (rune === 0x20 || rune === 0xa0) return true;
  if (rune === 0x060c || rune === 0x061b || rune === 0x061f || rune === 0x06d4) return true;
  return false;
}

function canonicalLetter(rune: number): number {
  switch (rune) {
    case 0x0622:
    case 0x0623:
    case 0x0625:
    case 0x0671:
      return 0x0627;
    case 0x0629:
      return 0x0647;
    case 0x0649:
    case 0x06cc:
      return 0x064a;
    case 0xfb50:
    case 0xfb51:
      return 0x0627;
    default:
      return rune;
  }
}

export function collapseSearchSpaces(s: string): string {
  return s
    .split(/\s+/)
    .filter((p) => p.length > 0)
    .join(' ');
}
