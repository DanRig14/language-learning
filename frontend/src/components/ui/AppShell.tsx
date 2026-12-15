import { useState, type ComponentType, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { TulumiLogo } from "../brand/TulumiBrand";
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
  hint?: string;
  matchPrefix?: string;
  icon: ComponentType<{ size?: number; className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Start Here",
    items: [
      { to: "/", label: "Dashboard", icon: HomeIcon },
      {
        to: "/path",
        label: "Learning Path",
        hint: "Guided",
        matchPrefix: "/path",
        icon: PathIcon,
      },
      {
        to: "/review",
        label: "Review Studio",
        matchPrefix: "/review",
        icon: ReviewIcon,
      },
      {
        to: "/arcade",
        label: "Practice Arcade",
        hint: "9 Games",
        matchPrefix: "/arcade",
        icon: ArcadeIcon,
      },
      {
        to: "/jlpt",
        label: "JLPT Center",
        hint: "N5–N1",
        matchPrefix: "/jlpt",
        icon: JlptIcon,
      },
      {
        to: "/immersion",
        label: "Immersion World",
        hint: "実生活",
        matchPrefix: "/immersion",
        icon: ImmersionIcon,
      },
    ],
  },
  {
    title: "Practice Tools",
    items: [
      {
        to: "/kana/hiragana",
        label: "Hiragana",
        hint: "ひらがな",
        matchPrefix: "/kana/hiragana",
        icon: KanaIcon,
      },
      {
        to: "/kana/katakana",
        label: "Katakana",
        hint: "カタカナ",
        matchPrefix: "/kana/katakana",
        icon: KanaIcon,
      },
      {
        to: "/vocab",
        label: "Vocabulary",
        matchPrefix: "/vocab",
        icon: CardsIcon,
      },
      {
        to: "/kanji",
        label: "Kanji",
        matchPrefix: "/kanji",
        icon: KanjiIcon,
      },
      {
        to: "/grammar",
        label: "Grammar",
        matchPrefix: "/grammar",
        icon: GrammarIcon,
      },
      {
        to: "/sentences",
        label: "Sentences",
        matchPrefix: "/sentences",
        icon: SentenceIcon,
      },
    ],
  },
  {
    title: "Immersion & Progress",
    items: [
      {
        to: "/reading",
        label: "Reading",
        matchPrefix: "/reading",
        icon: BookOpenIcon,
      },
      {
        to: "/listening",
        label: "Listening",
        hint: "聴解",
        matchPrefix: "/listening",
        icon: VolumeIcon,
      },
      {
        to: "/speaking",
        label: "Speaking",
        hint: "会話",
        matchPrefix: "/speaking",
        icon: MicIcon,
      },
      {
        to: "/writing",
        label: "Writing",
        hint: "書く",
        matchPrefix: "/writing",
        icon: PenIcon,
      },
      {
        to: "/achievements",
        label: "Stats & Settings",
        matchPrefix: "/achievements",
        icon: ChartIcon,
      },
      {
        to: "/resources",
        label: "Resources",
        matchPrefix: "/resources",
        icon: LibraryRefIcon,
      },
    ],
  },
];

