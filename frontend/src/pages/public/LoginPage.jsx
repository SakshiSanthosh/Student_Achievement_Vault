import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { useToast } from '../../context/ToastContext';
import {
  classifyAuthError,
  getRemainingCooldownSeconds,
  isValidInstitutionalEmail,
  mapResendErrorMessage,
  parseAuthUrlFeedback,
  RESEND_COOLDOWN_SECONDS,
  RESEND_VERIFICATION_SUCCESS_MESSAGE,
} from '../../utils/authSessionHelpers';
import {
  Award,
  Eye,
  EyeOff,
  LogIn,
  ArrowRight,
  ArrowLeft,
  GraduationCap,
  ShieldCheck,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Mail,
} from 'lucide-react';

const ROLE_CARDS = [
  {
    id: 'STUDENT',
    title: 'Student',
    description: 'Upload and track your achievements',
    icon: GraduationCap,
    authRole: 'STUDENT',
    homePath: '/student/dashboard',
    hasRegistration: true,
  },
  {
    id: 'COORDINATOR',
    title: 'Coordinator',
    description: 'Verify achievements and create posters',
    icon: Award,
    authRole: 'COORDINATOR',
    homePath: '/faculty/dashboard',
    hasRegistration: false,
  },
  {
    id: 'HOD',
    title: 'HOD',
    description: 'View filtered reports and download them',
    icon: FileSpreadsheet,
    authRole: 'HOD',
    homePath: '/hod/dashboard',
    hasRegistration: false,
  },
  {
    id: 'ADMIN',
    title: 'Admin',
    description: 'Manage user accounts',
    icon: ShieldCheck,
    authRole: 'ADMIN',
    homePath: '/admin/dashboard',
    hasRegistration: false,
  },
];

