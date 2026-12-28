/** API client for Tulumi Japanese Immersion World. */

import { API_BASE } from "./base";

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
    let message = "Immersion request failed";
    try {
      const data = (await response.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export type ImmersionMode = "guided" | "immersion" | "challenge";
export type InputMethod = "choice" | "text" | "speech";

export interface ImmersionCategory {
  key: string;
  title: string;
  jp_title: string;
  description: string;
  scenario_count: number;
  completed_count: number;
}

export interface ImmersionObjective {
  id: string;
  title: string;
  description: string;
  completed: boolean;
}

export interface ImmersionVocabItem {
  word: string;
  reading: string;
  meaning: string;
  example_sentence?: string | null;
  saved_to_srs: boolean;
}

export interface ImmersionScenarioCard {
  id: string;
  slug: string;
  title: string;
  jp_title: string;
  category: string;
  location_tag: string;
  setting_description: string;
  jlpt_level: number;
  jlpt_code: string;
  difficulty_label: string;
  estimated_minutes: number;
  politeness_register: string;
  character_name: string;
  character_jp_name: string;
  character_role: string;
  required_vocab: string[];
  grammar_targets: string[];
  objectives_count: number;
  stages_count: number;
  attempts_count: number;
  best_score: number;
  is_completed: boolean;
  is_mastered: boolean;
}

export interface ImmersionOverviewStats {
  total_scenarios: number;
  scenarios_completed: number;
  scenarios_mastered: number;
  total_objectives_completed: number;
  vocab_encountered_count: number;
  vocab_saved_to_srs_count: number;
  average_accuracy_pct: number;
  total_attempts: number;
}

export interface ImmersionOverviewResponse {
  stats: ImmersionOverviewStats;
  categories: ImmersionCategory[];
  scenarios: ImmersionScenarioCard[];
}

export interface ImmersionStageOption {
  jp: string;
  reading: string;
  en: string;
}

export interface ImmersionStage {
  index: number;
  key: string;
  objective_id: string;
  title: string;
  npc_jp: string;
  npc_reading: string;
  npc_romaji: string;
  npc_en: string;
  hint: string;
  grammar_tip: string;
  options: ImmersionStageOption[];
  vocab: ImmersionVocabItem[];
}

export interface ImmersionTurnLog {
  id: string;
  stage_index: number;
  stage_key: string;
  npc_japanese: string;
  learner_response: string;
  input_method: string;
  evaluation_verdict: string;
  score: number;
  passed_stage: boolean;
  corrected_japanese: string | null;
  more_natural_alternative: string | null;
  feedback: string;
  grammar_note: string | null;
  politeness_note: string | null;
  npc_reaction_japanese: string;
  npc_reaction_english: string;
  created_at: string;
}

export interface ImmersionSummaryReport {
  objectives_completed: number;
  objectives_total: number;
  accuracy_pct: number;
  naturalness_score: number;
  politeness_score: number;
  listening_replays: number;
  xp_awarded: number;
  vocab_encountered: string[];
  grammar_practiced: string[];
  example_corrections: Array<{
    stage: string;
    your_response: string;
    better_alternative: string | null;
    note: string;
  }>;
  recommendations: string[];
  previous_best_score: number | null;
  improved_over_previous: boolean;
}

export interface ImmersionAttemptDetail {
  id: string;
  scenario_slug: string;
  scenario_title: string;
  scenario_jp_title: string;
  category: string;
  location_tag: string;
  setting_description: string;
  background_context: string;
  jlpt_level: number;
  jlpt_code: string;
  politeness_register: string;
  character_name: string;
  character_jp_name: string;
  character_role: string;
  character_personality: string;
  character_gender: string;
  mode: ImmersionMode;
  status: string;
  current_stage_index: number;
  total_stages: number;
  objectives: ImmersionObjective[];
  current_stage: ImmersionStage | null;
  turns: ImmersionTurnLog[];
  context_memory: Record<string, string>;
  accuracy_pct: number;
  naturalness_score: number;
  politeness_score: number;
  listening_replays: number;
  xp_awarded: number;
  summary_report: ImmersionSummaryReport | null;
  previous_attempts: Array<{
    id: string;
    mode: string;
    accuracy_pct: number;
    naturalness_score: number;
    politeness_score: number;
    completed_at: string | null;
  }>;
}

export interface ImmersionRespondResponse {
  turn: ImmersionTurnLog;
  attempt: ImmersionAttemptDetail;
}

export interface ImmersionVocabSaveResponse {
  word: string;
  reading: string;
  meaning: string;
  example_sentence: string | null;
  saved_to_srs: boolean;
  already_existed_in_srs: boolean;
  vocab_item_id: number | null;
}

export interface TravelSouvenir {
  scenario_slug: string;
  title: string;
  jp_title: string;
  location_tag: string;
  stamp_icon: string;
  mission_type: string;
  unlocked: boolean;
  mastered: boolean;
  best_score: number;
  last_played_at: string | null;
}

export interface TravelPhrase {
  scenario_slug: string;
  location_tag: string;
  japanese: string;
  meaning: string;
  stage_title: string;
}

export interface TravelCharacter {
  character_name: string;
  character_jp_name: string;
  character_role: string;
  character_personality: string;
  location_tag: string;
  scenario_slug: string;
  relationship: "new" | "met" | "trusted";
  missions_completed: number;
  missions_total: number;
}

export interface TravelVocabDiscovered {
  word: string;
  reading: string;
  meaning: string;
  saved_to_srs: boolean;
  encounter_count: number;
}

export interface TravelJournalResponse {
  locations_visited_count: number;
  total_locations: number;
  souvenirs_unlocked_count: number;
  souvenirs: TravelSouvenir[];
  phrases_learned: TravelPhrase[];
  vocab_discovered: TravelVocabDiscovered[];
  characters: TravelCharacter[];
}

export function getImmersionOverview(): Promise<ImmersionOverviewResponse> {
  return apiRequest<ImmersionOverviewResponse>("/immersion/overview");
}

export function getTravelJournal(): Promise<TravelJournalResponse> {
  return apiRequest<TravelJournalResponse>("/immersion/journal");
}

export function startImmersionScenario(
  slug: string,
  mode: ImmersionMode = "guided",
  practice_stage_index?: number
): Promise<ImmersionAttemptDetail> {
  return apiRequest<ImmersionAttemptDetail>(`/immersion/scenarios/${slug}/start`, {
    method: "POST",
    body: JSON.stringify({ mode, practice_stage_index: practice_stage_index ?? null }),
  });
}

export function getImmersionAttempt(attemptId: string): Promise<ImmersionAttemptDetail> {
  return apiRequest<ImmersionAttemptDetail>(`/immersion/attempts/${attemptId}`);
}

export function switchImmersionMode(
  attemptId: string,
  mode: ImmersionMode
): Promise<ImmersionAttemptDetail> {
  return apiRequest<ImmersionAttemptDetail>(`/immersion/attempts/${attemptId}/mode`, {
    method: "PUT",
    body: JSON.stringify({ mode }),
  });
}

export function respondToImmersionAttempt(
  attemptId: string,
  payload: {
    response_text: string;
    input_method: InputMethod;
    listening_replays_delta?: number;
  }
): Promise<ImmersionRespondResponse> {
  return apiRequest<ImmersionRespondResponse>(`/immersion/attempts/${attemptId}/respond`, {
    method: "POST",
    body: JSON.stringify({
      response_text: payload.response_text,
      input_method: payload.input_method,
      listening_replays_delta: payload.listening_replays_delta ?? 0,
    }),
  });
}

export function saveImmersionVocab(payload: {
  scenario_slug?: string;
  word: string;
  reading?: string;
  meaning?: string;
}): Promise<ImmersionVocabSaveResponse> {
  return apiRequest<ImmersionVocabSaveResponse>("/immersion/vocab/save", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
