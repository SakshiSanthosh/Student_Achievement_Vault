import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PhotoUpload } from '../../components/common/PhotoUpload';
import { userService } from '../../services/userService';
import { authService } from '../../services/authService';
import {
  REGISTRATION_SUCCESS_MESSAGE,
  RESEND_VERIFICATION_SUCCESS_MESSAGE,
  RESEND_COOLDOWN_SECONDS,
  getRemainingCooldownSeconds,
  isValidInstitutionalEmail,
  mapResendErrorMessage,
} from '../../utils/authSessionHelpers';
import { Award, UserCheck, AlertCircle, CheckCircle2, ArrowRight, Mail } from 'lucide-react';

export const RegisterPage = () => {
  const { register, loading } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [departments, setDepartments] = useState([
    { dept_id: 2, dept_name: 'AI-DS' },
  ]);

  const [formData, setFormData] = useState({
    fullName: '',
    usn: '',
    dept_id: 2,
    department: 'AI-DS',
    yearOfStudy: '1',
    email: '',
    password: '',
    confirmPassword: '',
    photo_url: '',
  });

  useEffect(() => {
    userService.getDepartments()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setDepartments(list);
          const aids = list.find(d => d.dept_name === 'AI-DS') || list[0];
          setFormData(prev => ({
            ...prev,
            dept_id: aids.dept_id,
            department: aids.dept_name,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [verificationState, setVerificationState] = useState(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');
  const [resendError, setResendError] = useState('');
  const [lastResentAt, setLastResentAt] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const isBusy = submitting || loading;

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

  const validate = () => {
    const errs = {};

    if (!formData.fullName.trim()) {
      errs.fullName = 'Full Name is required.';
    }

    // USN pattern check: 4MW + 2-digit admission year + 2-letter branch (AI/AD/EC/CS/etc.) + 3-digit roll
    const usnRegex = /^4MW\d{2}[A-Z]{2}\d{3}$/i;
    if (!formData.usn.trim()) {
      errs.usn = 'USN is required.';
    } else if (!usnRegex.test(formData.usn.trim())) {
      errs.usn = 'Invalid USN. Must follow SMVITM format (e.g., 4MW24AD055, 4MW23AI006, 4MW24EC054, 4MW24CS091).';
    }

    if (!formData.email.trim()) {
      errs.email = 'Institutional email is required.';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      errs.email = 'Please provide a valid email format.';
    }

    if (!formData.password) {
      errs.password = 'Password is required.';
    } else if (formData.password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }

    if (formData.password !== formData.confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }

    // MANDATORY photo validation
    if (!formData.photo_url) {
      errs.photo_url = 'MANDATORY: You must upload a profile photograph before registration.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || isBusy) return;

    setGeneralError('');

    if (!validate()) {
      if (!formData.photo_url) {
        toastError('Registration blocked: Profile photograph is strictly mandatory.');
      } else {
        toastError('Please fix the errors indicated in the form.');
      }
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const newUser = await register(formData);
      if (newUser?.requiresEmailVerification) {
        const msg = newUser.verificationMessage || REGISTRATION_SUCCESS_MESSAGE;
        setVerificationState({
          email: newUser.email || formData.email.trim().toLowerCase(),
          message: msg,
        });
        setResendSuccess('');
        setResendError('');
        success(msg);
      } else {
        success(`Registration complete! Welcome, ${newUser.name}.`);
        navigate('/student/dashboard');
      }
    } catch (err) {
      setGeneralError(err.message || 'Registration failed.');
      toastError(err.message || 'Registration failed');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!verificationState?.email || resendingEmail || cooldownSeconds > 0) return;

    setResendSuccess('');
    setResendError('');
    if (!isValidInstitutionalEmail(verificationState.email)) {
      setResendError('Please verify your institutional email address format.');
      return;
    }

    setResendingEmail(true);
    try {
      const res = await authService.resendConfirmation(verificationState.email);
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
      setResendingEmail(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 selection:bg-maroon-100 selection:text-maroon-900">
      <div className="sm:mx-auto sm:w-full sm:max-w-2xl text-center mb-6">
        <Link to="/" className="inline-flex items-center gap-2.5 mb-2 group">
          <div className="w-10 h-10 rounded-xl bg-maroon-700 text-white flex items-center justify-center font-bold shadow-md shadow-maroon-900/20 group-hover:scale-105 transition-transform">
            <Award className="w-5 h-5" />
          </div>
          <span className="text-sm font-extrabold text-slate-900 font-display">
            SMVITM Student Vault
          </span>
        </Link>
        <h2 className="text-3xl font-black text-slate-900 tracking-tight font-display">
          Student Registration
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Create your verified student profile to start uploading achievements and credentials
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-2xl">
        <div className="bg-white py-8 px-6 sm:px-10 shadow-card border border-slate-200/90 rounded-3xl">
          {verificationState ? (
            <div className="text-center py-6 space-y-5 animate-fadeIn">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center border border-emerald-200">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 font-display mb-2">
                  Verify Your Institutional Email
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                  {verificationState.message}
                </p>
                <p className="mt-2 text-xs font-mono font-bold text-maroon-700">
                  {verificationState.email}
                </p>
              </div>

              {resendSuccess && (
                <div className="max-w-md mx-auto p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                  {resendSuccess}
                </div>
              )}

              {resendError && (
                <div className="max-w-md mx-auto p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {resendError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resendingEmail || cooldownSeconds > 0}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition disabled:opacity-50"
                >
                  <Mail className="w-4 h-4 text-maroon-700" />
                  <span>
                    {resendingEmail
                      ? 'Sending verification email...'
                      : cooldownSeconds > 0
                        ? `Resend Verification Email (${cooldownSeconds}s)`
                        : 'Resend Verification Email'}
                  </span>
                </button>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
                >
                  <span>Go to Login</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
          <>
          {generalError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-800 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="font-semibold">{generalError}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Mandatory Profile Photo Field */}
            <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-2xl">
              <PhotoUpload
                value={formData.photo_url}
                onChange={(photoData) => {
                  setFormData(prev => ({ ...prev, photo_url: photoData }));
                  if (photoData) {
                    setErrors(prev => ({ ...prev, photo_url: undefined }));
                  }
                }}
                error={errors.photo_url}
                required={true}
              />
            </div>

            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-redAccent">*</span>
                </label>
                <input
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="e.g. Ananya Rao"
                  className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                    errors.fullName ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                  }`}
                />
                {errors.fullName && (
                  <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.fullName}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  University Seat Number (USN) <span className="text-redAccent">*</span>
                </label>
                <input
                  type="text"
                  value={formData.usn}
                  onChange={(e) => setFormData({ ...formData, usn: e.target.value.toUpperCase() })}
                  placeholder="e.g. 4MW24AD055"
                  className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl font-mono uppercase focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                    errors.usn ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                  }`}
                />
                {errors.usn && (
                  <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.usn}</p>
                )}
              </div>
            </div>

            {/* Department & Year */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department <span className="text-redAccent">*</span>
                </label>
                <select
                  value={formData.dept_id}
                  onChange={(e) => {
                    const selected = departments.find(d => String(d.dept_id) === String(e.target.value));
                    setFormData({
                      ...formData,
                      dept_id: selected ? selected.dept_id : Number(e.target.value),
                      department: selected ? selected.dept_name : formData.department,
                    });
                  }}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition"
                >
                  {departments.map((dept) => (
                    <option key={dept.dept_id} value={dept.dept_id}>
                      {dept.dept_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Year of Study <span className="text-redAccent">*</span>
                </label>
                <select
                  value={formData.yearOfStudy}
                  onChange={(e) => setFormData({ ...formData, yearOfStudy: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition"
                >
                  <option value="1">1st Year (B.E.)</option>
                  <option value="2">2nd Year (B.E.)</option>
                  <option value="3">3rd Year (B.E.)</option>
                  <option value="4">4th Year (B.E.)</option>
                </select>
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Institutional / Student Email <span className="text-redAccent">*</span>
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="usn.name@sode-edu.in"
                className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                  errors.email ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                }`}
              />
              {errors.email && (
                <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.email}</p>
              )}
            </div>

            {/* Passwords */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password <span className="text-redAccent">*</span>
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="At least 6 characters"
                  className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                    errors.password ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                  }`}
                />
                {errors.password && (
                  <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.password}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password <span className="text-redAccent">*</span>
                </label>
                <input
                  type="password"
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  placeholder="Re-enter password"
                  className={`w-full px-3.5 py-2.5 text-xs bg-slate-50 border rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition ${
                    errors.confirmPassword ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                  }`}
                />
                {errors.confirmPassword && (
                  <p className="text-[11px] text-rose-600 font-medium mt-1">{errors.confirmPassword}</p>
                )}
              </div>
            </div>

            {isBusy && (
              <div className="p-3.5 rounded-xl bg-maroon-50 border border-maroon-200 text-maroon-900 text-xs flex items-center gap-2.5 animate-fadeIn">
                <span className="w-4 h-4 border-2 border-maroon-700/30 border-t-maroon-700 rounded-full animate-spin shrink-0" />
                <span className="font-semibold">
                  Creating your account and sending verification email... Please wait and do not submit again.
                </span>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isBusy || !formData.photo_url}
              className={`w-full py-3 px-4 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 ${
                !formData.photo_url || isBusy
                  ? 'bg-slate-400 cursor-not-allowed opacity-75'
                  : 'bg-maroon-700 hover:bg-maroon-800'
              }`}
            >
              {isBusy ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
              <span>
                {isBusy
                  ? 'Creating your account and sending verification email...'
                  : formData.photo_url
                    ? 'Complete Registration'
                    : 'Upload Photo to Enable Registration'}
              </span>
            </button>

            {!formData.photo_url && (
              <p className="text-center text-[11px] font-semibold text-rose-600">
                * Profile photo upload is strictly required to submit registration.
              </p>
            )}
          </form>

          <div className="mt-6 pt-6 border-t border-slate-100 text-center text-xs text-slate-500">
            <span>Already registered with SMVITM? </span>
            <Link to="/login" className="font-bold text-maroon-700 hover:underline">
              Sign In to your Account
            </Link>
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
};
