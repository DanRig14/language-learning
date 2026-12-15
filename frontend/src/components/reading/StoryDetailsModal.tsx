import { useEffect, useState } from "react";
import {
  type ReadingBookDetail,
  type ReadingBookSummary,
  fetchReadingBook,
} from "../../api/reading";
import { Badge, Button, Card, ProgressBar } from "../ui/Primitives";
import { BookOpenIcon, CheckIcon, CloseIcon, VolumeIcon } from "../ui/TulumiIcons";
import {
  BookCoverArtwork,
  formatBookDifficulty,
  formatBookGenre,
} from "./BookCoverArtwork";

interface StoryDetailsModalProps {
  book: ReadingBookSummary;
  onClose: () => void;
  onStartReading: (book: ReadingBookSummary) => void;
}

/**
 * Editorial Story Details Panel — shows full book artwork, description, difficulty,
 * audio/furigana availability, reading progress, and live vocabulary preview before opening.
 */
export function StoryDetailsModal({
  book,
  onClose,
  onStartReading,
}: StoryDetailsModalProps) {
  const [detail, setDetail] = useState<ReadingBookDetail | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(!book.is_external_only);

  useEffect(() => {
    if (book.is_external_only) return;
    let active = true;
    fetchReadingBook(book.slug)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [book.slug, book.is_external_only]);

  const pct = book.progress?.percent_completed ?? 0;
  const isCompleted = book.progress?.completed ?? false;
  const inProgress = Boolean(
    book.progress && !isCompleted && (pct > 0 || book.progress.current_page > 0)
  );

  // Extract real vocab preview notes or first-page sample words from the actual story
  const vocabNotes = detail?.chapters[0]?.vocab_notes?.slice(0, 8) ?? [];
  const sampleWords =
    vocabNotes.length === 0 && detail?.chapters[0]?.pages[0]?.paragraphs[0]?.tokens
      ? Array.from(
          new Set(
            detail.chapters[0].pages[0].paragraphs[0].tokens
              .filter((t) => t.is_word && t.surface.length >= 2)
              .map((t) => (t.reading && t.reading !== t.surface ? `${t.surface} (${t.reading})` : t.surface))
          )
        ).slice(0, 8)
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Story details for ${book.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Card
        tone="ivory"
        className="animate-soft-pop max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 sm:p-7"
      >
        <div className="flex items-start justify-between gap-4 border-b border-warmgray pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="pale">{formatBookDifficulty(book.difficulty)}</Badge>
            <Badge tone="neutral">{formatBookGenre(book.genre)}</Badge>
            {book.has_audio && (
              <Badge tone="champagne">
                <VolumeIcon size={12} />
                <span>Audio Narration</span>
              </Badge>
            )}
            {isCompleted && (
              <Badge tone="sage">
                <CheckIcon size={12} />
                <span>Completed</span>
              </Badge>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close story details"
            className="rounded-xl border border-bluejp-soft bg-cream p-2 text-ink-heading hover:bg-bluejp-pale"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        <div className="mt-5 grid gap-6 sm:grid-cols-12">
          {/* Large Cover Artwork */}
          <div className="sm:col-span-5">
            <BookCoverArtwork book={book} size="lg" />
          </div>

          {/* Editorial Synopsis & Metadata */}
          <div className="flex flex-col justify-between space-y-4 sm:col-span-7">
            <div>
              <h2 className="font-jp text-2xl font-extrabold leading-snug text-ink-heading">
                {book.title}
              </h2>
              {book.english_title && (
                <p className="mt-1 text-sm font-bold text-slatejp">
                  {book.english_title}
                </p>
              )}
              <p className="mt-1 text-xs font-semibold text-ink-label">
                By {book.author || "Unknown Author"}
                {book.estimated_minutes > 0 ? ` · ~${book.estimated_minutes} min read` : ""}
                {book.total_pages > 0 ? ` · ${book.total_pages} pages` : ""}
              </p>

              {book.description && (
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  {book.description}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-1.5">
                {book.has_furigana && <Badge tone="neutral">Furigana Support</Badge>}
                {book.has_translation && <Badge tone="neutral">English Translation</Badge>}
                {book.quiz_count > 0 && (
                  <Badge tone="slate">{book.quiz_count}-Question Comprehension</Badge>
                )}
              </div>
            </div>

            {book.progress && !book.is_external_only && (
              <div className="rounded-2xl border border-bluejp-soft bg-cream p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs font-bold text-ink-heading">
                  <span>{isCompleted ? "Finished Reading" : `Reading Progress · ${pct}%`}</span>
                  <span>
                    {book.progress.pages_completed}/{book.progress.total_pages} pages
                  </span>
                </div>
                <ProgressBar
                  value={isCompleted ? 100 : pct}
                  max={100}
                  tone={isCompleted ? "sage" : "dusty"}
                  height="h-2"
                />
              </div>
            )}
          </div>
        </div>

        {/* Vocabulary Preview (real data only) */}
        {!book.is_external_only && (loadingPreview || vocabNotes.length > 0 || sampleWords.length > 0) && (
          <div className="mt-5 rounded-2xl border border-bluejp-soft bg-cream/85 p-4">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
              Vocabulary Preview from This Story
            </div>
            {loadingPreview ? (
              <p className="mt-2 text-xs text-ink-secondary">Loading story preview...</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(vocabNotes.length > 0 ? vocabNotes : sampleWords).map((item, idx) => (
                  <span
                    key={idx}
                    className="rounded-xl border border-bluejp-soft bg-ivory px-2.5 py-1 font-jp text-xs font-semibold text-ink-heading"
                  >
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-warmgray pt-4">
          <span className="text-[11px] font-semibold text-ink-muted">
            Source: {book.source_name}
          </span>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={() => onStartReading(book)}
            >
              <BookOpenIcon size={16} />
              <span>
                {book.is_external_only
                  ? "Read Externally ↗"
                  : isCompleted
                  ? "Re-read Story →"
                  : inProgress
                  ? `Continue Reading (Page ${(book.progress?.current_page ?? 0) + 1}) →`
                  : "Start Reading →"}
              </span>
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
