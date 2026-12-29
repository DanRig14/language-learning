import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TulumiMark, TulumiMascot } from "../components/brand/TulumiBrand";
import { Button, Card } from "../components/ui/Primitives";
import { ThemeSwitcher } from "../components/ui/ThemeSwitcher";
import { CheckIcon } from "../components/ui/TulumiIcons";
import { useAuth } from "../context/AuthContext";
import { APP_VERSION } from "../version";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login({ email, password });
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log in");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
      className="surface-journal relative flex min-h-dvh-safe items-center justify-center px-3.5 sm:px-4"
    >
      <div
        style={{ top: "max(0.75rem, env(safe-area-inset-top))" }}
        className="fixed right-3.5 z-20"
      >
        <ThemeSwitcher variant="compact" />
      </div>
      <div className="animate-soft-pop grid w-full max-w-4xl overflow-hidden rounded-3xl border border-bluejp-soft bg-ivory shadow-layered-lg md:grid-cols-12">
        {/* Compact Mobile Brand Header (keeps login form above the fold on iPhone) */}
        <div className="flex items-center gap-3 border-b border-bluejp-soft bg-bluejp-pale/85 px-5 py-4 md:hidden">
          <TulumiMark size={34} />
          <div>
            <div className="text-base font-extrabold tracking-tight text-ink-heading">
              Tulumi
            </div>
            <div className="text-[11px] font-semibold text-ink-label">
              Grow your Japanese, one word at a time
            </div>
          </div>
        </div>

        {/* Left Brand Story Panel (Desktop / Tablet) */}
        <div className="hidden flex-col justify-between border-b border-bluejp-soft bg-bluejp-pale/85 p-8 md:col-span-5 md:flex md:border-b-0 md:border-r">
          <div>
            <div className="flex items-center gap-3">
              <TulumiMark size={42} />
              <div>
                <div className="text-lg font-extrabold tracking-tight text-ink-heading">
                  Tulumi
                </div>
                <div className="text-xs font-semibold text-ink-label">
                  Grow your Japanese
                </div>
              </div>
            </div>

            <h2 className="mt-7 text-2xl font-extrabold leading-snug tracking-tight text-ink-heading">
              Calm, structured Japanese—one word at a time.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              Pick up right where you left off across guided interactive lessons, spaced repetition, and graded Japanese reading.
            </p>

            <ul className="mt-6 space-y-2.5 text-xs font-semibold text-ink-heading">
              {[
                "12-chapter guided path from Hiragana to Intro N4",
                "SM-2 spaced review & automatic Mistake Notebook",
                "Graded stories & classics with tap-to-lookup furigana",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sage text-sage-deep">
                    <CheckIcon size={11} />
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-bluejp-soft bg-ivory/90 p-3.5">
            <TulumiMascot mood="welcoming" stage="blooming" size={56} />
            <div className="text-xs leading-relaxed text-ink-secondary">
              <span className="block font-extrabold text-ink-heading">
                Welcome back
              </span>
              Small daily sessions keep your Japanese blooming steadily.
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <Card
          tone="ivory"
          className="rounded-none border-0 p-5 shadow-none md:col-span-7 sm:p-10"
        >
          <div className="max-w-sm mx-auto">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink-heading">
              Log in to Tulumi
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Enter your account credentials to continue studying.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-umber/35 bg-umber-soft px-4 py-3 text-xs font-bold text-umber"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-extrabold uppercase tracking-wider text-ink-label"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-bluejp-soft bg-cream/80 px-3.5 py-2.5 text-sm font-medium text-ink-heading placeholder:text-ink-muted focus:border-slatejp focus:bg-ivory"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-extrabold uppercase tracking-wider text-ink-label"
                >
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-bluejp-soft bg-cream/80 px-3.5 py-2.5 text-sm font-medium text-ink-heading placeholder:text-ink-muted focus:border-slatejp focus:bg-ivory"
                  placeholder="••••••••"
                />
              </div>

              <Button type="submit" disabled={isSubmitting} className="mt-2 w-full" size="lg">
                {isSubmitting ? "Logging in..." : "Log in"}
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-ink-secondary">
              New to Tulumi?{" "}
              <Link
                to="/register"
                className="font-bold text-slatejp underline decoration-dusty-strong underline-offset-2 hover:text-ink-heading"
              >
                Create an account
              </Link>
            </p>
          </div>
        </Card>
      </div>

      <div
        style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        className="fixed right-3.5 z-10 select-none text-[11px] font-bold tracking-wide text-ink-muted"
      >
        {APP_VERSION}
      </div>
    </div>
  );
}
