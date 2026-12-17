/** API client for Tulumi's Unified Integrated Japanese Dictionary. */

import { API_BASE } from "./base";

async function dictRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("learning_app_token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    let message = "Dictionary request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export interface DictionaryExample {
  japanese: string;
  reading: string;
  english: string;
}

export interface DictionaryVocab {
  id: number;
  word: string;
  reading: string;
  meaning: string;
  part_of_speech: string;
  category: string;
  jlpt_level: number;
  in_srs: boolean;
  examples: DictionaryExample[];
}

export interface DictionaryKanji {
  id: number;
  character: string;
  meaning: string;
  on_readings: string;
  kun_readings: string;
  stroke_count: number;
  jlpt_level: number;
  mnemonic: string | null;
}

export interface DictionaryGrammar {
  slug: string;
  pattern: string;
  meaning: string;
  category: string;
  jlpt_level: number;
  explanation: string;
}

export interface DictionarySearchResponse {
  query: string;
  hiragana_query: string | null;
  vocab: DictionaryVocab[];
  kanji: DictionaryKanji[];
  grammar: DictionaryGrammar[];
}

export interface DictionarySaveVocabResponse {
  vocab_id: number;
  word: string;
  reading: string;
  meaning: string;
  saved_to_srs: boolean;
  already_existed: boolean;
}

export function searchDictionary(
  query: string,
  jlptLevel?: number
): Promise<DictionarySearchResponse> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (jlptLevel) params.set("jlpt_level", String(jlptLevel));
  return dictRequest<DictionarySearchResponse>(`/dictionary/search?${params}`);
}

export function saveDictionaryVocabToSrs(
  vocabId: number
): Promise<DictionarySaveVocabResponse> {
  return dictRequest<DictionarySaveVocabResponse>("/dictionary/save-vocab", {
    method: "POST",
    body: JSON.stringify({ vocab_id: vocabId }),
  });
}
