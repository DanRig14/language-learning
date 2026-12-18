/** Pure helper for extracting clean Japanese text for audio/speech synthesis (never ASCII romaji). */

export const JAPANESE_CHAR_RE = /[\u3040-\u30FF\u4E00-\u9FFF]/;

export function extractSpokenJapanese(text: string, reading?: string): string {
  const cleanReading = reading?.trim() ?? "";
  if (cleanReading && JAPANESE_CHAR_RE.test(cleanReading)) {
    return cleanReading;
  }
  const cleanText = text.trim();
  const stripped = cleanText
    .replace(/\s*[（(][A-Za-z0-9\s\-_/'.,!?]+[)）]/g, "")
    .trim();
  if (stripped && JAPANESE_CHAR_RE.test(stripped)) {
    return stripped;
  }
  return cleanText;
}
