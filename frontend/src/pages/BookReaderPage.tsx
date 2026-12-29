import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  type ClickableToken,
  type ReaderFontSize,
  type ReaderMode,
  type ReaderParagraph,
  type ReadingBookmark,
  type ReadingBookDetail,
  type ReadingPreferences,
  type RubySegment,
  type SubmitReadingQuizResponse,
  type TranslationMode,
  type WordLookupResponse,
  createReadingBookmark,
  deleteReadingBookmark,
  fetchReadingBook,
  lookupReadingWord,
  saveReadingVocab,
  submitReadingQuiz,
  updateBookProgress,
  updateReadingPreferences,
} from "../api/reading";
import { TulumiMark } from "../components/brand/TulumiBrand";
import {
  BookmarkIcon,
  CheckIcon,
  CloseIcon,
  PlayIcon,
  VolumeIcon,
} from "../components/ui/TulumiIcons";
import {
  Badge,
  Button,
  Card,
  LoadingState,
} from "../components/ui/Primitives";

function hasKanji(text: string): boolean {
  return /[\u4e00-\u9faf\u3005]/.test(text);
}

interface AlignedSpan {
  surface: string;
  reading: string | null;
}

/**
 * Align verified source <ruby> reading_segments to each token span so ruby
 * appears cleanly above kanji without breaking word-tap boundaries.
 */
function buildTokenRubySpans(
  paragraph: ReaderParagraph
): Map<number, AlignedSpan[]> {
  const result = new Map<number, AlignedSpan[]>();
  const tokens = paragraph.tokens;
  const segments: RubySegment[] = paragraph.reading_segments;
  if (!tokens.length || !segments.length) return result;

  // Build per-character reading ranges from segments
  const segRanges: Array<{ start: number; end: number; reading: string | null }> = [];
  let cursor = 0;
  for (const seg of segments) {
    const start = cursor;
    const end = cursor + seg.surface.length;
    segRanges.push({ start, end, reading: seg.reading });
    cursor = end;
  }

  // Only perform exact alignment if concatenated surfaces match paragraph length
  if (cursor !== paragraph.japanese.length) {
    return result;
  }

  let tokStart = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    const tokEnd = tokStart + tok.surface.length;
    const spans: AlignedSpan[] = [];

    for (const seg of segRanges) {
      const ovStart = Math.max(tokStart, seg.start);
      const ovEnd = Math.min(tokEnd, seg.end);
      if (ovStart < ovEnd) {
        const slice = paragraph.japanese.slice(ovStart, ovEnd);
        // Attach reading only when segment lies cleanly inside or matches full slice
        const reading =
          seg.reading && ovStart === seg.start && ovEnd === seg.end
            ? seg.reading
            : null;
        spans.push({ surface: slice, reading });
      }
    }

    if (spans.length > 0) {
      result.set(i, spans);
    }
    tokStart = tokEnd;
  }

  return result;
}

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

import { playTulumiJapanese } from "../utils/tulumiAudio";

function speakJapaneseWord(text: string, reading?: string) {
  if (!text.trim()) return;
  void playTulumiJapanese({ text, reading, audioType: "word", rate: 0.95 });
}

type LineSpacing = "cozy" | "relaxed" | "airy";

