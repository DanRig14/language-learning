const API_BASE =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

async function readingApiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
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
    let message = "Request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // Ignore parse failure
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export interface RubySegment {
  surface: string;
  reading: string | null;
}

export interface ClickableToken {
  surface: string;
  reading: string | null;
  dictionary_form: string | null;
  vocab_id: number | null;
  is_word: boolean;
  is_saved: boolean;
}

export interface ReaderSentence {
  japanese: string;
  audio_url: string | null;
}

export interface ReaderParagraph {
  japanese: string;
  reading_segments: RubySegment[];
  tokens: ClickableToken[];
  english: string | null;
  romanization: string | null;
  audio_url: string | null;
  sentences: ReaderSentence[];
}

export interface ReaderPage {
  page_index: number;
  paragraphs: ReaderParagraph[];
}

export interface ReaderChapter {
  chapter_index: number;
  title: string;
  vocab_notes: string[];
  grammar_notes: string[];
  pages: ReaderPage[];
}

export interface ReadingQuizQuestion {
  question_type: string;
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
}

export interface ReadingProgress {
  current_chapter: number;
  current_page: number;
  pages_completed: number;
  total_pages: number;
  percent_completed: number;
  total_reading_seconds: number;
  completed: boolean;
  completed_at: string | null;
  last_read_at: string | null;
}

export interface ReadingBookmark {
  id: string;
  chapter_index: number;
  page_index: number;
  paragraph_index: number | null;
  note: string;
  excerpt: string;
  created_at: string;
}

export type TranslationMode = "below" | "side_by_side" | "jp_only";
export type ReaderMode = "paginated" | "scroll";
export type ReaderFontSize = "sm" | "md" | "lg" | "xl";

export interface ReadingPreferences {
  furigana_enabled: boolean;
  translation_mode: TranslationMode;
  reader_mode: ReaderMode;
  font_size: ReaderFontSize;
  show_romaji_in_lookup: boolean;
}

export interface ReadingBookSummary {
  id: number;
  slug: string;
  title: string;
  english_title: string;
  romaji_title: string;
  author: string;
  difficulty: string;
  jlpt_level: number | null;
  genre: string;
  genres: string[];
  description: string;
  estimated_minutes: number;
  word_count: number;
  cover_theme: string;
  cover_image_url: string | null;
  source_name: string;
  source_url: string;
  license: string;
  copyright_notice: string;
  is_featured: boolean;
  is_external_only: boolean;
  external_url: string | null;
  has_audio: boolean;
  has_furigana: boolean;
  has_translation: boolean;
  quiz_count: number;
  total_pages: number;
  progress: ReadingProgress | null;
  recommendation_reason: string | null;
}

export interface ReadingLibraryResponse {
  featured: ReadingBookSummary[];
  continue_reading: ReadingBookSummary[];
  recently_added: ReadingBookSummary[];
  recommended: ReadingBookSummary[];
  completed: ReadingBookSummary[];
  all_books: ReadingBookSummary[];
  user_target_jlpt: number;
}

export interface ReadingQuizAttempt {
  id: string;
  score: number;
  passed: boolean;
  attempted_at: string;
}

export interface ReadingBookDetail {
  book: ReadingBookSummary;
  audio_url: string | null;
  chapters: ReaderChapter[];
  quiz: ReadingQuizQuestion[];
  bookmarks: ReadingBookmark[];
  quiz_attempts: ReadingQuizAttempt[];
  preferences: ReadingPreferences;
}

export interface KanjiBreakdownItem {
  character: string;
  meaning: string;
  onyomi: string;
  kunyomi: string;
  stroke_count: number;
  jlpt_level: number | null;
}

export interface LookupMatchItem {
  vocab_id: number | null;
  word: string;
  reading: string;
  romaji: string;
  meaning: string;
  part_of_speech: string;
  jlpt_level: number | null;
  source_name: string;
  example_sentence: string | null;
  already_saved: boolean;
}

export interface WordLookupResponse {
  query: string;
  dictionary_form: string | null;
  romaji: string;
  matches: LookupMatchItem[];
  kanji_breakdown: KanjiBreakdownItem[];
  context_sentence: string;
  show_romaji: boolean;
}

export interface SaveReadingVocabPayload {
  book_id: number;
  vocab_id?: number | null;
  word: string;
  reading?: string;
  meaning?: string;
  part_of_speech?: string;
  context_sentence?: string;
}

export interface SaveReadingVocabResponse {
  vocab_id: number;
  word: string;
  already_saved: boolean;
  message: string;
}

