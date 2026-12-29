import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAudioInventory, type AudioInventoryResponse } from "../api/audio";
import { fetchGrammarSources, type GrammarSourceOut } from "../api/grammar";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  LoadingState,
  PageHeader,
} from "../components/ui/Primitives";

export function ResourcesPage() {
  const [sources, setSources] = useState<GrammarSourceOut[]>([]);
  const [audioInv, setAudioInv] = useState<AudioInventoryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchGrammarSources().catch(() => []),
      getAudioInventory().catch(() => null),
    ])
      .then(([gSources, inv]) => {
        setSources(gSources);
        setAudioInv(inv);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <PageHeader
        tone="grayblue"
        eyebrow="Tulumi References · 参考文献"
        title="Resources Used"
        subtitle="Textbooks, PDFs, websites, and open Japanese corpora synthesized into Tulumi."
        actions={
          <Link to="/grammar">
            <Button variant="outline" size="sm">
              Grammar Knowledge Base →
            </Button>
          </Link>
        }
      />

      <Card tone="pale" className="mb-4 p-3.5 text-xs sm:mb-6 sm:p-5 sm:text-sm text-ink">
        This personal-use Japanese-learning platform synthesizes concepts, natural examples,
        and JLPT level groupings from the following trusted resources into unified
        explanations:
      </Card>

      {loading ? (
        <LoadingState message="Loading references..." />
      ) : (
        <div className="space-y-3">
          {sources.map((src, idx) => (
            <Card key={src.slug} tone={idx % 2 === 0 ? "ivory" : "grayblue"} className="p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slatejp">{src.name}</h2>
                <Badge tone="pale">{src.source_type}</Badge>
              </div>
              <div className="mt-1 text-xs font-semibold text-dusty-deep">
                {src.author_or_org}
              </div>
              <p className="mt-2 text-sm text-ink-secondary">{src.description}</p>
              <div className="mt-2 text-xs text-ink-muted">
                Reference: {src.url_or_doc}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Native Japanese Audio Sources & Licenses */}
      <Card tone="ivory" className="mt-5 p-4 sm:mt-8 sm:p-6">
        <h2 className="text-lg font-bold text-deep-slate">
          Native Japanese Audio Sources &amp; Licenses
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Tulumi prioritizes verified native Japanese human speaker recordings licensed for
          commercial-safe reuse and clearly labels synthesized audio fallbacks.
        </p>

        {audioInv && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-mist/80 bg-cream p-3">
              <div className="text-xs font-medium text-ink-soft">Verified Native Clips</div>
              <div className="mt-1 text-xl font-bold text-deep-slate">
                {audioInv.total_native_assets.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-mist/80 bg-cream p-3">
              <div className="text-xs font-medium text-ink-soft">Vocab Covered</div>
              <div className="mt-1 text-xl font-bold text-deep-slate">
                {audioInv.vocab_covered_count.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-mist/80 bg-cream p-3">
              <div className="text-xs font-medium text-ink-soft">Kana Covered</div>
              <div className="mt-1 text-xl font-bold text-deep-slate">
                {audioInv.kana_covered_count}
              </div>
            </div>
            <div className="rounded-xl border border-mist/80 bg-cream p-3">
              <div className="text-xs font-medium text-ink-soft">Native Sentences</div>
              <div className="mt-1 text-xl font-bold text-deep-slate">
                {audioInv.sentence_covered_count}
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2.5 text-sm text-ink">
          <div className="rounded-xl border border-mist/80 bg-cream/70 p-3.5">
            <div className="font-bold text-deep-slate">
              Lingua Libre &amp; Wikimedia Commons (Japanese Pronunciation)
            </div>
            <div className="mt-0.5 text-xs text-ink-soft">
              Native Japanese word, phrase, and kana recordings by volunteer speakers via Wikimedia
              Commons. Licensed under CC0 1.0, CC BY 4.0, and CC BY-SA 4.0. Individual speaker
              attribution is preserved on every recording.
            </div>
          </div>
          <div className="rounded-xl border border-mist/80 bg-cream/70 p-3.5">
            <div className="font-bold text-deep-slate">
              Tatoeba Native Japanese Sentence Audio
            </div>
            <div className="mt-0.5 text-xs text-ink-soft">
              Natural full-sentence recordings by native Japanese contributors via Tatoeba.org.
              Filtered strictly to CC BY 2.0 FR, CC BY 4.0, and CC0 1.0 clips with contributor
              attribution preserved per recording.
            </div>
          </div>
        </div>
      </Card>
    </AppShell>
  );
}
