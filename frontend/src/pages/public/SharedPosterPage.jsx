import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { posterService } from '../../services/posterService';
import { getDefaultCaption } from '../../services/shareService';
import { sanitizeDemoDisplayText } from '../../utils/authSessionHelpers';
import {
  buildHydratedPosterData,
  isSeededPlaceholderPoster,
  renderPosterDataUrl,
} from '../../utils/posterRenderer';
import { Award, ExternalLink } from 'lucide-react';

/**
 * Authenticated, read-only institutional poster viewer.
 * Route: /share/poster/:posterId
 *
 * Accessible only to authorized institutional users:
 * - Admin: any poster
 * - Coordinator: assigned achievement categories
 * - HOD / Faculty: published posters within their department
 * - Student: only published posters linked to their own verified achievements
 */
export const SharedPosterPage = () => {
  const { posterId } = useParams();
  const [poster, setPoster] = useState(null);
  const [renderedUrl, setRenderedUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    setRenderedUrl(null);

    posterService.getPosterById(posterId)
      .then(async (found) => {
        if (!active) return;
        if (found) {
          setPoster(found);
          if (isSeededPlaceholderPoster(found)) {
            const url = await renderPosterDataUrl(buildHydratedPosterData(found)).catch(() => null);
            if (active && url) setRenderedUrl(url);
          }
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [posterId]);

  const caption = poster ? getDefaultCaption(poster) : '';
  const studentName = sanitizeDemoDisplayText(poster?.edit_data?.studentName || '') || 'Student';
  const title = sanitizeDemoDisplayText(poster?.edit_data?.title || '') || 'Achievement';

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-maroon-200 border-t-maroon-700 rounded-full animate-spin" />
          <p className="text-sm text-slate-500 font-medium">Loading poster…</p>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-slate-200 rounded-full flex items-center justify-center">
            <Award className="w-8 h-8 text-slate-400" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Poster Unavailable or Access Restricted</h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            This poster does not exist, is not yet published, or you do not have permission to view it. Students can only view published posters for their own verified achievements.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 flex flex-col items-center py-8 sm:py-12 px-4">
      {/* College Branding */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-maroon-700 text-white rounded-full shadow-md mb-3">
          <Award className="w-4 h-4 text-college-gold" />
          <span className="text-xs font-bold tracking-wider uppercase">SMVITM, Bantakal</span>
        </div>
        <h1 className="text-lg sm:text-xl font-black text-slate-900 font-display tracking-tight">
          Student Achievement Poster
        </h1>
      </div>

      {/* Poster Image */}
      <div className="w-full max-w-lg">
        <div className="rounded-2xl overflow-hidden border-2 border-slate-200 shadow-xl bg-white">
          {renderedUrl || (poster && !isSeededPlaceholderPoster(poster) && poster.poster_url) ? (
            <img
              src={renderedUrl || poster.poster_url}
              alt={`Achievement poster for ${studentName}`}
              className="w-full h-auto"
            />
          ) : (
            <div className="aspect-[3/4] flex flex-col items-center justify-center bg-slate-100 text-slate-400 p-6 text-center">
              <Award className="w-12 h-12 mb-3 text-slate-300" />
              <p className="text-sm font-semibold text-slate-500">{studentName}</p>
              <p className="text-xs text-slate-400">{title}</p>
            </div>
          )}
        </div>
      </div>

      {/* Caption */}
      {caption && (
        <div className="w-full max-w-lg mt-6 p-4 bg-white rounded-2xl border border-slate-200 shadow-card">
          <p className="text-sm text-slate-700 leading-relaxed">{caption}</p>
        </div>
      )}

      {/* Footer Branding */}
      <div className="mt-8 text-center">
        <p className="text-xs text-slate-400 font-medium">
          Shri Madhwa Vadiraja Institute of Technology &amp; Management
        </p>
        <p className="text-[11px] text-slate-400 mt-1">
          Digital Student Achievement Vault • SMVITM, Bantakal
        </p>
      </div>
    </div>
  );
};

