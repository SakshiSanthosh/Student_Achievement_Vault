import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../../services/supabaseClient';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  RESEND_COOLDOWN_SECONDS,
  RESEND_VERIFICATION_SUCCESS_MESSAGE,
  getRemainingCooldownSeconds,
  isValidInstitutionalEmail,
  mapResendErrorMessage,
  parseAuthUrlFeedback,
} from '../../utils/authSessionHelpers';
import { Award, CheckCircle2, AlertCircle, Mail, Loader2, ArrowRight } from 'lucide-react';

function getHomePathForRole(role) {
  const normalized = (role || '').toUpperCase();
  if (normalized === 'ADMIN') return '/admin/dashboard';
  if (normalized === 'HOD') return '/hod/dashboard';
  if (normalized === 'COORDINATOR') return '/faculty/dashboard';
  if (normalized === 'STUDENT') return '/student/dashboard';
  return '/login';
}

export const AuthCallbackPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { reloadUser } = useAuth();
  const { success, error: toastError } = useToast();

  const [status, setStatus] = useState('verifying'); // verifying | verified | session_ready | error
  const [message, setMessage] = useState('Verifying your institutional email confirmation link...');
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');
  const [resendError, setResendError] = useState('');
  const [lastResentAt, setLastResentAt] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (!lastResentAt) return undefined;
    const update = () => {
      const remaining = getRemainingCooldownSeconds(lastResentAt);
      setCooldownSeconds(remaining);
      return remaining;
    };
    if (update() <= 0) return undefined;
    const timer = setInterval(() => {
      if (update() <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [lastResentAt]);

  useEffect(() => {
    let active = true;

    const processCallback = async () => {
      try {
        const urlFeedback = parseAuthUrlFeedback(window.location.search, window.location.hash);
        if (urlFeedback.hasError) {
          await authService.clearInvalidLocalAuthStateIfNeeded().catch(() => {});
          throw new Error(urlFeedback.message);
        }

        const code = searchParams.get('code');
        const tokenHash = searchParams.get('token_hash');
        const type = searchParams.get('type') || 'signup';

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) throw error;
        }

        const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
        if (sessionErr) throw sessionErr;

        if (sessionData?.session) {
          let restored = null;
          try {
            restored = await authService.restoreSession();
          } catch (restoreErr) {
            // Fall through to verified guidance cleanly
          }
          await reloadUser();
          if (!active) return;

          if (restored) {
            setStatus('session_ready');
            setMessage('Your institutional email has been verified and your session is active.');
            success('Email confirmed! Redirecting to your portal...');
            const target = getHomePathForRole(restored.role);
            setTimeout(() => {
              if (active) navigate(target, { replace: true });
            }, 1200);
            return;
          }
        }

        if (!active) return;
        setStatus('verified');
        setMessage('Your institutional email has been confirmed! You can now sign in with your credentials.');
      } catch (err) {
        await authService.clearInvalidLocalAuthStateIfNeeded().catch(() => {});
        if (!active) return;
        setStatus('error');
        const raw = String(err?.message || '');
        if (/expired|otp_expired|invalid/i.test(raw)) {
          setMessage('Your verification link has expired or has already been used. Enter your registered institutional email below to request a new verification link.');
        } else {
          setMessage(raw || 'Verification link is invalid or has expired.');
        }
      }
    };

    processCallback();
    return () => {
      active = false;
    };
  }, [searchParams, navigate, reloadUser, success]);

  const handleResend = async (e) => {
    e.preventDefault();
    if (resending || cooldownSeconds > 0) return;

    setResendSuccess('');
    setResendError('');

    const normalized = resendEmail.trim().toLowerCase();
    if (!isValidInstitutionalEmail(normalized)) {
      const msg = 'Please enter a valid registered institutional email address.';
      setResendError(msg);
      toastError(msg);
      return;
    }

    setResending(true);
    try {
      const res = await authService.resendConfirmation(normalized);
      const okMsg = res?.message || RESEND_VERIFICATION_SUCCESS_MESSAGE;
      setResendSuccess(okMsg);
      setLastResentAt(Date.now());
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      success(okMsg);
    } catch (err) {
      const mapped = mapResendErrorMessage(err);
      setResendError(mapped);
      toastError(mapped);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <div className="w-11 h-11 rounded-2xl bg-maroon-700 text-white flex items-center justify-center shadow-md">
            <Award className="w-6 h-6" />
          </div>
          <span className="text-sm font-extrabold text-slate-900 font-display">
            SMVITM Student Achievement Vault
          </span>
        </Link>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-card p-8 text-center">
          {status === 'verifying' && (
            <div className="space-y-4">
              <Loader2 className="w-12 h-12 text-maroon-700 animate-spin mx-auto" />
              <h2 className="text-xl font-black text-slate-900 font-display">Confirming Account</h2>
              <p className="text-xs text-slate-500">{message}</p>
            </div>
          )}

          {(status === 'verified' || status === 'session_ready') && (
            <div className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-200">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-black text-slate-900 font-display">Email Confirmed</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
              >
                <span>Proceed to Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-4 text-left">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center border border-rose-200">
                <AlertCircle className="w-8 h-8" />
              </div>
              <div className="text-center">
                <h2 className="text-xl font-black text-slate-900 font-display">Verification Link Issue</h2>
                <p className="mt-1 text-xs text-rose-700 font-semibold">{message}</p>
              </div>

              <form onSubmit={handleResend} className="space-y-3 pt-4 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700">
                  Request a New Verification Link
                </label>
                {resendSuccess && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                    {resendSuccess}
                  </div>
                )}
                {resendError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    {resendError}
                  </div>
                )}
                <input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="name@sode-edu.in"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
                <button
                  type="submit"
                  disabled={resending || cooldownSeconds > 0}
                  className="w-full py-2.5 px-4 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {resending
                      ? 'Sending verification email...'
                      : cooldownSeconds > 0
                        ? `Resend Verification Email (${cooldownSeconds}s)`
                        : 'Resend Verification Email'}
                  </span>
                </button>
              </form>

              <div className="text-center pt-2">
                <Link to="/login" className="text-xs font-bold text-maroon-700 hover:underline">
                  Return to Login
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
