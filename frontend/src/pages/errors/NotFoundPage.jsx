import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';

export const NotFoundPage = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl shadow-card p-8 text-center animate-scaleUp">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center border border-amber-100 mb-4">
          <Compass className="w-8 h-8" />
        </div>

        <span className="inline-block px-3 py-1 bg-slate-100 text-slate-700 text-xs font-bold rounded-full mb-3">
          404: PAGE NOT FOUND
        </span>

        <h2 className="text-2xl font-black text-slate-900 tracking-tight font-display mb-2">
          Lost in the Vault
        </h2>

        <p className="text-sm text-slate-500 leading-relaxed mb-6">
          The destination link or record URL you requested could not be located in the SMVITM repository.
        </p>

        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition"
        >
          <Home className="w-4 h-4" />
          <span>Return to Portal Gateway</span>
        </button>
      </div>
    </div>
  );
};
