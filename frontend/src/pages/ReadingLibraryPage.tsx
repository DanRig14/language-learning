import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  type ReadingBookSummary,
  type ReadingLibraryResponse,
  type ReadingStatsResponse,
  fetchReadingBooks,
  fetchReadingStats,
  importReadingBook,
} from "../api/reading";
import { TulumiMascot } from "../components/brand/TulumiBrand";
import {
  BookCoverArtwork,
  formatBookDifficulty,
} from "../components/reading/BookCoverArtwork";
import { StoryDetailsModal } from "../components/reading/StoryDetailsModal";
import { AppShell } from "../components/ui/AppShell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingState,
  ProgressBar,
  SectionHeader,
} from "../components/ui/Primitives";
import {
  BookOpenIcon,
  CheckIcon,
  CloseIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";

const DIFFICULTY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "beginner", label: "Beginner" },
  { value: "n5", label: "N5" },
  { value: "n4", label: "N4" },
  { value: "n3", label: "N3" },
  { value: "n2", label: "N2" },
  { value: "n1", label: "N1" },
];

const GENRE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "everyday_life", label: "Everyday Life" },
  { value: "culture", label: "Culture" },
  { value: "mystery", label: "Mystery" },
  { value: "romance", label: "Romance" },
  { value: "fantasy", label: "Fantasy" },
  { value: "history", label: "History" },
];

type StatusFilter = "all" | "unread" | "in_progress" | "completed";
type LengthFilter = "all" | "very_short" | "short" | "medium";
type SortOption = "default" | "easiest" | "hardest" | "shortest" | "recent";

const DIFFICULTY_RANK: Record<string, number> = {
  beginner: 0,
  n5: 1,
  n4: 2,
  n3: 3,
  n2: 4,
  n1: 5,
  unclassified: 6,
};

