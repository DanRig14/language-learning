import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  fetchNotificationPhraseDetail,
  saveNotificationPhrase,
  unsaveNotificationPhrase,
  type NotificationPhraseDetailOut,
} from "../api/notifications";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
} from "../components/ui/Primitives";
import { CheckIcon, VolumeIcon } from "../components/ui/TulumiIcons";
import { playTulumiJapanese, stopTulumiAudio } from "../utils/tulumiAudio";

export function PhraseDetailPage() {
  const { phraseId } = useParams<{ phraseId: string }>();
  const navigate = useNavigate();
  const [phrase, setPhrase] = useState<NotificationPhraseDetailOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRomaji, setShowRomaji] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [audioNote, setAudioNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!phraseId) {
      navigate("/", { replace: true });
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    fetchNotificationPhraseDetail(phraseId)
      .then((data) => {
        if (active) setPhrase(data);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Phrase not found.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopTulumiAudio();
    };
  }, [phraseId, navigate]);

  async function handlePlayAudio() {
    if (!phrase) return;
    const spoken = phrase.audio_text || phrase.japanese;
    if (!spoken) return;
    setAudioNote(null);
    setPlaying(true);
    try {
      const outcome = await playTulumiJapanese({
        text: spoken,
        reading: spoken,
        audioType: "sentence",
        rate: 0.9,
      });
      if (!outcome.played) {
        setAudioNote(outcome.error || "Audio playback is unavailable on this device right now.");
      }
    } catch {
      setAudioNote("Audio playback is temporarily unavailable on this device.");
    } finally {
      setPlaying(false);
    }
  }

  async function handleToggleSave() {
    if (!phrase) return;
    setSaving(true);
    try {
      if (phrase.saved) {
        await unsaveNotificationPhrase(phrase.id);
        setPhrase({ ...phrase, saved: false });
      } else {
        await saveNotificationPhrase(phrase.id);
        setPhrase({ ...phrase, saved: true });
      }
    } catch {
      setAudioNote("Could not update saved state right now.");
    } finally {
      setSaving(false);
    }
  }

  const practiceDestination =
    phrase?.category === "daily_vocabulary"
      ? "/vocab/learn"
      : phrase?.category === "fun_questions"
      ? "/arcade"
      : phrase?.category === "culture_seasonal"
      ? "/reading"
      : "/kana/hiragana/learn";

  return (
    <AppShell>
      <div className="mx-auto max-w-xl py-2 sm:py-6">
        <div className="mb-4 flex items-center justify-between">
          <Link
            to="/"
            className="text-xs font-bold text-slatejp hover:underline"
          >
            ← Back to Dashboard
          </Link>
          <Badge tone="pale">Kana Only</Badge>
        </div>

        {loading ? (
          <LoadingState message="Opening your Japanese phrase..." />
        ) : error || !phrase ? (
          <EmptyState
            title="Phrase unavailable"
            description="This notification phrase could not be found. Let's head back to your dashboard."
            action={
              <Link to="/">
                <Button variant="primary">Back to Dashboard</Button>
              </Link>
            }
          />
        ) : (
          <Card tone="ivory" className="space-y-6 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone="tulip">
                {phrase.category.replace(/_/g, " ")}
              </Badge>
              <Badge tone="sage">{phrase.jlpt_level}</Badge>
            </div>

            <div className="rounded-3xl border border-bluejp-soft bg-gradient-to-br from-bluejp-mist via-ivory to-greenjp-soft/60 px-5 py-8 text-center">
              <div className="font-jp text-3xl font-extrabold leading-relaxed tracking-wide text-ink-heading sm:text-4xl">
                {phrase.japanese || phrase.title}
              </div>

              {showRomaji && phrase.romaji && (
                <div className="mt-3 text-sm font-semibold text-ink-secondary">
                  {phrase.romaji}
                </div>
              )}

              <div className="mt-4 text-lg font-extrabold text-ink-heading">
                {phrase.english}
              </div>
            </div>

            {phrase.explanation && (
              <div className="rounded-2xl border border-warmgray bg-cream p-4 text-sm leading-relaxed text-ink-secondary">
                <span className="mb-1 block text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                  Quick Note
                </span>
                {phrase.explanation}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {(phrase.audio_text || phrase.japanese) && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={playing}
                  onClick={() => void handlePlayAudio()}
                >
                  <VolumeIcon size={16} />
                  <span className="ml-1.5">
                    {playing ? "Playing…" : "Hear Phrase"}
                  </span>
                </Button>
              )}

              <Button
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => void handleToggleSave()}
              >
                {phrase.saved ? (
                  <>
                    <CheckIcon size={15} />
                    <span className="ml-1">Saved</span>
                  </>
                ) : (
                  "Save Phrase"
                )}
              </Button>

              <Link to={practiceDestination}>
                <Button variant="secondary" size="sm">
                  Practice It →
                </Button>
              </Link>
            </div>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowRomaji((v) => !v)}
                className="text-xs font-bold text-ink-secondary hover:text-ink-heading hover:underline"
              >
                {showRomaji ? "Hide romaji" : "Show romaji"}
              </button>
            </div>

            {audioNote && (
              <p className="text-center text-xs font-semibold text-ink-secondary">
                {audioNote}
              </p>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
