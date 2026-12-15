import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchEngagementSummary,
  updateEngagementSettings,
} from "../api/engagement";
import {
  fetchVocabOverview,
  type VocabOverviewResponse,
} from "../api/vocabKanji";
import { VocabDisplayToggle } from "../components/VocabDisplayToggle";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";
import { type VocabDisplayMode } from "../utils/vocabDisplay";

export function VocabHomePage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<VocabOverviewResponse | null>(null);
  const [displayMode, setDisplayMode] = useState<VocabDisplayMode>("kana_first");
  const [savingMode, setSavingMode] = useState(false);

  useEffect(() => {
    fetchVocabOverview().then(setOverview).catch(() => {});
    fetchEngagementSummary()
      .then((s) => setDisplayMode(s.vocab_display_mode))
      .catch(() => {});
  }, []);

  async function handleModeChange(next: VocabDisplayMode) {
    setDisplayMode(next);
    setSavingMode(true);
    try {
      await updateEngagementSettings({ vocab_display_mode: next });
    } finally {
      setSavingMode(false);
    }
  }

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Vocabulary Decks · Beginner (N5) to Advanced (N1)"
        title="Vocabulary Garden"
        subtitle="Build everyday Japanese words gradually — beginner N5 words start with easy phonetic spelling (hiragana) before introducing kanji."
        actions={
          <Link to="/vocab/all">
            <Button variant="outline" size="sm">
              Browse All ({overview?.total?.toLocaleString() ?? "5,100+"})
            </Button>
          </Link>
        }
      />

      <Card tone="ivory" className="mb-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slatejp">
              {overview
                ? `${overview.learned.toLocaleString()} / ${overview.total.toLocaleString()} words learned`
                : "Loading vocabulary..."}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Not sure where to start? Begin with <strong className="text-ink-heading">Starter Topics</strong> or <strong className="text-ink-heading">JLPT N5 (Beginner)</strong> below.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[10, 50, 100].map((count) => (
              <Button
                key={count}
                variant="outline"
                size="sm"
                onClick={() => navigate("/vocab/test", { state: { limit: count } })}
              >
                Quiz Top {count}
              </Button>
            ))}
            <Button
              size="sm"
              onClick={() => navigate("/vocab/learn", { state: { limit: 10 } })}
            >
              Smart Practice (10 Words)
            </Button>
          </div>
        </div>
        <div className="mt-4 border-t border-warmgray pt-4">
          <VocabDisplayToggle
            mode={displayMode}
            onChange={handleModeChange}
            saving={savingMode}
          />
        </div>
      </Card>

      <SectionHeader
        title="JLPT Levels (N5 Beginner → N1 Advanced)"
        subtitle="JLPT is the standard Japanese proficiency scale: N5 is beginner, N4 is elementary, N3–N1 build toward fluency"
      />
      <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {overview?.jlpt_levels.map((lvl, idx) => (
          <Card
            key={lvl.category}
            tone={idx % 2 === 0 ? "pale" : "ivory"}
            interactive
            className="flex flex-col justify-between p-5"
          >
            <Link to={`/vocab/${lvl.category}`} className="group block">
              <div className="flex items-center justify-between">
                <Badge tone="dusty">{lvl.title}</Badge>
                <span className="text-xs font-semibold text-dusty-deep group-hover:underline">
                  Cards →
                </span>
              </div>
              <p className="mt-2.5 text-xs text-ink-secondary">{lvl.description}</p>
              <div className="mt-4">
                <div className="mb-1 text-xs font-semibold text-slatejp">
                  {lvl.learned} / {lvl.total.toLocaleString()} learned
                </div>
                <ProgressBar
                  value={lvl.learned}
                  max={lvl.total}
                  tone="dusty"
                  height="h-2"
                />
              </div>
            </Link>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-warmgray pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigate("/vocab/test", {
                    state: { category: lvl.category, limit: 25 },
                  })
                }
              >
                Test 25
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  navigate("/vocab/learn", {
                    state: { category: lvl.category, limit: 10 },
                  })
                }
              >
                Learn 10
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <SectionHeader
        title="Starter Topics (Beginner N5)"
        subtitle="Everyday nouns, fruits, adjectives, and daily verbs"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {overview?.categories.map((cat, idx) => (
          <Card
            key={cat.category}
            tone={idx % 2 === 0 ? "ivory" : "grayblue"}
            interactive
            className="flex flex-col justify-between p-5"
          >
            <Link to={`/vocab/${cat.category}`} className="group block">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slatejp group-hover:text-dusty-deep">
                    {cat.title}
                  </h3>
                  <p className="mt-1 text-sm text-ink-secondary">{cat.description}</p>
                </div>
                <span className="text-xs font-semibold text-dusty-deep group-hover:underline">
                  Cards →
                </span>
              </div>
              <div className="mt-4">
                <div className="mb-1 text-xs font-semibold text-slatejp">
                  {cat.learned} / {cat.total} learned
                </div>
                <ProgressBar value={cat.learned} max={cat.total} tone="slate" height="h-2" />
              </div>
            </Link>

            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-warmgray pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigate("/vocab/test", {
                    state: { category: cat.category, limit: 25 },
                  })
                }
              >
                Test
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  navigate("/vocab/learn", {
                    state: { category: cat.category, limit: 10 },
                  })
                }
              >
                Learn
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