export interface QuizQuestionResult {
  index: number;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
}

export interface SubmitReadingQuizResponse {
  score: number;
  passed: boolean;
  passing_score: number;
  correct_count: number;
  total_questions: number;
  xp_gained: number;
  results: QuizQuestionResult[];
}

export interface ReadingStatsResponse {
  books_started: number;
  books_completed: number;
  total_pages_read: number;
  total_reading_seconds: number;
  current_reading_streak: number;
  vocab_saved_count: number;
  quiz_attempts_count: number;
  average_quiz_score: number | null;
  best_quiz_score: number | null;
  recent_saved_vocab: Array<{
    vocab_id: number;
    word: string;
    reading: string;
    meaning: string;
    context_sentence: string;
    saved_at: string;
  }>;
  timeline: Array<{
    date: string;
    pages_or_events: number;
    xp_earned: number;
  }>;
}

export interface ImportBookPayload {
  title: string;
  english_title?: string;
  author?: string;
  difficulty?: string;
  genre?: string;
  format: "plain_text" | "html";
  content: string;
  source_name?: string;
  source_url?: string;
  license?: string;
}

export function fetchReadingBooks(params?: {
  difficulties?: string[];
  genres?: string[];
  q?: string;
}): Promise<ReadingLibraryResponse> {
  const qs = new URLSearchParams();
  if (params?.difficulties && params.difficulties.length > 0) {
    qs.set("difficulties", params.difficulties.join(","));
  }
  if (params?.genres && params.genres.length > 0) {
    qs.set("genres", params.genres.join(","));
  }
  if (params?.q && params.q.trim()) {
    qs.set("q", params.q.trim());
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return readingApiRequest<ReadingLibraryResponse>(`/reading/books${suffix}`);
}

export function fetchReadingBook(slug: string): Promise<ReadingBookDetail> {
  return readingApiRequest<ReadingBookDetail>(`/reading/books/${encodeURIComponent(slug)}`);
}

export function lookupReadingWord(params: {
  word: string;
  dictionary_form?: string | null;
  sentence?: string;
}): Promise<WordLookupResponse> {
  const qs = new URLSearchParams({ word: params.word });
  if (params.dictionary_form) qs.set("dictionary_form", params.dictionary_form);
  if (params.sentence) qs.set("sentence", params.sentence);
  return readingApiRequest<WordLookupResponse>(`/reading/lookup?${qs.toString()}`);
}

export function saveReadingVocab(
  payload: SaveReadingVocabPayload
): Promise<SaveReadingVocabResponse> {
  return readingApiRequest<SaveReadingVocabResponse>("/reading/vocab/save", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateReadingPreferences(
  payload: Partial<ReadingPreferences>
): Promise<ReadingPreferences> {
  return readingApiRequest<ReadingPreferences>("/reading/preferences", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updateBookProgress(
  slug: string,
  payload: {
    current_chapter: number;
    current_page: number;
    pages_completed?: number;
    elapsed_seconds?: number;
    mark_completed?: boolean;
  }
): Promise<ReadingProgress> {
  return readingApiRequest<ReadingProgress>(
    `/reading/books/${encodeURIComponent(slug)}/progress`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function createReadingBookmark(
  slug: string,
  payload: {
    chapter_index: number;
    page_index: number;
    paragraph_index?: number | null;
    note?: string;
    excerpt?: string;
  }
): Promise<ReadingBookmark> {
  return readingApiRequest<ReadingBookmark>(
    `/reading/books/${encodeURIComponent(slug)}/bookmarks`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function deleteReadingBookmark(
  slug: string,
  bookmarkId: string
): Promise<{ status: string }> {
  return readingApiRequest<{ status: string }>(
    `/reading/books/${encodeURIComponent(slug)}/bookmarks/${encodeURIComponent(bookmarkId)}`,
    { method: "DELETE" }
  );
}

export function submitReadingQuiz(
  slug: string,
  answers: Record<number, string>
): Promise<SubmitReadingQuizResponse> {
  return readingApiRequest<SubmitReadingQuizResponse>(
    `/reading/books/${encodeURIComponent(slug)}/quiz`,
    {
      method: "POST",
      body: JSON.stringify({ answers }),
    }
  );
}

export function fetchReadingStats(): Promise<ReadingStatsResponse> {
  return readingApiRequest<ReadingStatsResponse>("/reading/stats");
}

export function importReadingBook(
  payload: ImportBookPayload
): Promise<ReadingBookSummary> {
  return readingApiRequest<ReadingBookSummary>("/reading/import", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