export const LoginPage = () => {
  const { login, logout, loading } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [showResendPanel, setShowResendPanel] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');
  const [resendError, setResendError] = useState('');
  const [lastResentAt, setLastResentAt] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const activeRoleCard = ROLE_CARDS.find((r) => r.id === selectedRoleId) || null;

  useEffect(() => {
    authService.clearInvalidLocalAuthStateIfNeeded().catch(() => {});

    const feedback = parseAuthUrlFeedback(location.search, window.location.hash);
    if (feedback.hasError) {
      setSelectedRoleId('STUDENT');
      setNeedsConfirmation(true);
      setShowResendPanel(true);
      setFormError(feedback.message);
      window.history.replaceState({}, document.title, location.pathname);
    }
  }, [location.search, location.pathname]);

  useEffect(() => {
    if (!lastResentAt) return undefined;
    const update = () => {
      const remaining = getRemainingCooldownSeconds(lastResentAt);
      setCooldownSeconds(remaining);
      return remaining;
    };
    if (update() <= 0) return undefined;
    const timer = setInterval(() => {
      if (update() <= 0) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [lastResentAt]);

  const handleSelectRole = (roleId) => {
    setSelectedRoleId(roleId);
    setEmail('');
    setPassword('');
    setFormError('');
    setNeedsConfirmation(false);
    setShowResendPanel(false);
    setResendSuccess('');
    setResendError('');
    setShowPassword(false);
  };

  const handleBackToRoles = () => {
    setSelectedRoleId(null);
    setEmail('');
    setPassword('');
    setFormError('');
    setNeedsConfirmation(false);
    setShowResendPanel(false);
    setResendSuccess('');
    setResendError('');
  };

  const handleResendConfirmation = async () => {
    if (resending || cooldownSeconds > 0) return;

    setResendError('');
    setResendSuccess('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidInstitutionalEmail(normalizedEmail)) {
      const msg = 'Please enter your valid registered institutional email address first.';
      setResendError(msg);
      toastError(msg);
      return;
    }

    setResending(true);
    try {
      const res = await authService.resendConfirmation(normalizedEmail);
      const okMsg = res?.message || RESEND_VERIFICATION_SUCCESS_MESSAGE;
      setResendSuccess(okMsg);
      setLastResentAt(Date.now());
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
      success(okMsg);
    } catch (err) {
      const mapped = mapResendErrorMessage(err);
      setResendError(mapped);
      if (err?.status === 409 || /already verified/i.test(mapped)) {
        setNeedsConfirmation(false);
      }
      toastError(mapped);
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setFormError('');
    setResendError('');
    setResendSuccess('');
    setNeedsConfirmation(false);

    if (!activeRoleCard) return;

    if (!email.trim() || !password.trim()) {
      setFormError('Please enter both email address and password.');
      return;
    }

    try {
      const loggedIn = await login(email, password);

      // Enforce strict privilege boundary: credentials must belong to the selected active role
      const userRole = (loggedIn.role || '').toUpperCase();
      const targetRole = (activeRoleCard.authRole || '').toUpperCase();

      if (userRole === 'FACULTY') {
        await logout();
        setFormError('Access denied: Faculty accounts do not have application access.');
        return;
      }

      if (userRole !== targetRole) {
        await logout();
        const article = ['Admin', 'HOD'].includes(activeRoleCard.title) ? 'an' : 'a';
        setFormError(`These credentials do not belong to ${article} ${activeRoleCard.title} account.`);
        return;
      }

      success(`Welcome back, ${loggedIn.name}`);
      navigate(activeRoleCard.homePath);
    } catch (err) {
      const classified = classifyAuthError(err);
      if (classified.isSessionTokenError) {
        await authService.clearInvalidLocalAuthStateIfNeeded().catch(() => {});
      }
      setNeedsConfirmation(classified.isUnconfirmed);
      if (classified.isUnconfirmed) {
        setShowResendPanel(true);
      }
      setFormError(classified.displayMessage);
      toastError(classified.displayMessage);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 selection:bg-maroon-100 selection:text-maroon-900">
      {/* College Institutional Branding */}
      <div className="sm:mx-auto sm:w-full text-center mb-8">
        <Link to="/" className="inline-flex items-center gap-2.5 mb-3 group">
          <div className="w-12 h-12 rounded-2xl bg-maroon-700 text-white flex items-center justify-center font-bold shadow-md shadow-maroon-900/20 group-hover:scale-105 transition-transform">
            <Award className="w-6 h-6" />
          </div>
          <div className="text-left">
            <span className="text-xs font-black tracking-wider text-maroon-700 uppercase block font-display">
              SMVITM BANTAKAL
            </span>
            <span className="text-sm font-extrabold text-slate-900 block leading-tight">
              Student Achievement Vault
            </span>
          </div>
        </Link>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight font-display">
          {activeRoleCard ? `${activeRoleCard.title} Portal Sign In` : 'Institutional Sign In'}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          {activeRoleCard
            ? `Sign in with your ${activeRoleCard.title.toLowerCase()} credentials`
            : 'Select your institutional role to access your dedicated vault workspace'}
        </p>
      </div>

      {!activeRoleCard ? (
        /* =====================================================
           ROLE SELECTION SCREEN: 4 CARDS IN A SINGLE ROW ON DESKTOP,
           2x2 ON TABLET, STACKED ON MOBILE
           ===================================================== */
        <div className="w-full max-w-6xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectRole(card.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectRole(card.id);
                    }
                  }}
                  className="flex flex-col items-center justify-between p-6 sm:p-7 min-h-[340px] bg-white rounded-3xl border border-slate-200/90 shadow-card hover:shadow-xl hover:border-maroon-700 hover:-translate-y-1 focus:outline-hidden focus:ring-2 focus:ring-maroon-600 focus:ring-offset-2 transition-all duration-200 cursor-pointer text-center group"
                >
                  {/* Top: Icon + Title + Description */}
                  <div className="flex flex-col items-center w-full">
                    <div className="w-16 h-16 rounded-2xl bg-maroon-50 text-maroon-700 group-hover:bg-maroon-700 group-hover:text-white transition-colors duration-200 flex items-center justify-center mb-5 shadow-xs">
                      <Icon className="w-8 h-8" />
                    </div>

                    <h3 className="text-lg font-black text-slate-900 group-hover:text-maroon-800 transition-colors font-display mb-2">
                      {card.title}
                    </h3>

                    <p className="text-xs text-slate-500 leading-relaxed px-1">
                      {card.description}
                    </p>
                  </div>

                  {/* Bottom: Action CTA and optional Student register link */}
                  <div className="w-full mt-6 pt-4 border-t border-slate-100 flex flex-col items-center">
                    <div className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-slate-50 group-hover:bg-maroon-700 group-hover:text-white text-slate-700 transition-colors duration-200 flex items-center justify-center gap-1.5 shadow-xs">
                      <span>Continue as {card.title}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>

                    {card.hasRegistration ? (
                      <Link
                        to="/register"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-3 text-[11px] font-bold text-maroon-700 hover:text-maroon-800 hover:underline transition"
                      >
                        New student? Register here
                      </Link>
                    ) : (
                      <span className="mt-3 text-[11px] text-slate-400">
                        Admin provisioned account
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* =====================================================
           LOGIN FORM FOR SELECTED ROLE
           ===================================================== */
        <div className="w-full sm:mx-auto sm:max-w-md animate-scaleUp">
          <div className="bg-white py-8 px-6 sm:px-10 shadow-card border border-slate-200/90 rounded-3xl">
            {/* Back to role selection button */}
            <button
              type="button"
              onClick={handleBackToRoles}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-maroon-700 transition mb-6 group"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              <span>Back to role selection</span>
            </button>

            {/* Selected Role Indicator Banner */}
            <div className="flex items-center gap-3 p-3.5 mb-6 rounded-2xl bg-maroon-50/70 border border-maroon-100">
              <div className="w-10 h-10 rounded-xl bg-maroon-700 text-white flex items-center justify-center shadow-xs shrink-0">
                {React.createElement(activeRoleCard.icon, { className: 'w-5 h-5' })}
              </div>
              <div className="text-left flex-1 min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-maroon-700 block">
                  Logging in as
                </span>
                <span className="text-sm font-black text-slate-900 truncate block">
                  {activeRoleCard.title}
                </span>
              </div>
            </div>

            {/* Error Message + Resend Verification Feedback */}
            {formError && (
              <div className={`mb-5 p-3.5 rounded-xl border text-xs animate-fadeIn ${
                needsConfirmation ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                <div className="flex items-start gap-2.5">
                  <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${
                    needsConfirmation ? 'text-amber-600' : 'text-rose-600'
                  }`} />
                  <div className="font-semibold leading-relaxed">{formError}</div>
                </div>
                {needsConfirmation && (
                  <div className="mt-3 space-y-2">
                    <button
                      type="button"
                      onClick={handleResendConfirmation}
                      disabled={resending || cooldownSeconds > 0}
                      className="w-full py-2 px-3 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {resending ? (
                        <span className="w-3.5 h-3.5 border-2 border-amber-700/30 border-t-amber-800 rounded-full animate-spin" />
                      ) : (
                        <Mail className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {resending
                          ? 'Sending verification email...'
                          : cooldownSeconds > 0
                            ? `Resend Verification Email (${cooldownSeconds}s)`
                            : 'Resend Verification Email'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {resendSuccess && (
              <div className="mb-5 p-3.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5 animate-fadeIn">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="font-semibold leading-relaxed">{resendSuccess}</div>
              </div>
            )}

            {resendError && (
              <div className="mb-5 p-3.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 animate-fadeIn">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="font-semibold leading-relaxed">{resendError}</div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Institutional Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@sode-edu.in"
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[11px] font-semibold text-maroon-700 hover:text-maroon-800 transition"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 pr-10 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Sign In as {activeRoleCard.title}</span>
              </button>
            </form>

            {/* Student Registration & Direct Resend Verification Link: ONLY for Student */}
            {activeRoleCard.hasRegistration && (
              <div className="mt-6 space-y-3 text-center text-xs text-slate-500">
                <div className="pt-4 border-t border-slate-100">
                  {!showResendPanel ? (
                    <button
                      type="button"
                      onClick={() => setShowResendPanel(true)}
                      className="text-[11px] font-semibold text-maroon-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Need a new verification link? Resend Verification Email</span>
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2">
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Enter your registered institutional email above and click below to request a new verification link without registering again.
                      </p>
                      <button
                        type="button"
                        onClick={handleResendConfirmation}
                        disabled={resending || cooldownSeconds > 0}
                        className="w-full py-2 px-3 bg-white hover:bg-maroon-50 border border-slate-300 text-slate-800 text-xs font-bold rounded-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {resending ? (
                          <span className="w-3.5 h-3.5 border-2 border-maroon-700/30 border-t-maroon-700 rounded-full animate-spin" />
                        ) : (
                          <Mail className="w-3.5 h-3.5 text-maroon-700" />
                        )}
                        <span>
                          {resending
                            ? 'Sending verification email...'
                            : cooldownSeconds > 0
                              ? `Resend Verification Email (${cooldownSeconds}s)`
                              : 'Resend Verification Email'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <span>New student? </span>
                  <Link to="/register" className="font-bold text-maroon-700 hover:underline">
                    Register here
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