export function BookReaderPage() {
  const { slug } = useParams<{ slug: string }>();
  const [detail, setDetail] = useState<ReadingBookDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [chapterIdx, setChapterIdx] = useState(0);
  const [pageIdx, setPageIdx] = useState(0);
  const [resumeBanner, setResumeBanner] = useState<{
    chapter: number;
    page: number;
  } | null>(null);

  const [prefs, setPrefs] = useState<ReadingPreferences>({
    furigana_enabled: true,
    translation_mode: "below",
    reader_mode: "paginated",
    font_size: "md",
    show_romaji_in_lookup: false,
  });

  const [lineSpacing, setLineSpacing] = useState<LineSpacing>(() => {
    const saved = localStorage.getItem("tulumi_reader_spacing");
    return saved === "cozy" || saved === "airy" ? saved : "relaxed";
  });
  const [controlsOpen, setControlsOpen] = useState(true);

  function updateLineSpacing(next: LineSpacing) {
    setLineSpacing(next);
    localStorage.setItem("tulumi_reader_spacing", next);
  }

  // Lookup drawer state
  const [selectedTokenKey, setSelectedTokenKey] = useState<string | null>(null);
  const [lookupData, setLookupData] = useState<WordLookupResponse | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [savingWord, setSavingWord] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [savedWords, setSavedWords] = useState<Set<string>>(new Set());

  // Bookmarks drawer state
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [bookmarkNote, setBookmarkNote] = useState("");
  const [bookmarkFeedback, setBookmarkFeedback] = useState<string | null>(null);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);

  // Quiz state
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [quizResult, setQuizResult] = useState<SubmitReadingQuizResponse | null>(
    null
  );
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  // Completion feedback
  const [markingComplete, setMarkingComplete] = useState(false);

  // Active reading time tracker (seconds accumulated since last progress sync)
  const lastSyncRef = useRef<number>(Date.now());

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);

    fetchReadingBook(slug)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setPrefs(res.preferences);
        setActiveAudioUrl(res.audio_url ?? null);

        // Collect already saved words from tokens
        const initialSaved = new Set<string>();
        res.chapters.forEach((ch) =>
          ch.pages.forEach((pg) =>
            pg.paragraphs.forEach((para) =>
              para.tokens.forEach((tok) => {
                if (tok.is_saved) {
                  initialSaved.add(tok.dictionary_form || tok.surface);
                  initialSaved.add(tok.surface);
                }
              })
            )
          )
        );
        setSavedWords(initialSaved);

        const prog = res.book.progress;
        if (prog && (prog.current_chapter > 0 || prog.current_page > 0) && !prog.completed) {
          setChapterIdx(prog.current_chapter);
          setPageIdx(prog.current_page);
          setResumeBanner({
            chapter: prog.current_chapter,
            page: prog.current_page,
          });
        } else {
          setChapterIdx(0);
          setPageIdx(0);
        }
        lastSyncRef.current = Date.now();
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load book");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const chapters = detail?.chapters ?? [];
  const currentChapter = chapters[chapterIdx] ?? chapters[0];
  const currentPages = currentChapter?.pages ?? [];
  const currentPage = currentPages[pageIdx] ?? currentPages[0];

  // Global flattened page index across chapters for progress display
  const totalGlobalPages = useMemo(() => {
    const total = chapters.reduce((acc, ch) => acc + ch.pages.length, 0);
    return Math.max(1, total);
  }, [chapters]);

  const currentGlobalPageNumber = useMemo(() => {
    let count = 0;
    for (let c = 0; c < chapters.length; c += 1) {
      if (c < chapterIdx) {
        count += chapters[c].pages.length;
      } else if (c === chapterIdx) {
        count += pageIdx + 1;
        break;
      }
    }
    return Math.max(1, count);
  }, [chapters, chapterIdx, pageIdx]);

  const syncProgress = useCallback(
    async (
      nextChap: number,
      nextPage: number,
      globalPageCount: number,
      markCompleted = false
    ) => {
      if (!slug || !detail || detail.book.is_external_only) return;
      const now = Date.now();
      const elapsedSeconds = Math.min(
        600,
        Math.max(1, Math.round((now - lastSyncRef.current) / 1000))
      );
      lastSyncRef.current = now;

      try {
        const updated = await updateBookProgress(slug, {
          current_chapter: nextChap,
          current_page: nextPage,
          pages_completed: globalPageCount,
          elapsed_seconds: elapsedSeconds,
          mark_completed: markCompleted,
        });
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                book: { ...prev.book, progress: updated },
              }
            : prev
        );
      } catch {
        // Non-blocking background progress sync
      }
    },
    [slug, detail]
  );

  async function updatePref(patch: Partial<ReadingPreferences>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      const persisted = await updateReadingPreferences(patch);
      setPrefs(persisted);
    } catch {
      // Keep local optimistic preference if offline
    }
  }

  function goToLocation(nextChap: number, nextPage: number) {
    setChapterIdx(nextChap);
    setPageIdx(nextPage);
    setResumeBanner(null);

    let g = 0;
    for (let c = 0; c < chapters.length; c += 1) {
      if (c < nextChap) g += chapters[c].pages.length;
      else if (c === nextChap) {
        g += nextPage + 1;
        break;
      }
    }
    syncProgress(nextChap, nextPage, Math.max(1, g), false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handlePrevPage() {
    if (pageIdx > 0) {
      goToLocation(chapterIdx, pageIdx - 1);
    } else if (chapterIdx > 0) {
      const prevPages = chapters[chapterIdx - 1].pages;
      goToLocation(chapterIdx - 1, Math.max(0, prevPages.length - 1));
    }
  }

  function handleNextPage() {
    if (pageIdx + 1 < currentPages.length) {
      goToLocation(chapterIdx, pageIdx + 1);
    } else if (chapterIdx + 1 < chapters.length) {
      goToLocation(chapterIdx + 1, 0);
    }
  }

  const isFirstPage = chapterIdx === 0 && pageIdx === 0;
  const isLastPage =
    chapters.length > 0 &&
    chapterIdx === chapters.length - 1 &&
    pageIdx >= currentPages.length - 1;

  async function handleTokenClick(
    token: ClickableToken,
    paragraphText: string,
    tokenKey: string
  ) {
    if (!token.is_word) return;
    setSelectedTokenKey(tokenKey);
    setLookupLoading(true);
    setLookupError(null);
    setSaveMessage(null);
    try {
      const res = await lookupReadingWord({
        word: token.surface,
        dictionary_form: token.dictionary_form,
        sentence: paragraphText,
      });
      setLookupData(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : "Lookup failed");
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleSaveVocab(match?: {
    vocab_id: number | null;
    word: string;
    reading: string;
    meaning: string;
    part_of_speech: string;
  }) {
    if (!detail || !lookupData) return;
    const targetWord = match?.word || lookupData.dictionary_form || lookupData.query;
    setSavingWord(true);
    setSaveMessage(null);
    try {
      const res = await saveReadingVocab({
        book_id: detail.book.id,
        vocab_id: match?.vocab_id ?? undefined,
        word: targetWord,
        reading: match?.reading ?? "",
        meaning: match?.meaning ?? "Vocabulary saved from reading",
        part_of_speech: match?.part_of_speech ?? "noun",
        context_sentence: lookupData.context_sentence,
      });
      setSaveMessage(res.message);
      setSavedWords((prev) => {
        const next = new Set(prev);
        next.add(lookupData.query);
        next.add(res.word);
        return next;
      });
      setLookupData((prev) =>
        prev
          ? {
              ...prev,
              matches: prev.matches.map((m) =>
                m.word === targetWord ? { ...m, already_saved: true, vocab_id: res.vocab_id } : m
              ),
            }
          : prev
      );
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : "Could not save vocabulary");
    } finally {
      setSavingWord(false);
    }
  }

  async function handleAddBookmark(paragraphIndex?: number, excerpt = "") {
    if (!slug) return;
    const noteText =
      bookmarkNote.trim() ||
      `Chapter ${chapterIdx + 1}, Page ${pageIdx + 1}`;
    try {
      const created = await createReadingBookmark(slug, {
        chapter_index: chapterIdx,
        page_index: pageIdx,
        paragraph_index: paragraphIndex ?? null,
        note: noteText,
        excerpt: excerpt.slice(0, 120),
      });
      setDetail((prev) =>
        prev ? { ...prev, bookmarks: [created, ...prev.bookmarks] } : prev
      );
      setBookmarkNote("");
      setBookmarkFeedback("Bookmark saved!");
      window.setTimeout(() => setBookmarkFeedback(null), 2200);
    } catch {
      setBookmarkFeedback("Could not save bookmark.");
    }
  }

  async function handleRemoveBookmark(bookmarkId: string) {
    if (!slug) return;
    try {
      await deleteReadingBookmark(slug, bookmarkId);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              bookmarks: prev.bookmarks.filter((b) => b.id !== bookmarkId),
            }
          : prev
      );
    } catch {
      // Ignore
    }
  }

  async function handleMarkCompleted() {
    setMarkingComplete(true);
    await syncProgress(chapterIdx, pageIdx, totalGlobalPages, true);
    setMarkingComplete(false);
  }

  // Audio controls
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
  }, [playbackRate, activeAudioUrl]);

  function toggleAudioPlay(urlOverride?: string | null) {
    const targetUrl = urlOverride ?? activeAudioUrl;
    if (!targetUrl) return;
    const el = audioRef.current;
    if (!el) return;

    if (urlOverride && urlOverride !== activeAudioUrl) {
      setActiveAudioUrl(urlOverride);
      el.src = urlOverride;
      el.playbackRate = playbackRate;
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      return;
    }

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  }

  function restartAudio() {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setAudioCurrentTime(0);
    el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
  }

  async function handleQuizSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!slug) return;
    setSubmittingQuiz(true);
    try {
      const res = await submitReadingQuiz(slug, quizAnswers);
      setQuizResult(res);
      const fresh = await fetchReadingBook(slug);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              quiz_attempts: fresh.quiz_attempts,
              book: fresh.book,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quiz submission failed");
    } finally {
      setSubmittingQuiz(false);
    }
  }

  const fontSizeCls: Record<ReaderFontSize, string> = {
    sm: "text-base",
    md: "text-[1.15rem]",
    lg: "text-xl",
    xl: "text-2xl",
  };

  const lineSpacingCls: Record<LineSpacing, string> = {
    cozy: "leading-[2.15]",
    relaxed: "leading-[2.45]",
    airy: "leading-[2.85]",
  };

  function renderParagraph(
    para: ReaderParagraph,
    chIdx: number,
    pgIdx: number,
    pIdx: number
  ) {
    const alignedSpans = buildTokenRubySpans(para);
    const hasTranslation = Boolean(para.english && para.english.trim());
    const showSideBySide =
      prefs.translation_mode === "side_by_side" &&
      detail?.book.has_translation &&
      hasTranslation;
    const showBelow =
      prefs.translation_mode === "below" &&
      detail?.book.has_translation &&
      hasTranslation;

    const japaneseBlock = (
      <div
        className={`font-jp tracking-[0.02em] text-ink-heading ${fontSizeCls[prefs.font_size]} ${lineSpacingCls[lineSpacing]}`}
      >
        {para.tokens.length > 0 ? (
          para.tokens.map((tok, tIdx) => {
            const key = `${chIdx}-${pgIdx}-${pIdx}-${tIdx}`;
            const isSelected = selectedTokenKey === key;
            const normWord = tok.dictionary_form || tok.surface;
            const isSaved = tok.is_saved || savedWords.has(normWord) || savedWords.has(tok.surface);
            const spans = alignedSpans.get(tIdx);

            const content = (() => {
              if (!prefs.furigana_enabled) {
                return tok.surface;
              }
              if (spans && spans.some((s) => s.reading)) {
                return spans.map((sp, spIdx) =>
                  sp.reading && hasKanji(sp.surface) ? (
                    <ruby key={spIdx} className="ruby-align-center">
                      {sp.surface}
                      <rt className="select-none text-[0.55em] font-semibold text-slatejp">
                        {sp.reading}
                      </rt>
                    </ruby>
                  ) : (
                    <Fragment key={spIdx}>{sp.surface}</Fragment>
                  )
                );
              }
              if (tok.reading && tok.reading !== tok.surface && hasKanji(tok.surface)) {
                return (
                  <ruby>
                    {tok.surface}
                    <rt className="select-none text-[0.55em] font-semibold text-slatejp">
                      {tok.reading}
                    </rt>
                  </ruby>
                );
              }
              return tok.surface;
            })();

            if (!tok.is_word) {
              return (
                <span key={key} className="text-ink-heading">
                  {tok.surface}
                </span>
              );
            }

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTokenClick(tok, para.japanese, key)}
                title="Tap to look up word & save to SRS"
                className={`inline cursor-pointer rounded-md px-0.5 transition duration-150 ${
                  isSelected
                    ? "bg-dusty text-ink-heading ring-1 ring-slatejp"
                    : isSaved
                    ? "underline decoration-champagne-border decoration-2 underline-offset-4 hover:bg-bluejp-pale"
                    : "hover:bg-bluejp-pale"
                }`}
              >
                {content}
              </button>
            );
          })
        ) : (
          <span>{para.japanese}</span>
        )}
      </div>
    );

    return (
      <article
        key={`${chIdx}-${pgIdx}-${pIdx}`}
        className="group relative border-b border-warmgray/65 py-6 first:pt-1 last:border-b-0 last:pb-1"
      >
        {/* Subtle paragraph micro-controls (quiet until hover/focus) */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold tracking-wider text-ink-muted/80">
            ¶ {pIdx + 1}
          </span>
          <div className="flex items-center gap-1.5 opacity-80 transition group-hover:opacity-100">
            {para.audio_url && (
              <Button
                variant="subtle"
                size="sm"
                onClick={() => toggleAudioPlay(para.audio_url)}
                className="inline-flex items-center gap-1"
              >
                <VolumeIcon className="h-3.5 w-3.5" />
                Listen
              </Button>
            )}
            <button
              type="button"
              onClick={() => handleAddBookmark(pIdx, para.japanese)}
              title="Bookmark this passage"
              className="inline-flex items-center gap-1 rounded-lg border border-warmgray bg-cream/80 px-2 py-1 text-[11px] font-bold text-ink-label transition hover:border-bluejp-muted hover:bg-bluejp-pale hover:text-ink-heading"
            >
              <BookmarkIcon className="h-3 w-3" />
              <span className="hidden sm:inline">Bookmark</span>
            </button>
          </div>
        </div>

        {showSideBySide ? (
          <div className="grid gap-6 md:grid-cols-2 md:items-start">
            <div>{japaneseBlock}</div>
            <div className="rounded-r-xl border-l-2 border-dusty-border bg-cream/65 px-4 py-3 text-sm leading-relaxed text-ink-secondary">
              <div className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                English Translation
              </div>
              {para.english}
            </div>
          </div>
        ) : (
          <>
            {japaneseBlock}
            {showBelow && (
              <div className="mt-3.5 rounded-r-xl border-l-2 border-dusty-border bg-cream/65 px-4 py-2.5 text-sm leading-relaxed text-ink-secondary">
                {para.english}
              </div>
            )}
          </>
        )}
      </article>
    );
  }

  const progressPct =
    detail?.book.progress?.completed
      ? 100
      : detail?.book.progress?.percent_completed ??
        Math.round((currentGlobalPageNumber / totalGlobalPages) * 100);

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Minimal Distraction-Free Sticky Literary Header */}
      <header className="sticky top-0 z-30 border-b border-warmgray bg-ivory/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              to="/reading"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-bluejp-soft bg-cream px-3 py-1.5 text-xs font-bold text-ink-heading transition hover:bg-bluejp-pale"
            >
              ← Library
            </Link>
            <TulumiMark size={24} />
            {detail && (
              <div className="min-w-0">
                <div className="truncate font-jp text-sm font-extrabold text-ink-heading">
                  {detail.book.title}
                </div>
                <div className="hidden truncate text-[11px] font-semibold text-ink-secondary sm:block">
                  {detail.book.english_title ? `${detail.book.english_title} · ` : ""}
                  Page {currentGlobalPageNumber} of {totalGlobalPages} ({progressPct}%)
                </div>
              </div>
            )}
          </div>

          {detail && (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Button
                variant={controlsOpen ? "secondary" : "outline"}
                size="sm"
                onClick={() => setControlsOpen((v) => !v)}
              >
                Display
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBookmarksOpen((prev) => !prev)}
                className="inline-flex items-center gap-1"
              >
                <BookmarkIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Bookmarks</span> ({detail.bookmarks.length})
              </Button>
              {detail.quiz.length > 0 && (
                <Button
                  variant="champagne"
                  size="sm"
                  onClick={() => setQuizOpen((prev) => !prev)}
                >
                  {quizOpen ? "Hide Quiz" : `Quiz (${detail.quiz.length}Q)`}
                </Button>
              )}
            </div>
          )}
        </div>
        {/* Subtle reading progress hairline */}
        <div className="h-1 w-full bg-cream">
          <div
            className="h-full bg-dusty transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      {loading ? (
        <LoadingState message="Opening Japanese reader..." />
      ) : error || !detail ? (
        <Card tone="peach" className="mx-auto max-w-xl p-6">
          <p className="text-sm font-bold text-ink-heading">
            {error || "Book could not be loaded."}
          </p>
          <div className="mt-4">
            <Link to="/reading">
              <Button variant="secondary" size="sm">
                ← Back to Reading Library
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Editorial Book Title Strip */}
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-warmgray pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="pale">{detail.book.difficulty.toUpperCase()}</Badge>
                <Badge tone="neutral">{detail.book.genre.replace("_", " ")}</Badge>
                {detail.book.progress?.completed && (
                  <Badge tone="sage">
                    <span className="inline-flex items-center gap-1">
                      <CheckIcon className="h-3 w-3" />
                      Completed
                    </span>
                  </Badge>
                )}
              </div>
              <h1 className="mt-2 font-jp text-2xl font-extrabold text-ink-heading sm:text-3xl">
                {detail.book.title}
              </h1>
              {detail.book.english_title && (
                <p className="mt-0.5 text-sm font-semibold text-ink-secondary">
                  {detail.book.english_title} · {detail.book.author}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  handleAddBookmark(undefined, currentPage?.paragraphs[0]?.japanese ?? "")
                }
                className="inline-flex items-center gap-1.5"
              >
                <BookmarkIcon className="h-3.5 w-3.5" />
                Bookmark Page
              </Button>
              {!detail.book.progress?.completed ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={markingComplete}
                  onClick={handleMarkCompleted}
                  className="inline-flex items-center gap-1.5"
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                  {markingComplete ? "Saving..." : "Mark Completed"}
                </Button>
              ) : (
                <Badge tone="sage" className="px-3 py-1.5 text-xs">
                  <span className="inline-flex items-center gap-1">
                    <CheckIcon className="h-3.5 w-3.5" />
                    Book Completed
                  </span>
                </Badge>
              )}
            </div>
          </div>

          {bookmarkFeedback && (
            <div className="rounded-xl border border-sage-border bg-sage px-4 py-2 text-xs font-bold text-ink-heading">
              {bookmarkFeedback}
            </div>
          )}

          {resumeBanner && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-champagne-border bg-champagne-soft px-4 py-2.5 text-xs font-bold text-ink-heading">
              <span>
                Resumed from your last reading position (Chapter{" "}
                {resumeBanner.chapter + 1}, Page {resumeBanner.page + 1}).
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToLocation(0, 0)}
                >
                  Start from Page 1
                </Button>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => setResumeBanner(null)}
                >
                  Dismiss
                </Button>
              </div>
            </div>
          )}

          {/* Collapsible Reader Display Controls & Audio Player */}
          {controlsOpen && (
          <Card tone="ivory" className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Typography & Study Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Furigana toggle */}
                <button
                  type="button"
                  aria-pressed={prefs.furigana_enabled}
                  onClick={() =>
                    updatePref({ furigana_enabled: !prefs.furigana_enabled })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    prefs.furigana_enabled
                      ? "border-slatejp bg-dusty text-ink-heading"
                      : "border-bluejp-soft bg-ivory text-ink-secondary"
                  }`}
                >
                  Furigana: {prefs.furigana_enabled ? "ON" : "OFF"}
                </button>

                {/* Translation mode */}
                {detail.book.has_translation ? (
                  <div className="inline-flex overflow-hidden rounded-xl border border-bluejp-muted bg-ivory">
                    {(
                      [
                        { id: "below", label: "EN Below" },
                        { id: "side_by_side", label: "Side-by-Side" },
                        { id: "jp_only", label: "JP Only" },
                      ] as Array<{ id: TranslationMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updatePref({ translation_mode: m.id })}
                        className={`px-2.5 py-1.5 text-xs font-bold transition ${
                          prefs.translation_mode === m.id
                            ? "bg-dusty text-ink-heading"
                            : "text-ink-secondary hover:bg-bluejp-pale"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="rounded-xl border border-bluejp-soft bg-ivory px-3 py-1.5 text-xs font-semibold text-ink-label">
                    Original Japanese only (no verified EN translation)
                  </span>
                )}

                {/* Reader mode: Paginated vs Scroll */}
                <div className="inline-flex overflow-hidden rounded-xl border border-bluejp-muted bg-ivory">
                  {(
                    [
                      { id: "paginated", label: "Paginated" },
                      { id: "scroll", label: "Scroll All" },
                    ] as Array<{ id: ReaderMode; label: string }>
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updatePref({ reader_mode: mode.id })}
                      className={`px-2.5 py-1.5 text-xs font-bold transition ${
                        prefs.reader_mode === mode.id
                          ? "bg-dusty text-ink-heading"
                          : "text-ink-secondary hover:bg-bluejp-pale"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {/* Font size */}
                <div className="inline-flex overflow-hidden rounded-xl border border-bluejp-muted bg-cream">
                  {(["sm", "md", "lg", "xl"] as ReaderFontSize[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => updatePref({ font_size: sz })}
                      className={`px-2.5 py-1.5 text-xs font-bold uppercase transition ${
                        prefs.font_size === sz
                          ? "bg-dusty text-ink-heading"
                          : "text-ink-secondary hover:bg-bluejp-pale"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>

                {/* Line Spacing */}
                <div className="inline-flex overflow-hidden rounded-xl border border-bluejp-muted bg-cream">
                  {(
                    [
                      { id: "cozy", label: "Cozy" },
                      { id: "relaxed", label: "Relaxed" },
                      { id: "airy", label: "Airy" },
                    ] as Array<{ id: LineSpacing; label: string }>
                  ).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => updateLineSpacing(sp.id)}
                      className={`px-2.5 py-1.5 text-xs font-bold transition ${
                        lineSpacing === sp.id
                          ? "bg-bluejp-pale text-ink-heading"
                          : "text-ink-secondary hover:bg-bluejp-pale/60"
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>

                {/* Romaji in lookup */}
                <button
                  type="button"
                  onClick={() =>
                    updatePref({
                      show_romaji_in_lookup: !prefs.show_romaji_in_lookup,
                    })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    prefs.show_romaji_in_lookup
                      ? "border-champagne-border bg-champagne-soft text-ink-heading"
                      : "border-bluejp-soft bg-ivory text-ink-secondary"
                  }`}
                >
                  Romaji Lookup: {prefs.show_romaji_in_lookup ? "ON" : "OFF"}
                </button>
              </div>

              {/* Audio Player or Clear Notice */}
              <div className="flex flex-wrap items-center gap-2">
                {detail.book.has_audio && activeAudioUrl ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-bluejp-muted bg-ivory px-3 py-1.5">
                    <audio
                      ref={audioRef}
                      src={activeAudioUrl}
                      onTimeUpdate={(e) =>
                        setAudioCurrentTime(e.currentTarget.currentTime)
                      }
                      onLoadedMetadata={(e) =>
                        setAudioDuration(e.currentTarget.duration || 0)
                      }
                      onEnded={() => setIsPlaying(false)}
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => toggleAudioPlay()}
                      className="inline-flex items-center gap-1.5"
                    >
                      {isPlaying ? (
                        <>
                          <VolumeIcon className="h-3.5 w-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <PlayIcon className="h-3.5 w-3.5" />
                          Play Audio
                        </>
                      )}
                    </Button>
                    <Button size="sm" variant="subtle" onClick={restartAudio}>
                      Restart
                    </Button>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, audioDuration)}
                      value={audioCurrentTime}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAudioCurrentTime(val);
                        if (audioRef.current) audioRef.current.currentTime = val;
                      }}
                      className="w-24 accent-[#34495E]"
                      aria-label="Audio progress"
                    />
                    <span className="text-[11px] font-bold text-ink-label">
                      {formatTime(audioCurrentTime)} / {formatTime(audioDuration)}
                    </span>
                    <div className="inline-flex overflow-hidden rounded-lg border border-bluejp-soft bg-cream">
                      {[0.75, 1, 1.25].map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => setPlaybackRate(rate)}
                          className={`px-2 py-0.5 text-[11px] font-bold ${
                            playbackRate === rate
                              ? "bg-dusty text-ink-heading"
                              : "text-ink-secondary hover:bg-bluejp-pale"
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-bluejp-soft bg-ivory px-3 py-1.5 text-xs font-semibold text-ink-label">
                    Audio unavailable for this text edition
                  </div>
                )}
              </div>
            </div>

            {/* Chapter Selector when multiple chapters exist */}
            {chapters.length > 1 && (
              <div className="no-scrollbar -mx-1 mt-3 flex items-center gap-1.5 overflow-x-auto border-t border-warmgray px-1 pt-3 sm:flex-wrap sm:overflow-visible">
                <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider text-ink-label">
                  Ch:
                </span>
                {chapters.map((ch, idx) => (
                  <button
                    key={ch.chapter_index}
                    type="button"
                    onClick={() => goToLocation(idx, 0)}
                    className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-xl border px-3 py-1 text-xs font-bold transition ${
                      idx === chapterIdx
                        ? "border-greenjp-border bg-greenjp-soft text-greenjp-deep"
                        : "border-bluejp-soft bg-ivory text-ink-secondary hover:bg-bluejp-pale"
                    }`}
                  >
                    {ch.title || `Chapter ${idx + 1}`}
                  </button>
                ))}
              </div>
            )}
          </Card>
          )}

          {/* Bookmarks Drawer */}
          {bookmarksOpen && (
            <Card tone="champagne" className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-ink-heading">
                  Your Bookmarks
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={bookmarkNote}
                    onChange={(e) => setBookmarkNote(e.target.value)}
                    placeholder="Optional note for bookmark..."
                    className="rounded-xl border border-champagne-border bg-ivory px-3 py-1.5 text-xs text-ink-heading focus:outline-none"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      handleAddBookmark(
                        undefined,
                        currentPage?.paragraphs[0]?.japanese ?? ""
                      )
                    }
                  >
                    Save Bookmark Here
                  </Button>
                </div>
              </div>

              {detail.bookmarks.length === 0 ? (
                <p className="mt-3 text-xs text-ink-secondary">
                  No bookmarks saved yet. Click Bookmark on any page or paragraph to jump back later.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {detail.bookmarks.map((bm: ReadingBookmark) => (
                    <div
                      key={bm.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-champagne-border bg-ivory p-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          goToLocation(bm.chapter_index, bm.page_index)
                        }
                        className="text-left"
                      >
                        <div className="text-xs font-extrabold text-ink-heading">
                          {bm.note || `Page ${bm.page_index + 1}`}
                        </div>
                        <div className="text-[11px] font-semibold text-ink-label">
                          Chapter {bm.chapter_index + 1} · Page{" "}
                          {bm.page_index + 1}
                        </div>
                        {bm.excerpt && (
                          <div className="mt-1 font-jp text-xs text-ink-secondary line-clamp-1">
                            {bm.excerpt}
                          </div>
                        )}
                      </button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Remove bookmark"
                        onClick={() => handleRemoveBookmark(bm.id)}
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Main Reader + Interactive Word Lookup Layout */}
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Reading Canvas */}
            <div className="space-y-4 lg:col-span-8">
              <div className="rounded-2xl border border-bluejp-soft bg-bluejp-pale/60 px-4 py-2.5 text-xs font-semibold text-ink-heading">
                Tip: Tap any Japanese word below to see its reading, English meaning, and kanji breakdown — and save it to your personal Vocabulary review with one click.
              </div>

              {prefs.reader_mode === "paginated" ? (
                <>
                  {/* Book-Paper Reading Sheet */}
                  <div className="rounded-3xl border border-warmgray bg-ivory px-6 py-7 shadow-layered sm:px-11 sm:py-10">
                    <div className="mb-4 flex items-center justify-between border-b border-warmgray/75 pb-3 text-xs font-bold text-ink-label">
                      <span className="font-jp">{currentChapter?.title || `Chapter ${chapterIdx + 1}`}</span>
                      <span>
                        Page {currentGlobalPageNumber} / {totalGlobalPages}
                      </span>
                    </div>
                    {(currentPage?.paragraphs ?? []).map((para, pIdx) =>
                      renderParagraph(para, chapterIdx, pageIdx, pIdx)
                    )}
                  </div>

                  {/* Pagination Footer Controls */}
                  <Card tone="cream" className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <Button
                      variant="outline"
                      size="md"
                      disabled={isFirstPage}
                      onClick={handlePrevPage}
                    >
                      ← Previous Page
                    </Button>
                    <span className="text-xs font-extrabold text-ink-heading">
                      Page {currentGlobalPageNumber} / {totalGlobalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      {!isLastPage ? (
                        <Button
                          variant="primary"
                          size="md"
                          onClick={handleNextPage}
                        >
                          Next Page →
                        </Button>
                      ) : (
                        <>
                          {detail.quiz.length > 0 && (
                            <Button
                              variant="champagne"
                              size="md"
                              onClick={() => setQuizOpen(true)}
                            >
                              Take Comprehension Quiz →
                            </Button>
                          )}
                          {!detail.book.progress?.completed && (
                            <Button
                              variant="primary"
                              size="md"
                              onClick={handleMarkCompleted}
                              className="inline-flex items-center gap-1.5"
                            >
                              <CheckIcon className="h-4 w-4" />
                              Complete Book
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </Card>
                </>
              ) : (
                /* Continuous Scroll Mode */
                <div className="space-y-6">
                  {chapters.map((ch, cIdx) => (
                    <div
                      key={ch.chapter_index}
                      className="rounded-3xl border border-warmgray bg-ivory px-6 py-7 shadow-layered sm:px-11 sm:py-10"
                    >
                      <div className="mb-4 flex items-center justify-between border-b border-warmgray pb-3">
                        <h2 className="font-jp text-lg font-extrabold text-ink-heading">
                          {ch.title || `Chapter ${cIdx + 1}`}
                        </h2>
                        <Badge tone="pale">{ch.pages.length} pages</Badge>
                      </div>
                      {ch.pages.map((pg) => (
                        <div key={pg.page_index} className="mb-6 last:mb-0">
                          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-ink-label">
                            Page {pg.page_index + 1}
                          </div>
                          {pg.paragraphs.map((para, paraIdx) =>
                            renderParagraph(para, cIdx, pg.page_index, paraIdx)
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Story Vocabulary & Grammar Notes when available */}
              {(currentChapter?.vocab_notes?.length > 0 ||
                currentChapter?.grammar_notes?.length > 0) && (
                <Card tone="ivory" className="p-5">
                  <h3 className="text-sm font-extrabold text-ink-heading">
                    Study Notes from This Section
                  </h3>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    {currentChapter.vocab_notes.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                          Vocabulary Highlights
                        </div>
                        <ul className="space-y-1 text-xs text-ink-secondary">
                          {currentChapter.vocab_notes.slice(0, 12).map((note, idx) => (
                            <li key={idx} className="font-jp">
                              • {note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {currentChapter.grammar_notes.length > 0 && (
                      <div>
                        <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                          Grammar Notes
                        </div>
                        <ul className="space-y-1 text-xs text-ink-secondary">
                          {currentChapter.grammar_notes.slice(0, 8).map((note, idx) => (
                            <li key={idx} className="font-jp">
                              • {note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </Card>
              )}

              {/* Comprehension Quiz Section */}
              {quizOpen && detail.quiz.length > 0 && (
                <Card tone="pale" className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Badge tone="champagne">Pass Requirement: 75%</Badge>
                      <h2 className="mt-2 text-lg font-extrabold text-ink-heading">
                        Reading Comprehension Quiz
                      </h2>
                      <p className="text-xs text-ink-secondary">
                        Test your understanding of events, vocabulary, and sentence meaning from the text.
                      </p>
                    </div>
                    {detail.quiz_attempts.length > 0 && (
                      <div className="text-right text-xs font-bold text-ink-label">
                        Best Score:{" "}
                        {Math.max(...detail.quiz_attempts.map((a) => a.score))}%
                      </div>
                    )}
                  </div>

                  <form onSubmit={handleQuizSubmit} className="mt-5 space-y-4">
                    {detail.quiz.map((q, qIdx) => (
                      <div
                        key={qIdx}
                        className="rounded-2xl border border-bluejp-soft bg-ivory p-4"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                            Question {qIdx + 1} · {q.question_type.replace("_", " ")}
                          </span>
                        </div>
                        <p className="whitespace-pre-line font-jp text-sm font-bold text-ink-heading">
                          {q.question}
                        </p>

                        {q.options && q.options.length > 0 ? (
                          <div className="mt-3 space-y-2">
                            {q.options.map((opt) => {
                              const checked = quizAnswers[qIdx] === opt;
                              return (
                                <label
                                  key={opt}
                                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                    checked
                                      ? "border-slatejp bg-bluejp-pale text-ink-heading"
                                      : "border-bluejp-soft bg-cream text-ink-secondary hover:bg-bluejp-pale"
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    name={`quiz-q-${qIdx}`}
                                    checked={checked}
                                    onChange={() =>
                                      setQuizAnswers((prev) => ({
                                        ...prev,
                                        [qIdx]: opt,
                                      }))
                                    }
                                    className="accent-[#34495E]"
                                  />
                                  <span className="font-jp">{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={quizAnswers[qIdx] ?? ""}
                            onChange={(e) =>
                              setQuizAnswers((prev) => ({
                                ...prev,
                                [qIdx]: e.target.value,
                              }))
                            }
                            placeholder="Type your answer..."
                            className="mt-3 w-full rounded-xl border border-bluejp-muted bg-cream px-3 py-2 text-sm text-ink-heading focus:border-slatejp focus:outline-none"
                          />
                        )}
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={submittingQuiz}
                      >
                        {submittingQuiz ? "Grading..." : "Submit Quiz Answers"}
                      </Button>
                      {quizResult && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setQuizAnswers({});
                            setQuizResult(null);
                          }}
                        >
                          Retry Quiz
                        </Button>
                      )}
                    </div>
                  </form>

                  {quizResult && (
                    <div className="mt-5 space-y-3 rounded-2xl border border-bluejp-muted bg-ivory p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-lg font-extrabold text-ink-heading">
                            Score: {quizResult.score}% ({quizResult.correct_count}/
                            {quizResult.total_questions})
                          </div>
                          <p className="text-xs font-semibold text-ink-secondary">
                            {quizResult.passed
                              ? `Passed! You earned +${quizResult.xp_gained} XP.`
                              : `You need at least ${quizResult.passing_score}% to pass. Review the explanations below and retry anytime!`}
                          </p>
                        </div>
                        <Badge tone={quizResult.passed ? "mint" : "champagne"}>
                          {quizResult.passed ? "Passed ≥ 75%" : "Try Again"}
                        </Badge>
                      </div>

                      <div className="space-y-2 pt-2">
                        {quizResult.results.map((r) => (
                          <div
                            key={r.index}
                            className={`rounded-xl border p-3 text-xs ${
                              r.is_correct
                                ? "border-mint-border bg-mint/50"
                                : "border-peach-border bg-peach/60"
                            }`}
                          >
                            <div className="font-bold text-ink-heading">
                              Q{r.index + 1}:{" "}
                              {r.is_correct ? "Correct" : "Incorrect"}
                            </div>
                            {!r.is_correct && (
                              <div className="mt-1 text-ink-secondary">
                                Correct Answer:{" "}
                                <span className="font-bold text-ink-heading">
                                  {r.correct_answer}
                                </span>
                              </div>
                            )}
                            {r.explanation && (
                              <p className="mt-1 text-ink-secondary">
                                {r.explanation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>
              )}

              {/* Source & License Attribution Footer */}
              <Card tone="cream" className="p-4 text-xs text-ink-secondary">
                <div className="font-bold text-ink-heading">
                  Source & License Information
                </div>
                <p className="mt-1">
                  Source: <span className="font-semibold">{detail.book.source_name}</span> · License:{" "}
                  <span className="font-semibold">{detail.book.license}</span>
                </p>
                {detail.book.copyright_notice && (
                  <p className="mt-0.5">{detail.book.copyright_notice}</p>
                )}
                {detail.book.source_url && (
                  <a
                    href={detail.book.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block font-bold text-slatejp underline decoration-dusty hover:text-ink-heading"
                  >
                    View Original Source ↗
                  </a>
                )}
              </Card>
            </div>

            {/* Interactive Word Lookup Side Panel */}
            <div className="lg:sticky lg:top-6 lg:col-span-4">
              <Card tone="ivory" className="p-5">
                <div className="flex items-center justify-between gap-2 border-b border-warmgray pb-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                      Dictionary & SRS Lookup
                    </div>
                    <h2 className="text-base font-extrabold text-ink-heading">
                      Word Inspector
                    </h2>
                  </div>
                  {lookupData && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLookupData(null);
                        setSelectedTokenKey(null);
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </div>

                {!lookupData && !lookupLoading && !lookupError && (
                  <div className="py-8 text-center">
                    <div className="font-jp text-2xl font-bold text-slatejp">
                      辞書
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                      Select any word in the Japanese text on the left to inspect its reading, meanings, part of speech, kanji components, and save it to your SRS flashcards.
                    </p>
                  </div>
                )}

                {lookupLoading && (
                  <div className="py-8 text-center text-xs font-bold text-ink-label">
                    Looking up word in dictionary...
                  </div>
                )}

                {lookupError && (
                  <div className="mt-3 rounded-xl border border-peach-border bg-peach p-3 text-xs font-bold text-ink-heading">
                    {lookupError}
                  </div>
                )}

                {lookupData && !lookupLoading && (
                  <div className="mt-4 space-y-4">
                    {/* Word Header with Pronunciation Audio */}
                    <div className="rounded-xl border border-bluejp-soft bg-bluejp-pale/70 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-jp text-2xl font-extrabold text-ink-heading">
                          {lookupData.query}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="subtle"
                            onClick={() =>
                              speakJapaneseWord(
                                lookupData.matches[0]?.reading ||
                                  lookupData.dictionary_form ||
                                  lookupData.query
                              )
                            }
                            className="inline-flex items-center gap-1"
                          >
                            <VolumeIcon className="h-3.5 w-3.5" />
                            <span>Listen</span>
                          </Button>
                          {lookupData.dictionary_form &&
                            lookupData.dictionary_form !== lookupData.query && (
                              <Badge tone="slate">
                                Dict: {lookupData.dictionary_form}
                              </Badge>
                            )}
                        </div>
                      </div>
                      {prefs.show_romaji_in_lookup && lookupData.romaji && (
                        <div className="mt-1 text-xs font-bold text-ink-label">
                          Romaji: {lookupData.romaji}
                        </div>
                      )}
                    </div>

                    {/* Matches */}
                    {lookupData.matches.length > 0 ? (
                      <div className="space-y-3">
                        {lookupData.matches.map((m, idx) => (
                          <div
                            key={`${m.vocab_id ?? m.word}-${idx}`}
                            className="rounded-xl border border-bluejp-soft bg-cream p-3.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div>
                                <span className="font-jp text-base font-extrabold text-ink-heading">
                                  {m.word}
                                </span>
                                {m.reading && (
                                  <span className="ml-2 font-jp text-xs font-bold text-ink-label">
                                    【{m.reading}】
                                  </span>
                                )}
                              </div>
                              <div className="flex gap-1">
                                {m.jlpt_level && (
                                  <Badge tone="pale">N{m.jlpt_level}</Badge>
                                )}
                                {m.part_of_speech && (
                                  <Badge tone="neutral">{m.part_of_speech}</Badge>
                                )}
                              </div>
                            </div>

                            {prefs.show_romaji_in_lookup && m.romaji && (
                              <div className="mt-1 text-[11px] font-semibold text-ink-label">
                                {m.romaji}
                              </div>
                            )}

                            <p className="mt-2 text-xs font-semibold leading-relaxed text-ink">
                              {m.meaning}
                            </p>

                            {m.example_sentence && (
                              <p className="mt-2 rounded-lg bg-ivory px-2.5 py-1.5 font-jp text-[11px] text-ink-secondary">
                                例: {m.example_sentence}
                              </p>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <Button
                                size="sm"
                                variant={m.already_saved ? "secondary" : "primary"}
                                disabled={savingWord}
                                onClick={() => handleSaveVocab(m)}
                              >
                                {m.already_saved
                                  ? "Saved in Vocabulary"
                                  : savingWord
                                  ? "Saving..."
                                  : "Save to Vocabulary"}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-bluejp-soft bg-cream p-3.5">
                        <p className="text-xs text-ink-secondary">
                          No exact entry found in your seeded dictionary yet, but you can still save this word directly to your personal vocabulary SRS deck.
                        </p>
                        <Button
                          size="sm"
                          variant="primary"
                          className="mt-3"
                          disabled={savingWord}
                          onClick={() => handleSaveVocab()}
                        >
                          Save “{lookupData.dictionary_form || lookupData.query}” to Vocabulary
                        </Button>
                      </div>
                    )}

                    {saveMessage && (
                      <div className="rounded-xl border border-mint-border bg-mint p-3 text-xs font-bold text-ink-heading">
                        <p>{saveMessage}</p>
                        <Link
                          to="/vocab/learn"
                          className="mt-1 inline-block text-slatejp underline decoration-slatejp"
                        >
                          Practice in Vocabulary Review →
                        </Link>
                      </div>
                    )}

                    {/* Kanji Breakdown */}
                    {lookupData.kanji_breakdown.length > 0 && (
                      <div className="space-y-2 border-t border-warmgray pt-3">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-ink-label">
                          Kanji Breakdown
                        </div>
                        <div className="space-y-2">
                          {lookupData.kanji_breakdown.map((k) => (
                            <div
                              key={k.character}
                              className="flex items-start gap-3 rounded-xl border border-bluejp-soft bg-cream p-2.5"
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-bluejp-muted bg-ivory font-jp text-2xl font-extrabold text-ink-heading">
                                {k.character}
                              </div>
                              <div className="min-w-0 flex-1 text-xs">
                                <div className="font-bold text-ink-heading">
                                  {k.meaning}
                                </div>
                                <div className="mt-0.5 text-[11px] text-ink-secondary">
                                  {k.onyomi && <span>On: {k.onyomi} </span>}
                                  {k.kunyomi && <span>· Kun: {k.kunyomi}</span>}
                                </div>
                                <div className="mt-0.5 text-[10px] font-bold text-ink-label">
                                  {k.stroke_count} strokes
                                  {k.jlpt_level ? ` · JLPT N${k.jlpt_level}` : ""}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
      </main>
    </div>
  );
}
