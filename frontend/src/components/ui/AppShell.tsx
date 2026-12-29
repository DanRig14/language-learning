import { useState, type ComponentType, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { usePwa } from "../../hooks/usePwa";
import { getRouteAccent, SECTION_ACCENTS } from "../../utils/sectionColors";
import { TulumiLogo, TulumiMark } from "../brand/TulumiBrand";
import { ThemeSwitcher } from "./ThemeSwitcher";
import {
  ArcadeIcon,
  BookOpenIcon,
  CardsIcon,
  ChartIcon,
  CloseIcon,
  GrammarIcon,
  HomeIcon,
  ImmersionIcon,
  JlptIcon,
  KanaIcon,
  KanjiIcon,
  LibraryRefIcon,
  MenuIcon,
  MicIcon,
  PathIcon,
  PenIcon,
  ReviewIcon,
  SentenceIcon,
  VolumeIcon,
} from "./TulumiIcons";

interface NavItem {
  to: string;
  label: string;
  matchPrefix?: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Learn",
    items: [
      { to: "/", label: "Dashboard", icon: HomeIcon },
      { to: "/path", label: "Learning Path", matchPrefix: "/path", icon: PathIcon },
      { to: "/kana/hiragana", label: "Hiragana", matchPrefix: "/kana/hiragana", icon: KanaIcon },
      { to: "/kana/katakana", label: "Katakana", matchPrefix: "/kana/katakana", icon: KanaIcon },
      { to: "/vocab", label: "Vocabulary", matchPrefix: "/vocab", icon: CardsIcon },
      { to: "/kanji", label: "Kanji", matchPrefix: "/kanji", icon: KanjiIcon },
      { to: "/grammar", label: "Grammar", matchPrefix: "/grammar", icon: GrammarIcon },
      { to: "/sentences", label: "Sentences", matchPrefix: "/sentences", icon: SentenceIcon },
    ],
  },
  {
    title: "Practice",
    items: [
      { to: "/review", label: "Review Studio", matchPrefix: "/review", icon: ReviewIcon },
      { to: "/arcade", label: "Practice Arcade", matchPrefix: "/arcade", icon: ArcadeIcon },
      { to: "/listening", label: "Listening", matchPrefix: "/listening", icon: VolumeIcon },
      { to: "/speaking", label: "Speaking", matchPrefix: "/speaking", icon: MicIcon },
      { to: "/writing", label: "Writing", matchPrefix: "/writing", icon: PenIcon },
    ],
  },
  {
    title: "Explore",
    items: [
      { to: "/immersion", label: "Immersion World", matchPrefix: "/immersion", icon: ImmersionIcon },
      { to: "/reading", label: "Reading", matchPrefix: "/reading", icon: BookOpenIcon },
      { to: "/dictionary", label: "Dictionary", matchPrefix: "/dictionary", icon: LibraryRefIcon },
      { to: "/jlpt", label: "JLPT Center", matchPrefix: "/jlpt", icon: JlptIcon },
      { to: "/resources", label: "Resources", matchPrefix: "/resources", icon: LibraryRefIcon },
    ],
  },
  {
    title: "Account",
    items: [
      { to: "/achievements", label: "Stats & Settings", matchPrefix: "/achievements", icon: ChartIcon },
    ],
  },
];

interface MobileTabItem {
  to?: string;
  action?: "more";
  label: string;
  matchPrefixes?: string[];
  icon: ComponentType<{ size?: number; className?: string }>;
  accent: keyof typeof SECTION_ACCENTS;
}

const MOBILE_TABS: MobileTabItem[] = [
  { to: "/", label: "Home", icon: HomeIcon, accent: "green" },
  {
    to: "/path",
    label: "Learn",
    matchPrefixes: ["/path", "/kana", "/vocab", "/kanji", "/grammar", "/sentences"],
    icon: PathIcon,
    accent: "green",
  },
  {
    to: "/review",
    label: "Practice",
    matchPrefixes: ["/review", "/arcade", "/listening", "/speaking", "/writing"],
    icon: ReviewIcon,
    accent: "blue",
  },
  {
    to: "/reading",
    label: "Explore",
    matchPrefixes: ["/reading", "/immersion", "/dictionary", "/jlpt"],
    icon: BookOpenIcon,
    accent: "pink",
  },
  {
    action: "more",
    label: "More",
    matchPrefixes: ["/achievements", "/resources"],
    icon: MenuIcon,
    accent: "yellow",
  },
];

