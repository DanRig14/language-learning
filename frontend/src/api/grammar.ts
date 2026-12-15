const API_BASE =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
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

export interface GrammarSourceOut {
  slug: string;
  name: string;
  author_or_org: string;
  source_type: string;
  url_or_doc: string;
  description: string;
}

export interface GrammarExampleOut {
  id: number;
  japanese: string;
  reading: string;
  english: string;
  breakdown: Array<{ token?: string; reading?: string; role?: string }>;
  speech_register: string;
  explanation: string;
}

export interface GrammarQuestionOut {
  id: number;
  question_type: string;
  prompt: string;
  reading_hint?: string | null;
  choices: string[];
  correct_answer: string;
  explanation: string;
  jlpt_level: number;
}

export interface GrammarComparisonOut {
  slug: string;
  title: string;
  primary_slug: string;
  primary_pattern: string;
  compared_slug: string;
  compared_pattern: string;
  difference_summary: string;
  usage_contrast: Array<{
    situation?: string;
    pattern_a?: string;
    pattern_b?: string;
  }>;
}

export interface GrammarPointSummary {
  slug: string;
  pattern: string;
  meaning: string;
  jlpt_level: number;
  is_jlpt_estimated: boolean;
  category: string;
  difficulty: number;
  example_count: number;
  mastery_level: number;
  times_studied: number;
  verification_status: string;
}

export interface GrammarPointDetail {
  slug: string;
  pattern: string;
  meaning: string;
  jlpt_level: number;
  is_jlpt_estimated: boolean;
  category: string;
  difficulty: number;
  formation_rules: string[];
  explanation: string;
  when_to_use: string;
  when_not_to_use: string;
  nuances_and_exceptions: string;
  common_mistakes: Array<{ wrong?: string; right?: string; why?: string }>;
  related_slugs: string[];
  examples: GrammarExampleOut[];
  questions: GrammarQuestionOut[];
  comparisons: GrammarComparisonOut[];
  mastery_level: number;
  times_studied: number;
  verification_status: string;
}

export function fetchGrammarSources(): Promise<GrammarSourceOut[]> {
  return apiRequest<GrammarSourceOut[]>("/grammar/sources");
}

export function fetchGrammarCategories(): Promise<{
  categories: Array<{ category: string; count: number }>;
  jlpt_levels: Array<{ jlpt_level: number; count: number }>;
}> {
  return apiRequest("/grammar/categories");
}

export function fetchGrammarComparisons(): Promise<GrammarComparisonOut[]> {
  return apiRequest<GrammarComparisonOut[]>("/grammar/comparisons");
}

export function fetchGrammarPoints(params?: {
  jlpt_level?: number;
  category?: string;
  search?: string;
}): Promise<GrammarPointSummary[]> {
  const qs = new URLSearchParams();
  if (params?.jlpt_level) qs.set("jlpt_level", String(params.jlpt_level));
  if (params?.category) qs.set("category", params.category);
  if (params?.search) qs.set("search", params.search);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiRequest<GrammarPointSummary[]>(`/grammar${suffix}`);
}

export function fetchGrammarPointDetail(slug: string): Promise<GrammarPointDetail> {
  return apiRequest<GrammarPointDetail>(`/grammar/${slug}`);
}

export function markGrammarStudied(slug: string): Promise<{
  slug: string;
  mastery_level: number;
  times_studied: number;
  xp_gained: number;
  total_xp: number;
  level: number;
}> {
  return apiRequest(`/grammar/${slug}/study`, { method: "POST" });
}
