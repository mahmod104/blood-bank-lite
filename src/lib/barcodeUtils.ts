/**
 * Code 128 (Subset B) Vector SVG Barcode Generator
 * Generates mathematically exact, standard ISO/IEC 15417 barcodes
 * perfectly readable by any 1D/2D laser or optical barcode scanner.
 */

const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112"
];

export interface BarcodeBar {
  x: number;
  w: number;
}

export function encodeCode128B(text: string): { bars: BarcodeBar[]; totalWidth: number } {
  const clean = text.trim() || "000000";
  const START_B = 104;
  const STOP = 106;
  const indices: number[] = [START_B];
  let checkSum = START_B;

  for (let i = 0; i < clean.length; i++) {
    const code = clean.charCodeAt(i) - 32;
    const val = (code >= 0 && code <= 95) ? code : 0;
    indices.push(val);
    checkSum += val * (i + 1);
  }

  const checkIndex = checkSum % 103;
  indices.push(checkIndex);
  indices.push(STOP);

  let patternStr = "";
  for (const idx of indices) {
    patternStr += CODE128_PATTERNS[idx] || CODE128_PATTERNS[0];
  }

  // Margin (quiet zone)
  const quietZone = 10;
  let currentX = quietZone;
  const bars: BarcodeBar[] = [];

  for (let i = 0; i < patternStr.length; i++) {
    const w = parseInt(patternStr[i], 10) || 1;
    const isBar = (i % 2 === 0);
    if (isBar) {
      bars.push({ x: currentX, w });
    }
    currentX += w;
  }

  currentX += quietZone;
  return { bars, totalWidth: currentX };
}

export function formatBloodGroupParts(bg: string): { letter: string; sign: string; formatted: string } {
  if (!bg) return { letter: "O", sign: "+", formatted: "(O)\u00A0+" };
  const clean = bg.trim().toUpperCase();
  const sign = clean.includes("-") ? "-" : "+";
  const letter = clean.replace(/[-+]/g, "").trim() || "O";
  return {
    letter,
    sign,
    formatted: `(${letter})\u00A0${sign}`,
  };
}

/**
 * Format Blood Group into the exact standard medical format as shown on physical stickers:
 * e.g. "O+" -> "(O) +", "B+" -> "(B) +", "A-" -> "(A) -"
 * Uses non-breaking space to guarantee letter and symbol stay tightly together in print and RTL.
 */
export function formatBloodGroupArabic(bg: string): string {
  const parts = formatBloodGroupParts(bg);
  return parts.formatted;
}