const SIDEBAR_COLLAPSED_KEY = "tulumi_sidebar_collapsed";

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const {
    isOnline,
    updateAvailable,
    applyUpdate,
    isStandalone,
    bannerDismissed,
    canPromptInstall,
    platform,
    promptInstall,
    dismissBanner,
  } = usePwa();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  }

  function isActive(item: NavItem | MobileTabItem) {
    if ("action" in item && item.action === "more") {
      return Boolean(item.matchPrefixes?.some((p) => pathname === p || pathname.startsWith(p)));
    }
    if (item.to === "/") return pathname === "/";
    if ("matchPrefixes" in item && item.matchPrefixes) {
      return item.matchPrefixes.some((p) => pathname === p || pathname.startsWith(p));
    }
    return (
      pathname === item.to ||
      ("matchPrefix" in item && item.matchPrefix ? pathname.startsWith(item.matchPrefix) : false)
    );
  }

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Desktop Sidebar — Clean White Surface with Collapse Toggle & Section Accents */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-warmgray bg-ivory transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[74px]" : "w-64"
        }`}
      >
        <div
          className={`flex items-center border-b border-warmgray/80 py-4 ${
            collapsed ? "justify-center px-2" : "justify-between px-5"
          }`}
        >
          <Link to="/" className="transition hover:opacity-90">
            {collapsed ? <TulumiMark size={30} /> : <TulumiLogo variant="full" />}
          </Link>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-warmgray bg-cream text-xs font-extrabold text-ink-secondary transition hover:border-bluejp-border hover:text-ink-heading"
            >
              ‹
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-warmgray bg-cream text-xs font-extrabold text-ink-secondary transition hover:border-bluejp-border hover:text-ink-heading"
            >
              ›
            </button>
          </div>
        )}

        <nav
          aria-label="Primary navigation"
          className={`flex-1 space-y-5 overflow-y-auto py-4 ${collapsed ? "px-2" : "px-3"}`}
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              {!collapsed && (
                <div className="mb-1.5 px-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item);
                  const accent = getRouteAccent(item.to);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex items-center rounded-xl border py-2 text-[13px] font-semibold transition duration-150 ${
                        collapsed ? "justify-center px-2" : "gap-2.5 px-3"
                      } ${
                        active
                          ? "border-greenjp-border bg-greenjp-soft text-ink-heading shadow-subtle"
                          : "border-transparent text-ink-secondary hover:bg-cream hover:text-ink-heading"
                      }`}
                    >
                      {active && !collapsed && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-greenjp-bright"
                        />
                      )}
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition ${
                          active
                            ? `${accent.softBg} ${accent.icon}`
                            : `${accent.icon} opacity-80 group-hover:opacity-100`
                        }`}
                      >
                        <Icon size={15} />
                      </span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={`border-t border-warmgray/80 space-y-2.5 ${collapsed ? "p-2" : "p-3.5"}`}>
          {!collapsed && (
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                Theme
              </span>
              <ThemeSwitcher variant="compact" />
            </div>
          )}
          <div className={`rounded-2xl border border-warmgray bg-cream ${collapsed ? "p-2 text-center" : "p-3"}`}>
            <Link
              to="/achievements"
              title="Profile & Settings"
              className={`flex items-center ${collapsed ? "justify-center" : "gap-2.5"}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-pinkjp-border bg-pinkjp-soft text-xs font-extrabold uppercase text-pinkjp-text">
                {(user?.username ?? "L").slice(0, 1)}
              </span>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold text-ink-heading">
                    {user?.username ?? "Learner"}
                  </div>
                  <div className="truncate text-[11px] font-medium text-ink-secondary">
                    {user?.email}
                  </div>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2.5 w-full rounded-xl border border-warmgray bg-ivory px-3 py-1.5 text-xs font-bold text-ink-heading transition hover:border-bluejp-border hover:bg-bluejp-mist"
              >
                Log out
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar (iPhone Safe-Area Aware) */}
      <header
        style={{ paddingTop: "max(0.625rem, env(safe-area-inset-top))" }}
        className="sticky top-0 z-30 flex items-center justify-between border-b border-warmgray bg-ivory/95 px-3.5 pb-2.5 backdrop-blur-md lg:hidden"
      >
        <Link to="/" className="flex min-h-[44px] items-center gap-2">
          <TulumiLogo variant="compact" />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeSwitcher variant="compact" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label="Open all learning tools"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-warmgray bg-cream px-3 text-xs font-extrabold text-ink-heading"
          >
            {mobileMenuOpen ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
            <span className="hidden sm:inline">{mobileMenuOpen ? "Close" : "Menu"}</span>
          </button>
        </div>
      </header>

      {/* Mobile Drawer (Backdrop Clickable + Safe Area Padded) */}
      {mobileMenuOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
          className="fixed inset-0 z-50 bg-ink-heading/30 backdrop-blur-sm lg:hidden"
        >
          <div
            style={{
              paddingTop: "max(1rem, env(safe-area-inset-top))",
              paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
            }}
            className="ml-auto flex h-full w-80 max-w-[88vw] flex-col border-l border-warmgray bg-ivory px-4 shadow-layered-lg"
          >
            <div className="flex items-center justify-between border-b border-warmgray pb-3">
              <TulumiLogo variant="compact" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-warmgray bg-cream text-ink-heading hover:bg-bluejp-mist"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            <nav aria-label="All Tulumi sections" className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
              {NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  <div className="mb-1.5 px-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                    {group.title}
                  </div>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const active = isActive(item);
                      const accent = getRouteAccent(item.to);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-bold ${
                            active
                              ? "border-greenjp-border bg-greenjp-soft text-ink-heading"
                              : "border-transparent text-ink-secondary hover:bg-cream hover:text-ink-heading"
                          }`}
                        >
                          <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${accent.softBg} ${accent.icon}`}>
                            <Icon size={16} />
                          </span>
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 min-h-[44px] rounded-xl border border-warmgray bg-cream px-4 py-2.5 text-xs font-extrabold text-ink-heading hover:bg-bluejp-mist"
            >
              Log out ({user?.username})
            </button>
          </div>
        </div>
      )}

      {/* Main Content (Adjusts for Collapsible Sidebar & Fixed iPhone Tab Bar) */}
      <div
        className={`pb-[calc(5.75rem+env(safe-area-inset-bottom))] transition-[padding] duration-200 lg:pb-12 ${
          collapsed ? "lg:pl-[74px]" : "lg:pl-64"
        }`}
      >
        <main className="animate-page-enter mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 lg:px-10 lg:py-8">
          {!isOnline && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-yellowjp-border bg-yellowjp-soft px-4 py-2.5 text-xs font-semibold text-ink-heading"
            >
              <span>
                You&apos;re offline. Lessons, reviews, audio, and progress sync need an internet connection.
              </span>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-yellowjp-border bg-ivory px-2.5 py-1 text-[11px] font-bold text-ink-heading hover:bg-cream"
              >
                Retry
              </button>
            </div>
          )}

          {updateAvailable && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-greenjp-border bg-greenjp-soft px-4 py-2.5 text-xs font-semibold text-ink-heading"
            >
              <span>A newer version of Tulumi is ready.</span>
              <button
                type="button"
                onClick={applyUpdate}
                className="rounded-lg bg-botanical px-3 py-1 text-[11px] font-extrabold text-botanical-fg hover:bg-botanical-hover"
              >
                Reload to update
              </button>
            </div>
          )}

          {isOnline &&
            !updateAvailable &&
            !isStandalone &&
            !bannerDismissed &&
            (canPromptInstall || platform === "ios-safari") && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-bluejp-soft bg-bluejp-mist px-4 py-2.5 text-xs text-ink-heading">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">Install Tulumi</span>
                  <span className="text-ink-secondary">
                    {canPromptInstall
                      ? "Add Tulumi to your device for an app-like experience."
                      : "In Safari, tap Share → Add to Home Screen."}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {canPromptInstall ? (
                    <button
                      type="button"
                      onClick={() => void promptInstall()}
                      className="rounded-lg bg-botanical px-3 py-1 text-[11px] font-extrabold text-botanical-fg hover:bg-botanical-hover"
                    >
                      Install
                    </button>
                  ) : (
                    <Link
                      to="/achievements"
                      className="rounded-lg border border-bluejp-border bg-ivory px-2.5 py-1 text-[11px] font-bold text-ink-heading hover:bg-bluejp-pale"
                    >
                      How to install
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={dismissBanner}
                    aria-label="Dismiss install tip"
                    className="rounded-lg px-2 py-1 text-[11px] font-bold text-ink-secondary hover:bg-ivory hover:text-ink-heading"
                  >
                    Not now
                  </button>
                </div>
              </div>
            )}

          {children}
        </main>
      </div>

      {/* Simplified Mobile 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-warmgray bg-ivory/95 px-1.5 pt-1.5 shadow-dock backdrop-blur-md lg:hidden"
      >
        {MOBILE_TABS.map((tab) => {
          const active = isActive(tab);
          const accent = SECTION_ACCENTS[tab.accent];
          const Icon = tab.icon;
          const cls = `flex min-h-[48px] flex-col items-center justify-center rounded-2xl px-1 py-1 text-[10px] font-extrabold transition ${
            active
              ? `${accent.softBg} ${accent.text}`
              : "text-ink-secondary hover:text-ink-heading"
          }`;

          if (tab.action === "more") {
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={cls}
              >
                <Icon size={19} />
                <span className="mt-0.5 leading-none">{tab.label}</span>
              </button>
            );
          }

          return (
            <Link
              key={tab.label}
              to={tab.to ?? "/"}
              aria-current={active ? "page" : undefined}
              className={cls}
            >
              <Icon size={19} />
              <span className="mt-0.5 leading-none">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
