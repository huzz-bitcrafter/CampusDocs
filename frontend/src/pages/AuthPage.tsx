import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { API_BASE_URL, apiClient } from '../api/client';
import { BrandLogo } from '../components/common/BrandLogo';
import type { User } from '../types/api';
import type { ThemeMode } from '../hooks/useTheme';

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

// A local sign-in suggestion only. Never supply a password or bypass normal authentication.
export function teamLoginEmail(origin: string, apiBase: string, mock: boolean, email?: string) {
  if (!email || mock || origin !== 'http://localhost:3000') return '';
  try {
    if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(apiBase, origin).hostname)) return '';
    return email.trim();
  } catch {
    return '';
  }
}

function initialLoginEmail() {
  if (!import.meta.env.DEV || typeof window === 'undefined') return '';
  return teamLoginEmail(window.location.origin, API_BASE_URL, apiClient.isMockMode, import.meta.env.VITE_TEAM_LOGIN_EMAIL);
}

export function AuthPage({ onAuthenticated, theme = 'dark', onToggleTheme }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialLoginEmail);
  const [registrationEmail, setRegistrationEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    // Read the form at submit time so a password manager can fill fields without React change events.
    const fields = new FormData(e.currentTarget);
    const submittedEmail = String(fields.get('email') ?? '').trim();
    const submittedPassword = String(fields.get('password') ?? '');
    if (!submittedEmail || !submittedPassword.trim()) {
      setError('Please enter your university email and password.');
      return;
    }
    if (mode === 'register' && !fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (submittedPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await apiClient.login(submittedEmail, submittedPassword)
          : await apiClient.register(submittedEmail, fullName, submittedPassword);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiClient.login('ananya.sharma@campus.edu', 'demo-student');
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in with demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 relative"
      style={{ backgroundColor: 'var(--bg-obsidian-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Top-right Theme Switcher */}
      {onToggleTheme && (
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="absolute top-5 right-5 z-20 inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-[var(--bg-island)] hover:bg-[var(--bg-tile)] border border-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)] transition-colors"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4 text-[#FDD663]" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="w-4 h-4 text-[#1B57D0]" />
              <span>Dark</span>
            </>
          )}
        </button>
      )}

      {/* Left Brand & Academic Guarantees Panel */}
      <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-between bg-[#141416] text-[#E3E3E3] border-b lg:border-b-0 lg:border-r border-white/[0.06]">
        <div className="flex items-center gap-3">
          <BrandLogo size={38} />
          <div>
            <span className="block text-[16px] font-bold tracking-wide text-white">CAMPUSDOCS</span>
            <span className="block text-[12px] text-[#9AA0A6]">
              Multi-Document Academic RAG Assistant
            </span>
          </div>
        </div>

        <div className="my-12 space-y-6">
          <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight tracking-tight text-white">
            Study strictly from your own course PDFs—with clickable page citations.
          </h1>
          <p className="text-[14px] text-[#C4C7C5] leading-relaxed max-w-md">
            Organize lecture notes, syllabi, and lab manuals into isolated subject workspaces. Ask
            by text or voice, jump directly to cited pages, and generate audio overviews or
            source-grounded explainer videos.
          </p>

          <ul className="space-y-3 pt-2 text-[13px] text-[#E3E3E3]">
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#8AB4F8] shrink-0" />
              <span>Strict backend subject-workspace isolation (zero cross-course leaks)</span>
            </li>
            <li className="flex items-center gap-2.5">
              <BookOpenCheck className="w-4 h-4 text-[#FDD663] shrink-0" />
              <span>Deterministic page-level [1] citations + explicit out-of-scope refusals</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#4ADE80] shrink-0" />
              <span>Powered by Gemini Free Tier + local Sentence Transformers & ChromaDB</span>
            </li>
          </ul>
        </div>

        <p className="text-[12px] text-[#9AA0A6]">
          FastAPI REST endpoint: <code className="font-mono-code text-[#E3E3E3]">{apiClient.baseUrl}</code>
        </p>
      </div>

      {/* Right Auth Form Panel */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12 bg-[var(--bg-obsidian-canvas)]">
        <div className="w-full max-w-md space-y-6 rounded-[24px] bg-[var(--bg-island)] border border-[var(--border-subtle)] p-7 sm:p-8 shadow-sm">
          <div>
            <h2 className="text-[22px] font-bold tracking-tight">
              {mode === 'login' ? 'Sign in to CampusDocs' : 'Create your student account'}
            </h2>
            <p className="text-[13.5px] text-[var(--text-secondary)] mt-1">
              {mode === 'login'
                ? 'Access your isolated subject workspaces and indexed PDFs.'
                : 'Start organizing your semester PDFs with source-grounded Q&A.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => {
                if (mode !== 'login') setPassword('');
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-[13px] font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode !== 'register') setPassword('');
                setMode('register');
                setError(null);
              }}
              className={`py-2 rounded-lg text-[13px] font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Register
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border px-3.5 py-2.5 text-[13px]"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--status-error) 8%, var(--bg-canvas))',
                borderColor: 'color-mix(in srgb, var(--status-error) 30%, transparent)',
                color: 'var(--status-error)',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-fullname" className="block text-[12.5px] font-semibold mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Sharma"
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-semibold mb-1.5">
                University Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  name="email"
                  autoComplete={mode === 'login' ? 'username' : 'email'}
                  value={mode === 'login' ? email : registrationEmail}
                  onChange={(e) => (mode === 'login' ? setEmail : setRegistrationEmail)(e.target.value)}
                  placeholder="ananya.sharma@campus.edu"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-[12.5px] font-semibold mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  name="password"
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[13.5px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-10 rounded-xl bg-[var(--accent-primary)] text-white text-[13.5px] font-semibold flex items-center justify-center gap-2 hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors"
            >
              <span>
                {submitting
                  ? 'Please wait…'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {apiClient.isMockMode && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={submitting}
                className="w-full h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] text-[13px] font-semibold transition-colors"
              >
                Continue with Demo Student Account (Ananya Sharma)
              </button>
              <p className="text-[11.5px] text-center text-[var(--text-muted)]">
                Pre-loaded with Computer Networks (CS302), DBMS (CS304), and OS (CS306) workspaces.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
