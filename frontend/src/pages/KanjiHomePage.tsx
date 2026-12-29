import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchKanjiOverview,
  type KanjiOverviewResponse,
} from "../api/vocabKanji";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  PageHeader,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";

export function KanjiHomePage() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState<KanjiOverviewResponse | null>(null);

  useEffect(() => {
    fetchKanjiOverview().then(setOverview).catch(() => {});
  }, []);

  return (
    <AppShell>
      <PageHeader
        tone="pale"
        eyebrow="Kanji Studio · Visual Building Blocks to Fluency"
        title="Kanji & Radicals"
        subtitle="Kanji are meaning-based symbols built from simpler pieces called radicals. Start with Radicals first, then learn beginner N5 kanji step by step."
        actions={
          <Link to="/kanji/all_kanji">
            <Button variant="outline" size="sm">
              Browse All ({overview?.total_kanji ?? "1,000+"})
            </Button>
          </Link>
        }
      />

      <Card tone="ivory" className="mb-4 p-4 sm:mb-7 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slatejp">
              Quick Kanji Practice
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {overview
                ? `${overview.learned_radicals}/${overview.total_radicals} radicals · ${overview.learned_kanji}/${overview.total_kanji.toLocaleString()} kanji learned`
                : "Loading progress..."}
            </p>
            <p className="mt-1 text-xs text-ink-label">
              Tip: Kanji can have <strong className="text-ink-heading">On&apos;yomi</strong> (Chinese-origin readings used in compound words) and{" "}
              <strong className="text-ink-heading">Kun&apos;yomi</strong> (native Japanese readings used on their own).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[10, 50, 100].map((count) => (
              <Button
                key={count}
                variant="outline"
                size="sm"
                onClick={() =>
                  navigate("/kanji/test", {
                    state: { itemType: "kanji", limit: count },
                  })
                }
              >
                Quiz Top {count}
              </Button>
            ))}
            <Button
              size="sm"
              onClick={() =>
                navigate("/kanji/learn", {
                  state: { itemType: "kanji", limit: 10 },
                })
              }
            >
              Smart Practice (10 Kanji)
            </Button>
          </div>
        </div>
      </Card>

      <SectionHeader
        title="Radicals & Kanji Tiers"
        subtitle="Start with Radicals, then advance from N5 to N1"
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {overview?.categories.map((cat, idx) => (
          <Card
            key={cat.category}
            tone={idx % 2 === 0 ? "pale" : "ivory"}
            interactive
            className="flex flex-col justify-between p-5"
          >
            <Link to={`/kanji/${cat.category}`} className="group block">
              <div className="flex items-center justify-between">
                <Badge tone={cat.category === "radicals" ? "slate" : "dusty"}>
                  {cat.title}
                </Badge>
                <span className="text-xs font-semibold text-dusty-deep group-hover:underline">
                  Browse →
                </span>
              </div>
              <p className="mt-2.5 text-xs text-ink-secondary">{cat.description}</p>
              <div className="mt-4">
                <div className="mb-1 text-xs font-semibold text-slatejp">
                  {cat.learned} / {cat.total.toLocaleString()} learned
                </div>
                <ProgressBar value={cat.learned} max={cat.total} tone="dusty" height="h-2" />
              </div>
            </Link>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-warmgray pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigate("/kanji/test", {
                    state: { category: cat.category, limit: 20 },
                  })
                }
              >
                Test
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  navigate("/kanji/learn", {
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
