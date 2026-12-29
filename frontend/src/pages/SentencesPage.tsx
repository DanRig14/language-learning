import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchEngagementSummary,
  recordSentencePractice,
  updateEngagementSettings,
} from "../api/engagement";
import {
  checkSentenceExercise,
  fetchPersonalizedLearning,
  type PersonalizedLearningResponse,
} from "../api/phases";
import {
  fetchSentencesOverview,
  type SentenceExample,
  type SentencePageResponse,
  type SentenceToken,
  type UnlockedWord,
} from "../api/vocabKanji";
import { VocabDisplayToggle } from "../components/VocabDisplayToggle";
import { AudioPlayButton } from "../components/audio/AudioPlayButton";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";
import {
  formatVocabDisplay,
  type VocabDisplayMode,
} from "../utils/vocabDisplay";

function UnlockedWordCard({
  word,
  displayMode,
}: {
  word: UnlockedWord;
  displayMode: VocabDisplayMode;
}) {
  const [flipped, setFlipped] = useState(false);
  const fmt = formatVocabDisplay(word.word, word.reading || word.word, 5, displayMode);

  return (
    <button
      type="button"
      onClick={() => setFlipped((prev) => !prev)}
      className={`group flex min-h-[128px] flex-col items-center justify-center rounded-2xl border p-4 text-center shadow-layered transition duration-200 hover:-translate-y-0.5 ${
        flipped
          ? "border-slatejp bg-bluejp-pale"
          : "border-bluejp-soft bg-ivory hover:border-dusty"
      }`}
    >
      {!flipped ? (
        <>
          <span className="font-jp text-2xl font-bold text-slatejp">
            {fmt.primary}
          </span>
          {fmt.secondary && (
            <span className="mt-1 font-jp text-xs text-ink-secondary">
              {fmt.secondaryLabel ? `${fmt.secondaryLabel}: ` : ""}
              {fmt.secondary}
            </span>
          )}
          <span className="mt-2 text-[11px] font-semibold text-dusty-deep opacity-85 group-hover:opacity-100">
            Click to flip
          </span>
        </>
      ) : (
        <>
          <span className="text-sm font-bold text-slatejp">{word.meaning}</span>
          <span className="mt-1 font-jp text-xs text-ink-secondary">
            {word.reading || word.word}
          </span>
          <span className="mt-2 text-[11px] font-medium text-ink-muted">
            Flip back
          </span>
        </>
      )}
    </button>
  );
}

function TokenWithTooltip({ token }: { token: SentenceToken }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="group relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        aria-expanded={open}
        className={`min-h-[34px] rounded-lg px-1.5 py-0.5 font-jp transition ${
          token.is_particle
            ? "border border-champagne bg-champagne-soft font-semibold text-slatejp hover:bg-champagne/40"
            : "border border-transparent hover:border-bluejp-soft hover:bg-bluejp-pale/55"
        } ${open ? "ring-2 ring-bluejp/50" : ""}`}
      >
        {token.text}
      </button>

      <span
        className={`${
          open ? "block" : "hidden group-hover:block"
        } absolute bottom-full left-1/2 z-30 mb-2 w-52 max-w-[82vw] -translate-x-1/2 rounded-2xl border border-dusty-border bg-ivory p-3 text-left text-xs text-ink-heading shadow-layered-lg`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-jp text-sm font-bold text-ink-heading">{token.text}</span>
          <span className="rounded bg-bluejp-pale px-1.5 py-0.5 text-[10px] font-bold text-ink-label">
            {token.pos}
          </span>
        </div>
        {token.reading && (
          <div className="mt-0.5 font-jp font-semibold text-slatejp">{token.reading}</div>
        )}
        <div className="mt-1 text-ink-secondary">{token.meaning}</div>
        {token.is_particle && token.particle_note && (
          <div className="mt-2 border-t border-warmgray pt-1.5 text-[11px] leading-snug text-ink-label">
            Particle: {token.particle_note}
          </div>
        )}
      </span>
    </span>
  );
}

