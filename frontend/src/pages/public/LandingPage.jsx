import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { HOD_NAME } from '../../data/mockData';
import {
  Award,
  ShieldCheck,
  Search,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  Users,
  FileCheck,
  Building2,
  Layers,
  ChevronRight,
} from 'lucide-react';

export const LandingPage = () => {
  const { demoLogin, isAuthenticated, role } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();

  const handleDemoAccess = (targetRole) => {
    demoLogin(targetRole);
    const displayLabel = targetRole === 'FACULTY' ? 'COORDINATOR' : targetRole;
    success(`Logged in as Demo ${displayLabel}`);
    if (targetRole === 'STUDENT') navigate('/student/dashboard');
    else if (targetRole === 'FACULTY') navigate('/faculty/dashboard');
    else if (targetRole === 'HOD') navigate('/hod/reports');
    else if (targetRole === 'ADMIN') navigate('/admin/dashboard');
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col selection:bg-maroon-100 selection:text-maroon-900">
      {/* Institutional Top Ribbon */}
      <div className="bg-maroon-900 text-slate-100 text-[11px] py-2 px-4 sm:px-8 border-b border-maroon-950/40">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-college-gold">A Unit of Shri Sode Vadiraja Mutt Education Trust, Udupi</span>
            <span className="hidden md:inline">• NAAC Accredited • Affiliated to VTU Belagavi</span>
          </div>
          <div className="text-slate-300">
            Bantakal, Udupi, Karnataka - 574115
          </div>
        </div>
      </div>

      {/* Main Navigation Header */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-maroon-700 text-white flex items-center justify-center font-black shadow-md shadow-maroon-900/20 shrink-0">
              <Award className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black tracking-wider text-maroon-700 uppercase font-display">
                  SMVITM BANTAKAL
                </span>
                <span className="text-[10px] bg-maroon-50 text-maroon-800 font-bold px-2 py-0.5 rounded-full border border-maroon-100">
                  Udupi
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                Digital Student Achievement Vault
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <button
                onClick={() => navigate(`/${role.toLowerCase()}/dashboard`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
              >
                <span>Go to Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 text-xs font-bold text-slate-700 hover:text-maroon-700 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md shadow-maroon-900/15 transition"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Student Register</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-20 bg-gradient-to-b from-white via-surface to-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-maroon-50 border border-maroon-200 text-maroon-800 text-xs font-bold mb-6">
              <Sparkles className="w-4 h-4 text-maroon-700" />
              <span>Official Institutional Repository &amp; Poster Studio</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 tracking-tight font-display leading-[1.15] mb-6">
              Your achievements, <br />
              <span className="text-maroon-700 underline decoration-college-gold decoration-4 underline-offset-8">
                verified and celebrated.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed mb-10">
              Your achievements, verified and celebrated - for every student of SMVITM. A state-of-the-art centralized portal for students and coordinators of Shri Madhwa Vadiraja Institute of Technology &amp; Management to immortalize milestones, enable rigorous coordinator verification, and generate dynamic celebration posters.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/register"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-maroon-700 hover:bg-maroon-800 text-white text-sm font-bold rounded-xl shadow-lg shadow-maroon-900/20 transition-all transform hover:-translate-y-0.5"
              >
                <GraduationCap className="w-5 h-5" />
                <span>Register as Student</span>
              </Link>
              <Link
                to="/login"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-white border border-slate-300 hover:border-maroon-500 text-slate-800 text-sm font-bold rounded-xl shadow-xs transition"
              >
                <span>Sign In</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </Link>
            </div>
          </div>

          {/* Quick Demo Launchpad Banner */}
          <div className="mt-14 max-w-4xl mx-auto bg-white border border-slate-200 rounded-3xl p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 font-display">
                  <Sparkles className="w-4 h-4 text-maroon-700" />
                  <span>Interactive Evaluator Launchpad (Instant Persona Access)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Select a role below to simulate the complete ecosystem with local mock state
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Student */}
              <div
                onClick={() => handleDemoAccess('STUDENT')}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-emerald-50/30 hover:border-emerald-300 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    STUDENT
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 transition" />
                </div>
                <h4 className="text-xs font-bold text-slate-900">Ananya Rao (4SU22CS001)</h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Upload certificates, track status, download own documents. No poster access.
                </p>
              </div>

              {/* Coordinator */}
              <div
                onClick={() => handleDemoAccess('FACULTY')}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-maroon-50/30 hover:border-maroon-300 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-maroon-100 text-maroon-800 border border-maroon-200">
                    COORDINATOR
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-maroon-700 transition" />
                </div>
                <h4 className="text-xs font-bold text-slate-900">Dr. Renita Sharon Monis</h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Verify queue, live canvas poster studio, template manager, and Excel/PDF reports.
                </p>
              </div>

              {/* HOD */}
              <div
                onClick={() => handleDemoAccess('HOD')}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/30 hover:border-blue-300 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                    HOD
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition" />
                </div>
                <h4 className="text-xs font-bold text-slate-900">{HOD_NAME}</h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Filter institutional reports, inspect read-only data, and download PDF/Excel reports.
                </p>
              </div>

              {/* Admin */}
              <div
                onClick={() => handleDemoAccess('ADMIN')}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-purple-50/30 hover:border-purple-300 transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                    ADMIN
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-purple-700 transition" />
                </div>
                <h4 className="text-xs font-bold text-slate-900">Dr. Nagaraj Bhat</h4>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  Manage accounts, grant roles, toggle active status. Zero poster/verification access.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Pillar Cards */}
      <section className="py-16 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-xl mx-auto mb-12">
            <h2 className="text-xs font-bold uppercase tracking-wider text-maroon-700 mb-2 font-display">
              Four Core Pillars
            </h2>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-display">
              Engineered for Academic Excellence
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* 1. Upload */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 hover:border-maroon-200 transition-all shadow-card hover:shadow-card-hover">
              <div className="w-12 h-12 rounded-xl bg-maroon-100 text-maroon-700 flex items-center justify-center mb-4">
                <FileCheck className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-slate-900 mb-2 font-display">
                1. Student Upload
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mandatory photo authentication, document evidence uploads for hackathons, sports, academic ranks, and certifications.
              </p>
            </div>

            {/* 2. Verify */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 hover:border-emerald-200 transition-all shadow-card hover:shadow-card-hover">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-4">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-slate-900 mb-2 font-display">
                2. Coordinator Verification
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Side-by-side certificate inspection, mandatory remarks on rejection, and seamless resubmission lifecycle for students.
              </p>
            </div>

            {/* 3. Search */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 hover:border-blue-200 transition-all shadow-card hover:shadow-card-hover">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-college-navy flex items-center justify-center mb-4">
                <Search className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-slate-900 mb-2 font-display">
                3. Search &amp; Audit
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Multi-faceted filtration by department, year of study, level, and category with instant export to formatted Excel and PDF.
              </p>
            </div>

            {/* 4. Poster */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 hover:border-amber-200 transition-all shadow-card hover:shadow-card-hover">
              <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center mb-4">
                <Sparkles className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-slate-900 mb-2 font-display">
                4. Live Poster Studio
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Auto-fills verified achievements into institutional templates. Coordinators can edit typography, photo positioning, colors, and export PNG/PDF.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* College Institutional Footer */}
      <footer className="mt-auto bg-slate-900 text-slate-400 border-t border-slate-800 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 text-white font-bold mb-3 font-display">
                <div className="w-6 h-6 rounded bg-maroon-700 flex items-center justify-center text-xs">
                  SV
                </div>
                <span>SMVITM Bantakal, Udupi</span>
              </div>
              <p className="text-slate-400 leading-relaxed text-[11px]">
                Shri Madhwa Vadiraja Institute of Technology &amp; Management is established under the aegis of Shri Sode Vadiraja Mutt Education Trust.
              </p>
            </div>

            <div>
              <h5 className="text-white font-semibold mb-3">Campus Location</h5>
              <p className="text-[11px] leading-relaxed">
                SMVITM - Shri Madhwa Vadiraja Institute of Technology and Management<br />
                Vishwothama Nagar, Bantakal - 574115, Udupi District, Karnataka, India.<br />
                Email: info@sode-edu.in | Phone: +91 820 2589182
              </p>
            </div>

            <div>
              <h5 className="text-white font-semibold mb-3">Compliance &amp; Standards</h5>
              <p className="text-[11px] leading-relaxed">
                • NBA Accredited Programs<br />
                • Approved by AICTE, New Delhi<br />
                • Affiliated to Visvesvaraya Technological University (VTU)
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>© SMVITM, Bantakal - Digital Student Achievement Vault</span>
            <span>Frontend Architecture • Client-Side Storage Vault</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