function formatDuration(seconds: number): string {
  if (!seconds || seconds < 60) return `${seconds || 0}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

function getBookStatus(book: ReadingBookSummary): StatusFilter {
  if (book.progress?.completed) return "completed";
  if (
    book.progress &&
    ((book.progress.percent_completed ?? 0) > 0 || book.progress.current_page > 0)
  ) {
    return "in_progress";
  }
  return "unread";
}

function BookshelfCard({
  book,
  showRecommendation = false,
  onOpenDetails,
  onStartReading,
}: {
  book: ReadingBookSummary;
  showRecommendation?: boolean;
  onOpenDetails: (b: ReadingBookSummary) => void;
  onStartReading: (b: ReadingBookSummary) => void;
}) {
  const status = getBookStatus(book);
  const pct = book.progress?.percent_completed ?? 0;

  return (
    <Card
      tone="ivory"
      interactive
      className="group flex h-full flex-col justify-between p-4 transition duration-200 hover:-translate-y-0.5"
    >
      <div>
        <button
          type="button"
          onClick={() => onOpenDetails(book)}
          className="block w-full text-left focus:outline-none"
          aria-label={`View details for ${book.title}`}
        >
          <BookCoverArtwork
            book={book}
            size="md"
            className="group-hover:shadow-layered"
          />
        </button>

        {/* Status + Feature Pills */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {status === "completed" ? (
            <Badge tone="sage">
              <CheckIcon size={11} />
              <span>Completed</span>
            </Badge>
          ) : status === "in_progress" ? (
            <Badge tone="champagne">
              Page {(book.progress?.current_page ?? 0) + 1} · {pct}%
            </Badge>
          ) : (
            <Badge tone="pale">{formatBookDifficulty(book.difficulty)}</Badge>
          )}
          {book.has_furigana && <Badge tone="neutral">Furigana</Badge>}
          {book.has_translation && <Badge tone="neutral">EN</Badge>}
          {book.has_audio && (
            <Badge tone="champagne">
              <VolumeIcon size={11} />
              <span>Audio</span>
            </Badge>
          )}
        </div>

        <p className="mt-2 text-xs leading-relaxed text-ink-secondary line-clamp-2">
          {book.description}
        </p>

        {showRecommendation && book.recommendation_reason && (
          <div className="mt-2 rounded-xl border border-champagne-border bg-champagne-soft px-2.5 py-1.5 text-[11px] font-semibold text-ink-heading">
            {book.recommendation_reason}
          </div>
        )}
      </div>

      {/* Progress & Actions */}
      <div className="mt-3.5 space-y-2.5 border-t border-warmgray/75 pt-3">
        {book.progress && !book.is_external_only && (
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-ink-label">
              <span>{status === "completed" ? "Finished" : `${pct}% read`}</span>
              <span>
                {book.progress.pages_completed}/{book.progress.total_pages} pages
              </span>
            </div>
            <ProgressBar
              value={status === "completed" ? 100 : pct}
              max={100}
              tone={status === "completed" ? "sage" : "dusty"}
              height="h-1.5"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onOpenDetails(book)}
          >
            Details
          </Button>
          <Button
            size="sm"
            variant={status === "completed" ? "secondary" : "primary"}
            onClick={() => onStartReading(book)}
          >
            {book.is_external_only
              ? "Read ↗"
              : status === "completed"
              ? "Re-read"
              : status === "in_progress"
              ? "Continue →"
              : "Read →"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function ReadingLibraryPage() {
  const navigate = useNavigate();
  const [library, setLibrary] = useState<ReadingLibraryResponse | null>(null);
  const [stats, setStats] = useState<ReadingStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDifficulties, setSelectedDifficulties] = useState<string[]>([]);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("default");
  const [searchQuery, setSearchQuery] = useState("");
  const [showStatsPanel, setShowStatsPanel] = useState(false);
  const [previewBook, setPreviewBook] = useState<ReadingBookSummary | null>(null);

  // Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importTitle, setImportTitle] = useState("");
  const [importEnTitle, setImportEnTitle] = useState("");
  const [importAuthor, setImportAuthor] = useState("Personal Study");
  const [importDifficulty, setImportDifficulty] = useState("n4");
  const [importGenre, setImportGenre] = useState("everyday_life");
  const [importFormat, setImportFormat] = useState<"plain_text" | "html">("plain_text");
  const [importContent, setImportContent] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const filtersActive =
    selectedDifficulties.length > 0 ||
    selectedGenres.length > 0 ||
    statusFilter !== "all" ||
    lengthFilter !== "all" ||
    sortBy !== "default" ||
    searchQuery.trim().length > 0;

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        setError(null);
        const [libRes, statsRes] = await Promise.all([
          fetchReadingBooks({
            difficulties: selectedDifficulties,
            genres: selectedGenres,
            q: searchQuery,
          }),
          fetchReadingStats(),
        ]);
        if (!active) return;
        setLibrary(libRes);
        setStats(statsRes);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load reading library");
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedDifficulties, selectedGenres, searchQuery]);

  function openBookReader(book: ReadingBookSummary) {
    setPreviewBook(null);
    if (book.is_external_only && book.external_url) {
      window.open(book.external_url, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(`/reading/${encodeURIComponent(book.slug)}`);
  }

  function toggleDifficulty(val: string) {
    setSelectedDifficulties((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  }

  function toggleGenre(val: string) {
    setSelectedGenres((prev) =>
      prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val]
    );
  }

  function clearFilters() {
    setSelectedDifficulties([]);
    setSelectedGenres([]);
    setStatusFilter("all");
    setLengthFilter("all");
    setSortBy("default");
    setSearchQuery("");
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!importTitle.trim() || !importContent.trim()) {
      setImportError("Please provide both a title and reading text.");
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const created = await importReadingBook({
        title: importTitle.trim(),
        english_title: importEnTitle.trim(),
        author: importAuthor.trim() || "Personal Study",
        difficulty: importDifficulty,
        genre: importGenre,
        format: importFormat,
        content: importContent,
      });
      setImportOpen(false);
      setImportTitle("");
      setImportEnTitle("");
      setImportContent("");
      navigate(`/reading/${encodeURIComponent(created.slug)}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  const maxTimelineCount = useMemo(() => {
    if (!stats || stats.timeline.length === 0) return 1;
    return Math.max(1, ...stats.timeline.map((t) => t.pages_or_events));
  }, [stats]);

  // Apply client-side status filter & sort cleanly on top of server results
  const filteredAndSortedAll = useMemo(() => {
    if (!library) return [];
    let list = [...library.all_books];
    if (statusFilter !== "all") {
      list = list.filter((b) => getBookStatus(b) === statusFilter);
    }
    if (lengthFilter !== "all") {
      list = list.filter((b) => {
        const mins = b.estimated_minutes || 0;
        if (lengthFilter === "very_short") return mins <= 2;
        if (lengthFilter === "short") return mins >= 3 && mins <= 4;
        return mins >= 5;
      });
    }
    if (sortBy === "easiest") {
      list.sort(
        (a, b) =>
          (DIFFICULTY_RANK[a.difficulty.toLowerCase()] ?? 6) -
          (DIFFICULTY_RANK[b.difficulty.toLowerCase()] ?? 6)
      );
    } else if (sortBy === "hardest") {
      list.sort(
        (a, b) =>
          (DIFFICULTY_RANK[b.difficulty.toLowerCase()] ?? 6) -
          (DIFFICULTY_RANK[a.difficulty.toLowerCase()] ?? 6)
      );
    } else if (sortBy === "shortest") {
      list.sort((a, b) => (a.estimated_minutes || 99) - (b.estimated_minutes || 99));
    } else if (sortBy === "recent") {
      list.sort((a, b) => b.id - a.id);
    }
    return list;
  }, [library, statusFilter, lengthFilter, sortBy]);

  const beginnerBooks = useMemo(() => {
    if (!library) return [];
    return library.all_books
      .filter((b) => b.difficulty.toLowerCase() === "beginner" || b.difficulty.toLowerCase() === "n5")
      .slice(0, 6);
  }, [library]);

  // Hero spotlight: prioritize unfinished Continue Reading story, else top Featured story
  const spotlightBook =
    library?.continue_reading[0] ?? library?.featured[0] ?? library?.all_books[0] ?? null;
  const spotlightIsContinue = Boolean(library?.continue_reading[0]);

  return (
    <AppShell>
      {/* EDITORIAL HERO SECTION */}
      <section className="mb-4 overflow-hidden rounded-2xl border border-bluejp-soft bg-gradient-to-br from-bluejp-pale/85 via-ivory to-cream p-4 shadow-layered sm:mb-7 sm:rounded-3xl sm:p-7">
        <div className="grid items-center gap-4 sm:gap-7 lg:grid-cols-12">
          <div className="space-y-3 sm:space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="pale">Tulumi Digital Library</Badge>
              <span className="font-jp text-xs font-bold text-ink-label">読書図書館</span>
            </div>

            <div>
              <h1 className="text-fluid-hero font-extrabold tracking-[-0.03em] text-ink-heading">
                Read Real Japanese, Gently Guided
              </h1>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-ink-secondary sm:mt-2 sm:text-sm">
                Curl up with graded stories and classic literature. Toggle reading hints (furigana) and translations anytime, tap any word for instant dictionary lookup, and save discoveries straight to your review deck.
              </p>
            </div>

            {/* Compact Reading Stats Strip */}
            {stats && (
              <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-warmgray bg-ivory/90 p-3 sm:grid-cols-5">
                <div>
                  <div className="text-[10px] font-bold uppercase text-ink-label">Started</div>
                  <div className="text-lg font-extrabold text-ink-heading">{stats.books_started}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-ink-label">Finished</div>
                  <div className="text-lg font-extrabold text-ink-heading">{stats.books_completed}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-ink-label">Pages</div>
                  <div className="text-lg font-extrabold text-ink-heading">{stats.total_pages_read}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-ink-label">Time</div>
                  <div className="text-lg font-extrabold text-ink-heading">
                    {formatDuration(stats.total_reading_seconds)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-ink-label">Saved Words</div>
                  <div className="text-lg font-extrabold text-ink-heading">{stats.vocab_saved_count}</div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button variant="primary" size="sm" onClick={() => setImportOpen(true)}>
                + Import Japanese Text
              </Button>
              <Link to="/vocab/learn">
                <Button variant="outline" size="sm">
                  Practice Saved Words →
                </Button>
              </Link>
              {stats && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowStatsPanel((prev) => !prev)}
                >
                  {showStatsPanel ? "Hide Reading Log" : "Reading Log & Saved Words"}
                </Button>
              )}
            </div>
          </div>

          {/* Spotlight Book Card (Continue Reading OR Featured) */}
          <div className="lg:col-span-5">
            {spotlightBook ? (
              <div className="rounded-2xl border border-bluejp-muted/80 bg-ivory p-4 shadow-subtle">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <Badge tone={spotlightIsContinue ? "champagne" : "sage"}>
                    {spotlightIsContinue ? "Continue Reading" : "Featured Story"}
                  </Badge>
                  <TulumiMascot mood="reading" stage="blooming" size={34} />
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewBook(spotlightBook)}
                  className="block w-full text-left"
                >
                  <BookCoverArtwork book={spotlightBook} size="sm" />
                </button>

                <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary line-clamp-2">
                  {spotlightBook.description}
                </p>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPreviewBook(spotlightBook)}
                  >
                    Story Details
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => openBookReader(spotlightBook)}
                  >
                    <BookOpenIcon size={14} />
                    <span>
                      {spotlightIsContinue
                        ? `Continue (Page ${(spotlightBook.progress?.current_page ?? 0) + 1}) →`
                        : "Start Reading →"}
                    </span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-warmgray bg-ivory/80 p-6 text-center">
                <TulumiMascot mood="reading" stage="blooming" size={68} />
                <p className="mt-2 text-xs font-bold text-ink-secondary">
                  Your curated bookshelf is ready.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Reading Insights & Saved Words Drawer */}
        {showStatsPanel && stats && (
          <div className="mt-6 grid gap-4 border-t border-warmgray pt-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-ink-heading">
                  Recent Reading Activity
                </h3>
                {stats.best_quiz_score != null && (
                  <Badge tone="champagne">Best Quiz: {stats.best_quiz_score}%</Badge>
                )}
              </div>
              {stats.timeline.length === 0 ? (
                <p className="text-xs text-ink-secondary">
                  Open a story and turn pages to start building your reading log.
                </p>
              ) : (
                <div className="flex h-28 items-end gap-2 pt-2">
                  {stats.timeline.slice(-10).map((item) => {
                    const pct = Math.max(
                      12,
                      Math.round((item.pages_or_events / maxTimelineCount) * 100)
                    );
                    return (
                      <div key={item.date} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-bold text-ink-label">
                          {item.pages_or_events}
                        </span>
                        <div className="flex h-16 w-full items-end rounded-lg bg-bluejp-pale/60 p-0.5">
                          <div
                            className="w-full rounded-md bg-dusty transition-all"
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-semibold text-ink-secondary">
                          {item.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-bluejp-soft bg-ivory p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-ink-heading">
                  Recently Saved Words
                </h3>
                <Link
                  to="/vocab/learn"
                  className="text-xs font-bold text-slatejp underline hover:text-ink-heading"
                >
                  Practice in Review →
                </Link>
              </div>
              {stats.recent_saved_vocab.length === 0 ? (
                <p className="text-xs text-ink-secondary">
                  Tap any Japanese word while reading to save it directly into your Vocabulary Review deck.
                </p>
              ) : (
                <ul className="space-y-2">
                  {stats.recent_saved_vocab.slice(0, 4).map((v) => (
                    <li
                      key={`${v.vocab_id}-${v.saved_at}`}
                      className="flex items-start justify-between gap-2 rounded-xl border border-bluejp-soft/80 bg-cream px-3 py-2"
                    >
                      <div>
                        <span className="font-jp text-sm font-extrabold text-ink-heading">
                          {v.word}
                        </span>
                        {v.reading && v.reading !== v.word && (
                          <span className="ml-2 font-jp text-xs font-semibold text-ink-label">
                            ({v.reading})
                          </span>
                        )}
                        <p className="text-xs text-ink-secondary line-clamp-1">{v.meaning}</p>
                      </div>
                      <Badge tone="pale">In Review</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* SEARCH, STATUS, SORT & MULTI-SELECT FILTER BAR */}
      <Card tone="ivory" className="mb-8 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[220px] flex-1">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Japanese title, English title, author, or topic..."
              className="w-full rounded-xl border border-bluejp-muted bg-cream px-4 py-2.5 text-sm font-medium text-ink-heading placeholder:text-ink-muted focus:border-slatejp focus:outline-none focus:ring-2 focus:ring-slatejp/20"
            />
          </div>

          <select
            aria-label="Filter by reading status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-xl border border-bluejp-muted bg-cream px-3 py-2.5 text-xs font-bold text-ink-heading"
          >
            <option value="all">All Statuses</option>
            <option value="unread">Unread</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <select
            aria-label="Filter by reading length"
            value={lengthFilter}
            onChange={(e) => setLengthFilter(e.target.value as LengthFilter)}
            className="rounded-xl border border-bluejp-muted bg-cream px-3 py-2.5 text-xs font-bold text-ink-heading"
          >
            <option value="all">All Lengths</option>
            <option value="very_short">Very Short (≤2m)</option>
            <option value="short">Short (3–4m)</option>
            <option value="medium">Medium+ (5m+)</option>
          </select>

          <select
            aria-label="Sort stories"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="rounded-xl border border-bluejp-muted bg-cream px-3 py-2.5 text-xs font-bold text-ink-heading"
          >
            <option value="default">Sort: Recommended</option>
            <option value="easiest">Difficulty: Easy → Hard</option>
            <option value="hardest">Difficulty: Hard → Easy</option>
            <option value="shortest">Shortest Read First</option>
            <option value="recent">Recently Added</option>
          </select>

          {filtersActive && (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Reset Filters
            </Button>
          )}
        </div>

        {/* Difficulty & Genre Multi-Select Pills */}
        <div className="grid gap-3.5 border-t border-warmgray/75 pt-3.5 md:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
              Difficulty &amp; JLPT Level
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDifficulties([])}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                  selectedDifficulties.length === 0
                    ? "border-slatejp bg-dusty text-ink-heading shadow-xs"
                    : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale"
                }`}
              >
                All Levels
              </button>
              {DIFFICULTY_OPTIONS.map((opt) => {
                const active = selectedDifficulties.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDifficulty(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      active
                        ? "border-slatejp bg-bluejp-pale text-ink-heading shadow-xs"
                        : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
              Genre
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedGenres([])}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                  selectedGenres.length === 0
                    ? "border-slatejp bg-dusty text-ink-heading shadow-xs"
                    : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale"
                }`}
              >
                All Genres
              </button>
              {GENRE_OPTIONS.map((opt) => {
                const active = selectedGenres.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleGenre(opt.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      active
                        ? "border-champagne-border bg-champagne-soft text-ink-heading shadow-xs"
                        : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

      {/* BOOKSHELVES */}
      {loading ? (
        <LoadingState message="Arranging your Japanese bookshelf..." />
      ) : error ? (
        <Card tone="tulip" className="p-6 text-sm font-bold text-tulip-deep">
          {error}
        </Card>
      ) : !library || filteredAndSortedAll.length === 0 ? (
        <EmptyState
          title="No stories match your current filters"
          description="Try clearing a difficulty, genre, or status filter — or import your own Japanese reading passage."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={clearFilters}>
                Show All Stories
              </Button>
              <Button variant="primary" onClick={() => setImportOpen(true)}>
                + Import Text
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-10">
          {!filtersActive && library.continue_reading.length > 0 && (
            <section>
              <SectionHeader
                title="Continue Reading"
                subtitle="Pick up right where you left off"
              />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {library.continue_reading.map((book) => (
                  <BookshelfCard
                    key={`continue-${book.slug}`}
                    book={book}
                    onOpenDetails={setPreviewBook}
                    onStartReading={openBookReader}
                  />
                ))}
              </div>
            </section>
          )}

          {!filtersActive && library.recommended.length > 0 && (
            <section>
              <SectionHeader
                title={`Recommended for You (${
                  library.user_target_jlpt >= 6 ? "Beginner" : `N${library.user_target_jlpt}`
                })`}
                subtitle="Matched to your current Japanese reading level"
              />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {library.recommended.slice(0, 6).map((book) => (
                  <BookshelfCard
                    key={`rec-${book.slug}`}
                    book={book}
                    showRecommendation
                    onOpenDetails={setPreviewBook}
                    onStartReading={openBookReader}
                  />
                ))}
              </div>
            </section>
          )}

          {!filtersActive && beginnerBooks.length > 0 && (
            <section>
              <SectionHeader
                title="Beginner & N5 Stories"
                subtitle="Approachable stories with clear sentence patterns and reading support"
              />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {beginnerBooks.map((book) => (
                  <BookshelfCard
                    key={`beg-${book.slug}`}
                    book={book}
                    onOpenDetails={setPreviewBook}
                    onStartReading={openBookReader}
                  />
                ))}
              </div>
            </section>
          )}

          {!filtersActive && library.featured.length > 0 && (
            <section>
              <SectionHeader
                title="Featured Collection"
                subtitle="Curated Japanese stories and literary classics"
              />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {library.featured.slice(0, 6).map((book) => (
                  <BookshelfCard
                    key={`feat-${book.slug}`}
                    book={book}
                    onOpenDetails={setPreviewBook}
                    onStartReading={openBookReader}
                  />
                ))}
              </div>
            </section>
          )}

          {!filtersActive && library.completed.length > 0 && (
            <section>
              <SectionHeader
                title="Completed Stories"
                subtitle="Stories you have finished — revisit anytime for effortless review"
              />
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {library.completed.map((book) => (
                  <BookshelfCard
                    key={`done-${book.slug}`}
                    book={book}
                    onOpenDetails={setPreviewBook}
                    onStartReading={openBookReader}
                  />
                ))}
              </div>
            </section>
          )}

          <section>
            <SectionHeader
              title={
                filtersActive
                  ? `Matching Stories (${filteredAndSortedAll.length})`
                  : `Complete Bookshelf (${filteredAndSortedAll.length})`
              }
              subtitle={
                filtersActive
                  ? "Filtered by your selected search, level, genre, and reading status"
                  : "Browse the entire Tulumi Japanese reading collection"
              }
            />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredAndSortedAll.map((book) => (
                <BookshelfCard
                  key={`all-${book.slug}`}
                  book={book}
                  onOpenDetails={setPreviewBook}
                  onStartReading={openBookReader}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Story Details Editorial Modal */}
      {previewBook && (
        <StoryDetailsModal
          book={previewBook}
          onClose={() => setPreviewBook(null)}
          onStartReading={openBookReader}
        />
      )}

      {/* Import Reading Text Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slatejp/40 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Import Reading Text"
        >
          <Card tone="ivory" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-ink-heading">
                  Import Japanese Reading Text
                </h2>
                <p className="mt-1 text-xs text-ink-secondary">
                  Paste plain Japanese text or HTML (including &lt;ruby&gt; furigana) to read with instant word lookup and review saving.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setImportOpen(false)}
                aria-label="Close import dialog"
                className="inline-flex items-center gap-1"
              >
                <CloseIcon className="h-3.5 w-3.5" />
                Close
              </Button>
            </div>

            <form onSubmit={handleImportSubmit} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-label">
                    Japanese Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder="e.g. 私の一日"
                    className="w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-sm text-ink-heading"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-label">
                    English Title (Optional)
                  </label>
                  <input
                    type="text"
                    value={importEnTitle}
                    onChange={(e) => setImportEnTitle(e.target.value)}
                    placeholder="e.g. My Day"
                    className="w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-sm text-ink-heading"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-label">Author</label>
                  <input
                    type="text"
                    value={importAuthor}
                    onChange={(e) => setImportAuthor(e.target.value)}
                    className="w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-sm text-ink-heading"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-label">Difficulty</label>
                  <select
                    value={importDifficulty}
                    onChange={(e) => setImportDifficulty(e.target.value)}
                    className="w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-sm text-ink-heading"
                  >
                    {DIFFICULTY_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink-label">Genre</label>
                  <select
                    value={importGenre}
                    onChange={(e) => setImportGenre(e.target.value)}
                    className="w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-sm text-ink-heading"
                  >
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2">
                {(["plain_text", "html"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setImportFormat(fmt)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                      importFormat === fmt
                        ? "border-slatejp bg-dusty text-ink-heading"
                        : "border-bluejp-soft bg-cream text-ink-secondary"
                    }`}
                  >
                    {fmt === "plain_text" ? "Plain Japanese Text" : "HTML / Ruby Markup"}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-ink-label">
                  Reading Passage *
                </label>
                <textarea
                  required
                  rows={7}
                  value={importContent}
                  onChange={(e) => setImportContent(e.target.value)}
                  placeholder="Paste Japanese paragraphs here..."
                  className="w-full rounded-xl border border-bluejp-muted bg-cream p-3 font-jp text-sm text-ink-heading"
                />
              </div>

              {importError && (
                <p className="text-xs font-bold text-tulip-deep">{importError}</p>
              )}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={importing}>
                  {importing ? "Importing..." : "Import & Open Book →"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