function SentenceCard({
  sentence,
  allSentences,
  index,
}: {
  sentence: SentenceExample;
  allSentences: SentenceExample[];
  index: number;
}) {
  const [practicedState, setPracticedState] = useState<{
    done: boolean;
    xpGained: number;
    streak: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [checkResult, setCheckResult] = useState<{
    correct: boolean;
    xp: number;
  } | null>(null);

  const quizChoices = [
    sentence.english,
    ...allSentences
      .filter((s) => s.id !== sentence.id)
      .slice(0, 3)
      .map((s) => s.english),
  ].sort((a, b) => a.localeCompare(b));

  const handlePractice = async () => {
    setSubmitting(true);
    try {
      const res = await recordSentencePractice(sentence.id);
      setPracticedState({
        done: true,
        xpGained: res.xp_gained,
        streak: res.current_streak,
      });
    } finally {
      setSubmitting(false);
    }
  };

  async function handleQuizPick(opt: string) {
    if (checkResult) return;
    setPickedOption(opt);
    const isCorrect = opt === sentence.english;
    const res = await checkSentenceExercise(sentence.id, {
      user_answer: opt,
      is_correct: isCorrect,
    });
    setCheckResult({ correct: isCorrect, xp: res.xp_gained });
  }

  return (
    <Card tone={index % 2 === 0 ? "ivory" : "pale"} className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="neutral">Sentence #{sentence.id}</Badge>
        <span className="text-xs text-ink-secondary">
          Hover words &amp; highlighted particles for breakdown
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-1 text-2xl leading-relaxed text-slatejp">
        {sentence.tokens.map((tok, idx) => (
          <TokenWithTooltip key={`${sentence.id}-${idx}`} token={tok} />
        ))}
      </div>

      <p className="mt-2 font-jp text-xs text-ink-secondary">{sentence.japanese}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-warmgray pt-3">
        <p className="text-sm font-semibold text-ink">
          {quizOpen && !checkResult ? "Choose the matching meaning below..." : sentence.english}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <AudioPlayButton
            text={sentence.japanese}
            audioType="sentence"
            label="Listen"
            size="sm"
            showSlowOption
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setQuizOpen((p) => !p);
              setPickedOption(null);
              setCheckResult(null);
            }}
          >
            {quizOpen ? "Hide Check" : "Comprehension Check"}
          </Button>
          <Button
            size="sm"
            variant={practicedState?.done ? "outline" : "primary"}
            disabled={submitting}
            onClick={handlePractice}
          >
            {submitting
              ? "Saving..."
              : practicedState?.done
              ? `Practiced (+${practicedState.xpGained} XP · ${practicedState.streak}d)`
              : "Mark Practiced (+10 XP)"}
          </Button>
        </div>
      </div>

      {quizOpen && (
        <div className="mt-3 space-y-2 rounded-2xl border border-bluejp-soft bg-cream p-3.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
            Translate 「{sentence.japanese}」
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {quizChoices.map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={Boolean(checkResult)}
                onClick={() => handleQuizPick(opt)}
                className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                  checkResult
                    ? opt === sentence.english
                      ? "border-sage-border bg-sage text-ink-heading"
                      : pickedOption === opt
                      ? "border-tulip-border bg-tulip text-tulip-deep"
                      : "border-bluejp-soft bg-ivory text-ink-secondary"
                    : "border-bluejp-soft bg-ivory text-ink-heading hover:bg-bluejp-pale"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          {checkResult && (
            <div className="text-xs font-bold text-ink-heading">
              {checkResult.correct
                ? `Correct! (+${checkResult.xp} XP)`
                : "Saved to your Mistake Notebook so you can practice this sentence again."}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export function SentencesPage() {
  const [data, setData] = useState<SentencePageResponse | null>(null);
  const [personalized, setPersonalized] =
    useState<PersonalizedLearningResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<VocabDisplayMode>("kana_first");

  useEffect(() => {
    let active = true;
    fetchEngagementSummary()
      .then((s) => {
        if (active) setDisplayMode(s.vocab_display_mode);
      })
      .catch(() => {});
    fetchPersonalizedLearning()
      .then((p) => {
        if (active) setPersonalized(p);
      })
      .catch(() => {});
    fetchSentencesOverview()
      .then((res) => {
        if (active) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load sentences."
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const kanaCount = data?.learned_kana_count ?? 0;
  const kanaTarget = data?.kana_milestone_target ?? 20;

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Tulumi Sentence Workshop · ぶんしょう"
        title="Sentences & Context"
        subtitle="Watch your kana and vocabulary grow into real Japanese sentences with highlighted particles and hover breakdowns."
        actions={
          <Link to="/kana/hiragana">
            <Button variant="outline" size="sm">
              Practice Kana
            </Button>
          </Link>
        }
      />

      {loading && <LoadingState message="Loading adaptive sentences..." />}

      {error && (
        <Card tone="cream" className="border-umber/40 bg-umber-soft p-4 text-sm text-umber">
          {error}
        </Card>
      )}

      {data && (
        <div className="space-y-4 sm:space-y-7">
          <Card tone="grayblue" className="p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slatejp">
                  Kana-Unlocked Words ({data.unlocked_words.length})
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary">
                  {kanaCount >= kanaTarget
                    ? `You've learned ${kanaCount} kana — popular readable words are unlocked!`
                    : `Learned ${kanaCount} / ${kanaTarget} kana toward the 20-kana reading milestone.`}
                </p>
              </div>
              <VocabDisplayToggle
                mode={displayMode}
                onChange={(next) => {
                  setDisplayMode(next);
                  updateEngagementSettings({ vocab_display_mode: next }).catch(() => {});
                }}
              />
            </div>

            <div className="mt-4">
              <ProgressBar value={kanaCount} max={kanaTarget} tone="slate" />
              <div className="mt-1 flex justify-between text-xs text-ink-secondary">
                <span>Kana reading milestone</span>
                <span>
                  {kanaCount} / {kanaTarget} kana
                </span>
              </div>
            </div>

            {data.unlocked_words.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  title="No kana-only words unlocked yet"
                  description="Complete your first Hiragana reviews to unlock readable flashcards here."
                />
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {data.unlocked_words.map((word) => (
                  <UnlockedWordCard
                    key={`${word.word}-${word.reading}`}
                    word={word}
                    displayMode={displayMode}
                  />
                ))}
              </div>
            )}
          </Card>

          <section>
            <SectionHeader
              title="Beginner Sentences & Particles"
              subtitle="Champagne-highlighted words are particles — hover any token for reading, meaning, and role"
            />
            <div className="grid gap-4">
              {data.sentences.map((sentence, idx) => (
                <SentenceCard
                  key={sentence.id}
                  sentence={sentence}
                  allSentences={data.sentences}
                  index={idx}
                />
              ))}
            </div>
          </section>

          {personalized && personalized.adaptive_sentences.length > 0 && (
            <section>
              <SectionHeader
                title="Personalized Adaptive Sentences"
                subtitle={`Selected from your learned Kana (${personalized.snapshot.kana_learned}), Vocab (${personalized.snapshot.vocab_learned}), Kanji (${personalized.snapshot.kanji_learned}), and Grammar (${personalized.snapshot.grammar_studied})`}
                action={
                  <Link to="/review?tab=personalized">
                    <Button variant="outline" size="sm">
                      View Full Study Plan →
                    </Button>
                  </Link>
                }
              />
              <div className="grid gap-4 md:grid-cols-2">
                {personalized.adaptive_sentences.map((item) => (
                  <Card key={item.id} tone="ivory" className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="champagne">{item.source_label}</Badge>
                      <Badge tone="sage">{item.readiness_pct}% Ready</Badge>
                    </div>
                    <div className="mt-2.5 font-jp text-lg font-extrabold text-ink-heading">
                      {item.japanese}
                    </div>
                    <div className="mt-0.5 font-jp text-xs font-semibold text-ink-label">
                      {item.reading}
                    </div>
                    <div className="mt-1.5 text-sm font-medium text-ink">
                      {item.english}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-warmgray pt-2.5 text-[11px]">
                      <div className="text-ink-secondary">
                        {item.matched_known_words.length > 0 && (
                          <span className="mr-2 font-semibold text-sage-deep">
                            Known: {item.matched_known_words.join("・")}
                          </span>
                        )}
                        {item.target_new_words.length > 0 && (
                          <span>New: {item.target_new_words.join("・")}</span>
                        )}
                      </div>
                      {item.grammar_slug && (
                        <Link
                          to={`/grammar?slug=${encodeURIComponent(item.grammar_slug)}`}
                          className="font-bold text-slatejp underline hover:text-ink-heading"
                        >
                          Grammar Notes →
                        </Link>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