const MOBILE_TABS: NavItem[] = [
  { to: "/", label: "Home", icon: HomeIcon },
  { to: "/path", label: "Path", matchPrefix: "/path", icon: PathIcon },
  {
    to: "/review",
    label: "Review",
    matchPrefix: "/review",
    icon: ReviewIcon,
  },
  {
    to: "/reading",
    label: "Reading",
    matchPrefix: "/reading",
    icon: BookOpenIcon,
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function isActive(item: NavItem) {
    if (item.to === "/") return pathname === "/";
    return (
      pathname === item.to ||
      (item.matchPrefix ? pathname.startsWith(item.matchPrefix) : false)
    );
  }

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-warmgray bg-ivory lg:flex">
        <div className="flex items-center border-b border-warmgray/80 px-5 py-5">
          <Link to="/" className="transition hover:opacity-90">
            <TulumiLogo variant="full" />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 space-y-5 overflow-y-auto px-3 py-5"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="mb-1.5 px-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex items-center justify-between rounded-xl border px-3 py-2 text-[13px] font-bold transition duration-150 ${
                        active
                          ? "border-dusty-border/80 bg-bluejp-pale text-ink-heading shadow-subtle"
                          : "border-transparent text-ink-secondary hover:bg-cream hover:text-ink-heading"
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-slatejp"
                        />
                      )}
                      <span className="flex items-center gap-2.5">
                        <Icon
                          size={16}
                          className={
                            active
                              ? "text-slatejp"
                              : "text-ink-muted group-hover:text-slatejp"
                          }
                        />
                        <span>{item.label}</span>
                      </span>
                      {item.hint && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            item.hint === "Guided"
                              ? "border border-sage-border bg-sage text-sage-deep"
                              : active
                              ? "font-jp text-ink-label"
                              : "font-jp text-ink-muted group-hover:text-ink-label"
                          }`}
                        >
                          {item.hint}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-warmgray/80 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-muted">
              Theme
            </span>
            <ThemeSwitcher variant="compact" />
          </div>
          <div className="rounded-2xl border border-bluejp-soft bg-bluejp-mist/85 p-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-dusty-border/70 bg-bluejp-pale text-xs font-extrabold uppercase text-ink-heading">
                {(user?.username ?? "L").slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-extrabold text-ink-heading">
                  {user?.username ?? "Learner"}
                </div>
                <div className="truncate text-[11px] font-medium text-ink-secondary">
                  {user?.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2.5 w-full rounded-xl border border-bluejp-soft bg-ivory px-3 py-1.5 text-xs font-bold text-ink-heading transition hover:border-dusty-border hover:bg-bluejp-pale"
            >
              Log out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-warmgray bg-ivory/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <Link to="/" className="flex items-center gap-2.5">
          <TulumiLogo variant="compact" />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeSwitcher variant="compact" />
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle menu"
            className="inline-flex items-center gap-1.5 rounded-xl border border-bluejp-soft bg-bluejp-mist px-3 py-1.5 text-xs font-bold text-ink-heading"
          >
            {mobileMenuOpen ? <CloseIcon size={15} /> : <MenuIcon size={15} />}
            <span>{mobileMenuOpen ? "Close" : "Menu"}</span>
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-slatejp/30 backdrop-blur-sm lg:hidden">
          <div className="ml-auto flex h-full w-76 max-w-[85vw] flex-col border-l border-warmgray bg-ivory p-5 shadow-layered-lg">
            <div className="flex items-center justify-between border-b border-warmgray pb-3.5">
              <TulumiLogo variant="compact" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-xl border border-bluejp-soft bg-cream p-1.5 text-ink-heading hover:bg-bluejp-pale"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-5 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  <div className="mb-1.5 px-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-muted">
                    {group.title}
                  </div>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const active = isActive(item);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm font-bold ${
                            active
                              ? "border-dusty-border bg-bluejp-pale text-ink-heading"
                              : "border-transparent text-ink-secondary hover:bg-cream hover:text-ink-heading"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon size={16} />
                            <span>{item.label}</span>
                          </span>
                          {item.hint && (
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                item.hint === "Guided"
                                  ? "border border-sage-border bg-sage text-sage-deep"
                                  : "font-jp text-ink-muted"
                              }`}
                            >
                              {item.hint}
                            </span>
                          )}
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
              className="mt-4 rounded-xl border border-bluejp-soft bg-bluejp-pale px-4 py-2.5 text-xs font-bold text-ink-heading hover:bg-dusty"
            >
              Log out ({user?.username})
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="pb-24 lg:pb-12 lg:pl-64">
        <main className="animate-page-enter mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-warmgray bg-ivory/95 px-1.5 py-1.5 shadow-dock backdrop-blur-sm lg:hidden"
      >
        {MOBILE_TABS.map((tab) => {
          const active = isActive(tab);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-bold transition ${
                active
                  ? "bg-bluejp-pale text-ink-heading"
                  : "text-ink-secondary hover:text-ink-heading"
              }`}
            >
              <Icon size={18} />
              <span className="mt-0.5">{tab.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-bold text-ink-secondary hover:text-ink-heading"
        >
          <MenuIcon size={18} />
          <span className="mt-0.5">More</span>
        </button>
      </nav>
    </div>
  );
}
