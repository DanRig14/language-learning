import { API_BASE } from "./base";

async function intelFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("learning_app_token");
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    let message = "Request failed";
    try {
      const data = (await res.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export interface KanaMatrixCell {
  concept_id: string;
  char: string;
  romaji: string;
  state: string;
  confidence_score: number;
  attempts: number;
}

export interface KnowledgeProfileResponse {
  indicators: {
    curriculum_completion: { completed: number; total: number; pct: number };
    concept_mastery: {
      mastered: number;
      provisional: number;
      needing_reinforcement: number;
      total: number;
      pct: number;
    };
    retention: {
      retention_7d_pct: number | null;
      retention_all_pct: number | null;
      reviews_logged: number;
    };
    review_workload: {
      due_now: number;
      overdue: number;
      forgotten: number;
      needing_reinforcement: number;
    };
    reading_development: {
      passages_completed: number;
      passages_total: number;
      avg_comprehension_pct: number | null;
    };
  };
  state_counts: Record<string, number>;
  domains: {
    hiragana_basic_46: { mastered: number; total: number; matrix: KanaMatrixCell[] };
    katakana_basic_46: { mastered: number; total: number; matrix: KanaMatrixCell[] };
    extended_kana: {
      mastered: number;
      total: number;
      hiragana_dakuten: KanaMatrixCell[];
      hiragana_handakuten: KanaMatrixCell[];
      hiragana_combos: KanaMatrixCell[];
      katakana_dakuten: KanaMatrixCell[];
      katakana_handakuten: KanaMatrixCell[];
      katakana_combos: KanaMatrixCell[];
      rules: Array<{ concept_id: string; name: string; japanese: string; state: string }>;
    };
    vocabulary: {
      introduced: number;
      recognized: number;
      recalled: number;
      mastered: number;
      needing_reinforcement: number;
    };
    kanji: { introduced: number; recognized: number; mastered: number; due_for_review: number };
    grammar: { introduced: number; practiced: number; mastered: number; due_for_review: number };
    listening: { attempts: number; avg_accuracy_pct: number | null };
  };
  trend_history: Array<{
    world_number: number;
    readiness_state: string;
    mastery_coverage_pct: number;
    completion_pct: number;
    retention_pct: number | null;
    weak_concept_count: number;
    recorded_at: string;
  }>;
  next_actions: Array<{ title: string; reason: string; route: string; cta: string }>;
  adaptive_summary: {
    weak_count: number;
    isolated_error_count: number;
    confusion_pairs_unlocked: number;
    recommendations: string[];
  };
}

export interface RemediationOverviewResponse {
  weak_concepts: Array<{
    concept_id: string;
    name: string;
    category: string;
    japanese: string;
    reading: string;
    state: string;
    confidence_score: number;
    attempts: number;
    reason: string;
    recommended_route: string;
  }>;
  isolated_errors: Array<{
    concept_id: string;
    name: string;
    category: string;
    reason: string;
  }>;
  mistake_type_breakdown: Record<string, number>;
  confusion_pairs: Array<{
    pair_id: string;
    label: string;
    category: string;
    char_a: string;
    romaji_a: string;
    char_b: string;
    romaji_b: string;
    key_difference: string;
    mnemonic_tip: string;
    confusion_hits: number;
    recommended: boolean;
  }>;
  recommendations: string[];
}

export interface RemediationStep {
  step_index: number;
  stage: string;
  title: string;
  body?: string;
  mnemonic?: string;
  examples_a?: string[];
  examples_b?: string[];
  prompt?: string;
  hint?: string;
  options?: string[];
  correct_answer?: string;
  concept_id: string;
  confused_with_concept_id?: string;
  question_type?: string;
  used_hint_default?: boolean;
}

export interface RemediationSessionResponse {
  session_type: string;
  title: string;
  target_concepts: string[];
  steps: RemediationStep[];
}

export interface WorldPreparationResponse {
  world_number: number;
  world_title: string;
  readiness_state: "not_ready" | "needs_review" | "almost_ready" | "ready";
  readiness_reasons: string[];
  islands_completed: number;
  islands_total: number;
  lessons_completed: number;
  lessons_total: number;
  completion_pct: number;
  concepts_total: number;
  concepts_introduced: number;
  concepts_mastered: number;
  concepts_provisional: number;
  concepts_needing_reinforcement: number;
  mastery_coverage_pct: number;
  due_reviews: number;
  retention_pct: number | null;
  weak_breakdown: { vocabulary: number; grammar: number; kana_and_kanji: number };
  weak_concepts: Array<{
    concept_id: string;
    name: string;
    category: string;
    confidence_score: number;
    reason: string;
  }>;
  reading_passages_completed: number;
  listening_accuracy_pct: number | null;
  exam_question_count: number;
}

export interface WorldReviewSessionResponse {
  world_number: number;
  world_title: string;
  total_items: number;
  disjoint_from_exam: boolean;
  weak_items_included: number;
  cumulative_items_included: number;
  questions: Array<{
    id: string;
    concept_id: string;
    chapter_number: number;
    lesson_slug: string;
    lesson_title: string;
    question_type: string;
    prompt: string;
    options: string[];
    correct_answer: string;
    explanation: string;
    reason: string;
  }>;
}

export interface CurriculumAuditResponse {
  curriculum_graph: {
    valid: boolean;
    total_concepts: number;
    basic_hiragana_count: number;
    basic_katakana_count: number;
    extended_kana_count: number;
    lesson_concepts_count: number;
    confusion_pairs_count: number;
    issues_count: number;
  };
  reading_library: {
    total_entries: number;
    internal_passages: number;
    external_references: number;
    internal_with_quiz: number;
    internal_missing_quiz: string[];
    with_translation: number;
    with_furigana: number;
  };
}

export function fetchKnowledgeProfile() {
  return intelFetch<KnowledgeProfileResponse>("/intelligence/profile");
}

export function fetchRemediationOverview() {
  return intelFetch<RemediationOverviewResponse>("/intelligence/remediation");
}

export function createRemediationSession(payload: { pair_id?: string; concept_id?: string }) {
  return intelFetch<RemediationSessionResponse>("/intelligence/remediation/session", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitRemediationAnswer(payload: {
  concept_id: string;
  question_type: string;
  selected_answer: string;
  expected_answer: string;
  used_hint: boolean;
  prompt?: string;
  confused_with_concept_id?: string;
}) {
  return intelFetch<{
    is_correct: boolean;
    expected_answer: string;
    updated_state: string;
    confidence_score: number;
    used_hint: boolean;
  }>("/intelligence/remediation/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchWorldPreparation(worldNumber: number) {
  return intelFetch<WorldPreparationResponse>(
    `/intelligence/worlds/${worldNumber}/preparation`
  );
}

export function fetchWorldReviewSession(worldNumber: number, limit = 16) {
  return intelFetch<WorldReviewSessionResponse>(
    `/intelligence/worlds/${worldNumber}/review-session?limit=${limit}`
  );
}

export function fetchCurriculumAudit() {
  return intelFetch<CurriculumAuditResponse>("/intelligence/audit");
}

export function fetchReadingIntelligence() {
  return intelFetch<{
    levels: Array<{
      level: number;
      label: string;
      difficulty: string;
      description: string;
      passages_total: number;
      passages_completed: number;
    }>;
    total_passages: number;
    completed_passages: number;
    quiz_attempts_count: number;
    avg_comprehension_pct: number | null;
    saved_words_count: number;
    recommended_passage: {
      slug: string;
      title: string;
      english_title: string;
      difficulty: string;
      estimated_minutes: number;
    } | null;
  }>("/reading/intelligence");
}
