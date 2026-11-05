import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, LogIn } from 'lucide-react';

export const SessionExpiredPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl shadow-card p-8 text-center animate-scaleUp">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center border border-amber-100 mb-4">
          <Clock className="w-8 h-8" />
        </div>

        <span className="inline-block px-3 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-full mb-3">
          SESSION EXPIRED
        </span>

        <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display mb-2">
          Authentication Timeout
        </h2>

        <p className="text-sm text-slate-500 leading-relaxed mb-6">
          Your active institutional session has expired for security compliance. Please sign in again with your credentials.
        </p>

        <button
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
        >
          <LogIn className="w-4 h-4" />
          <span>Sign In to Continue</span>
        </button>
      </div>
    </div>
  );
};
