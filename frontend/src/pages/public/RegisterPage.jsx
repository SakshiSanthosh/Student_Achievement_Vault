import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PhotoUpload } from '../../components/common/PhotoUpload';
import { INITIAL_DEPARTMENTS } from '../../data/mockData';
import { Award, UserCheck, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';

export const RegisterPage = () => {
  const { register, loading } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    fullName: '',
    usn: '',
    department: INITIAL_DEPARTMENTS[0]?.dept_name || 'Computer Science and Engineering',
    yearOfStudy: '1',
    email: '',
    password: '',
    confirmPassword: '',
    photo_url: '',
  });

  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');

  const validate = () => {
    const errs = {};

    if (!formData.fullName.trim()) {
      errs.fullName = 'Full Name is required.';
    }

    // USN pattern check: fixed 4MW, 2-digit year, AD branch, 3-digit roll
    const usnRegex = /^4MW\d{2}AD\d{3}$/i;
    if (!formData.usn.trim()) {
      errs.usn = 'USN is required.';
    } else if (!usnRegex.test(formData.usn.trim())) {
      errs.usn = 'Invalid USN. Must follow institutional format (e.g., 4MW24AD034).';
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
    setGeneralError('');

    if (!validate()) {
      if (!formData.photo_url) {
        toastError('Registration blocked: Profile photograph is strictly mandatory.');
      } else {
        toastError('Please fix the errors indicated in the form.');
      }
      return;
    }

    try {
      const newUser = await register(formData);
      success(`Registration complete! Welcome, ${newUser.name}.`);
      navigate('/student/dashboard');
    } catch (err) {
      setGeneralError(err.message || 'Registration failed.');
      toastError(err.message || 'Registration failed');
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
                  placeholder="e.g. 4MW24AD034"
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
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden transition"
                >
                  {INITIAL_DEPARTMENTS.map((dept) => (
                    <option key={dept.dept_id} value={dept.dept_name}>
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

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading || !formData.photo_url}
              className={`w-full py-3 px-4 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 ${
                !formData.photo_url
                  ? 'bg-slate-400 cursor-not-allowed opacity-75'
                  : 'bg-maroon-700 hover:bg-maroon-800'
              }`}
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
              <span>
                {formData.photo_url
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
        </div>
      </div>
    </div>
  );
};
