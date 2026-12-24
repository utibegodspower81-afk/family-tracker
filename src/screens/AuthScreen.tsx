import { useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppScreen } from '../types/models';
import {
  mapAuthErrorMessage,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../services/authService';
import { BrandMark } from '../components/StatusIndicators';

type AuthMode = 'signin' | 'signup' | 'reset';

export function AuthScreen() {
  const {
    user,
    emailVerified,
    navigate,
    handleRefreshVerification,
    handleResendVerification,
    handleSignOut,
    pushToast,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // If signed in with Email/Password but not yet verified, show clean verification gate
  if (user && !emailVerified) {
    return (
      <div className="min-h-screen bg-[#070D19] text-[#F8FAFC] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-[#0F1A2E] border border-[#1E2F4D] rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between">
            <BrandMark size="sm" />
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center">
            <Mail className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">Verify your email address</h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              We sent a verification link to{' '}
              <span className="text-[#F8FAFC] font-medium">{user.email}</span>. Click that link to
              securely activate your account and protect your family circle.
            </p>
          </div>

          <div className="space-y-3">
            <button
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                setErrorMsg(null);
                try {
                  await handleRefreshVerification();
                } catch (err) {
                  setErrorMsg(mapAuthErrorMessage(err));
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#22C55E] text-[#052E16] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
              I&apos;ve Verified — Continue
            </button>
            <button
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                setErrorMsg(null);
                try {
                  await handleResendVerification();
                } catch (err) {
                  setErrorMsg(mapAuthErrorMessage(err));
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#16243D] border border-[#2A3F63] text-[#F8FAFC] font-semibold text-sm hover:bg-[#1E2F4D] transition-colors disabled:opacity-60 cursor-pointer"
            >
              Resend Verification Email
            </button>
            <button
              onClick={() => handleSignOut()}
              className="w-full min-h-[44px] rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Sign out and use another account
            </button>
          </div>

          {errorMsg && (
            <p className="text-xs text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-xl p-3">
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        pushToast('Signed in successfully.', 'success');
      } else if (mode === 'signup') {
        if (!displayName.trim()) {
          throw new Error('Please enter your display name.');
        }
        await signUpWithEmail(displayName, email, password);
        setInfoMsg('Account created! Please check your inbox to verify your email address.');
      } else {
        await resetPassword(email);
        setInfoMsg('Password reset email sent. Check your inbox for further instructions.');
      }
    } catch (err) {
      setErrorMsg(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      pushToast('Signed in with Google.', 'success');
    } catch (err) {
      setErrorMsg(mapAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070D19] text-[#F8FAFC] flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-5 py-5 flex items-center justify-between">
        <button
          onClick={() => navigate(AppScreen.WELCOME)}
          className="inline-flex items-center gap-2 min-h-[44px] pr-3 text-sm text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <BrandMark size="sm" />
      </header>

      <main className="flex-1 flex items-center justify-center p-5 pb-12">
        <div className="w-full max-w-md bg-[#0F1A2E] border border-[#1E2F4D] rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight">
              {mode === 'signin'
                ? 'Welcome back'
                : mode === 'signup'
                  ? 'Create your account'
                  : 'Reset your password'}
            </h1>
            <p className="text-sm text-[#94A3B8]">
              {mode === 'signin'
                ? 'Sign in to access your private family circle.'
                : mode === 'signup'
                  ? 'Your email stays private and is never shared with other members.'
                  : 'Enter your email to receive a password reset link.'}
            </p>
          </div>

          {/* Mode tabs */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#070D19] border border-[#1E2F4D]">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-[#16243D] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[#16243D] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Google Sign-In */}
          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleClick}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#F8FAFC] text-[#070D19] font-semibold text-sm flex items-center justify-center gap-2.5 hover:bg-slate-200 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-xs text-[#64748B]">
                <span className="h-px flex-1 bg-[#1E2F4D]" />
                <span>or use email</span>
                <span className="h-px flex-1 bg-[#1E2F4D]" />
              </div>
            </>
          )}

          {/* Email / Password Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#CBD5E1]">
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Maya Patel"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22C55E]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#CBD5E1]">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-[#CBD5E1]">
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs text-[#22C55E] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22C55E]"
                />
              </div>
            )}

            {errorMsg && (
              <div className="text-xs text-[#FECACA] bg-[#EF4444]/10 border border-[#EF4444]/35 rounded-xl p-3 leading-relaxed">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="flex items-start gap-2 text-xs text-[#BBF7D0] bg-[#22C55E]/10 border border-[#22C55E]/35 rounded-xl p-3 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#22C55E] text-[#052E16] font-bold text-sm hover:bg-[#16A34A] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Please wait…'
                : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                    ? 'Create Account'
                    : 'Send Reset Link'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full min-h-[44px] text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Email/Password login requires enabling the Email/Password provider in Firebase Console
            under Authentication &gt; Sign-in method. Google Sign-In works immediately.
          </p>
        </div>
      </main>
    </div>
  );
}
