import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useToast } from '../../context/ToastContext';
import {
  getShareLink,
  getDefaultCaption,
  getShareHistory,
  addShareEntry,
  dataUriToFile,
  dataUriToBlob,
  getPosterRecipientEmails,
  sendPosterEmail,
} from '../../services/shareService';
import {
  buildHydratedPosterData,
  isSeededPlaceholderPoster,
  renderPosterDataUrl,
} from '../../utils/posterRenderer';
import {
  X,
  Copy,
  Download,
  ExternalLink,
  Clock,
  Share2,
  Check,
  Mail,
  Link2,
  Smartphone,
  MessageCircle,
  ArrowLeft,
  Send,
  Paperclip,
  AlertCircle,
  Plus,
  Loader2,
} from 'lucide-react';

/* ── Inline brand SVG icons (no heavy icon library needed) ── */

const WhatsAppIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const LinkedInIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

const FacebookIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

const XTwitterIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const InstagramIcon = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667.072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 1.079 2.126 1.384.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.384.666-.667 1.079-1.335 1.384-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.384-2.126C21.319 1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586.061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898.42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678a6.162 6.162 0 100 12.324 6.162 6.162 0 100-12.324zM12 16c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm7.846-10.405a1.441 1.441 0 11-2.882 0 1.441 1.441 0 012.882 0z" />
  </svg>
);

/* ── Component ── */

export const SharePosterModal = ({ poster, isOpen, onClose }) => {
  const { success, info, warning } = useToast();
  const [caption, setCaption] = useState('');
  const [shareHistory, setShareHistory] = useState([]);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const captionRef = useRef(null);

  // Email mode state
  const [viewMode, setViewMode] = useState('main'); // 'main' | 'email'
  const [recipients, setRecipients] = useState([]);
  const [newRecipientInput, setNewRecipientInput] = useState('');
  const [ccInput, setCcInput] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [includeLink, setIncludeLink] = useState(true);
  const [sendCopy, setSendCopy] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailInputError, setEmailInputError] = useState('');

  // Build values when poster changes
  useEffect(() => {
    if (!poster) return;
    const defaultCap = getDefaultCaption(poster);
    setCaption(defaultCap);
    setShareHistory(getShareHistory(poster.poster_id));
    setCopiedCaption(false);
    setViewMode('main');

    // Pre-fill email state asynchronously
    let cancelled = false;
    Promise.resolve(getPosterRecipientEmails(poster)).then((studentEmails) => {
      if (!cancelled && Array.isArray(studentEmails)) {
        setRecipients(studentEmails);
      }
    }).catch(() => {});
    setEmailSubject(`Congratulations - ${poster?.edit_data?.title || 'Achievement'}`);
    setEmailMessage(defaultCap);
    setCcInput('');
    setIncludeLink(true);
    setSendCopy(false);
    setIsSendingEmail(false);
    setNewRecipientInput('');
    setEmailInputError('');
    return () => {
      cancelled = true;
    };
  }, [poster?.poster_id, isOpen]);

  const shareLink = poster ? getShareLink(poster.poster_id) : '';
  const [renderedFallbackUrl, setRenderedFallbackUrl] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setRenderedFallbackUrl(null);
    if (poster && isSeededPlaceholderPoster(poster)) {
      const hydrated = buildHydratedPosterData(poster);
      renderPosterDataUrl(hydrated)
        .then((url) => {
          if (!cancelled && url) setRenderedFallbackUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [poster, isOpen]);

  const posterImageUrl = renderedFallbackUrl || (!isSeededPlaceholderPoster(poster) ? poster?.poster_url : null) || null;
  const safeTitle = poster?.edit_data?.title || 'Achievement';

  // ── Clipboard helper ──
  const copyToClipboard = useCallback(async (text, label = 'Text') => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for older browsers
      try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        return true;
      } catch {
        warning(`Could not copy ${label} automatically. Please copy it manually.`);
        return false;
      }
    }
  }, [warning]);

  // ── Open a URL in a new tab with pop-up detection ──
  const openInNewTab = useCallback((url) => {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win || win.closed || typeof win.closed === 'undefined') {
      warning('Your browser blocked the window — allow pop-ups or use Copy link.');
      return false;
    }
    return true;
  }, [warning]);

  // ── Record share and refresh history ──
  const recordShare = useCallback((platform) => {
    if (!poster) return;
    addShareEntry(poster.poster_id, platform);
    setShareHistory(getShareHistory(poster.poster_id));
  }, [poster]);

  // ── Download poster PNG ──
  const handleDownloadPNG = useCallback(() => {
    if (!posterImageUrl) return;
    const link = document.createElement('a');
    const safeName = (poster?.edit_data?.studentName || 'Poster').replace(/[^a-zA-Z0-9]/g, '_');
    link.download = `SMVITM_Poster_${safeName}.png`;
    link.href = posterImageUrl;
    link.click();
    success('Poster PNG downloaded.');
    recordShare('Download');
  }, [posterImageUrl, poster, success, recordShare]);

  // ── Copy caption ──
  const handleCopyCaption = useCallback(async () => {
    const ok = await copyToClipboard(caption, 'Caption');
    if (ok) {
      setCopiedCaption(true);
      success('Caption copied to clipboard!');
      setTimeout(() => setCopiedCaption(false), 3000);
    }
  }, [caption, copyToClipboard, success]);

  // ── Copy link ──
  const handleCopyLink = useCallback(async () => {
    const ok = await copyToClipboard(shareLink, 'Link');
    if (ok) {
      success('Poster link copied to clipboard!');
      recordShare('Copy Link');
    }
  }, [shareLink, copyToClipboard, success, recordShare]);

  // ── WhatsApp ──
  const handleWhatsApp = useCallback(async () => {
    // Try native share with image on mobile first
    if (navigator.share && posterImageUrl) {
      const file = dataUriToFile(posterImageUrl, `SMVITM_Poster.png`);
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ text: caption, files: [file] });
          success('Shared via WhatsApp!');
          recordShare('WhatsApp');
          return;
        } catch (err) {
          if (err.name === 'AbortError') return; // User cancelled
        }
      }
    }
    const text = encodeURIComponent(`${caption}\n\n${shareLink}`);
    openInNewTab(`https://wa.me/?text=${text}`);
    success('Opening WhatsApp...');
    recordShare('WhatsApp');
  }, [caption, shareLink, posterImageUrl, openInNewTab, success, recordShare]);

  // ── LinkedIn ──
  const handleLinkedIn = useCallback(async () => {
    await copyToClipboard(caption, 'Caption');
    const url = encodeURIComponent(shareLink);
    openInNewTab(`https://www.linkedin.com/sharing/share-offsite/?url=${url}`);
    success('Caption copied — paste it into your LinkedIn post.');
    recordShare('LinkedIn');
  }, [caption, shareLink, copyToClipboard, openInNewTab, success, recordShare]);

  // ── Facebook ──
  const handleFacebook = useCallback(() => {
    const url = encodeURIComponent(shareLink);
    openInNewTab(`https://www.facebook.com/sharer/sharer.php?u=${url}`);
    success('Opening Facebook...');
    recordShare('Facebook');
  }, [shareLink, openInNewTab, success, recordShare]);

  // ── X (Twitter) ──
  const handleTwitter = useCallback(() => {
    const text = encodeURIComponent(caption);
    const url = encodeURIComponent(shareLink);
    openInNewTab(`https://twitter.com/intent/tweet?text=${text}&url=${url}`);
    success('Opening X (Twitter)...');
    recordShare('X (Twitter)');
  }, [caption, shareLink, openInNewTab, success, recordShare]);

  // ── Email Trigger (opens rich in-app email composer) ──
  const handleEmail = useCallback(() => {
    setViewMode('email');
  }, []);

  // ── Email Recipient Management ──
  const handleAddRecipient = (rawVal) => {
    const val = typeof rawVal === 'string' ? rawVal : newRecipientInput;
    const trimmed = (val || '').trim().replace(/[,;]$/, '');
    if (!trimmed) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setEmailInputError('Please enter a valid email address.');
      return;
    }
    if (recipients.includes(trimmed)) {
      setEmailInputError('Email already in recipient list.');
      return;
    }
    if (recipients.length >= 20) {
      setEmailInputError('Maximum 20 recipients allowed.');
      return;
    }
    setRecipients(prev => [...prev, trimmed]);
    setNewRecipientInput('');
    setEmailInputError('');
  };

  const handleRemoveRecipient = (idxToRemove) => {
    setRecipients(prev => prev.filter((_, idx) => idx !== idxToRemove));
  };

  // ── Send Email Action ──
  const handleSendEmail = async () => {
    const currentRecipients = [...recipients];
    if (newRecipientInput.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const trimmed = newRecipientInput.trim().replace(/[,;]$/, '');
      if (emailRegex.test(trimmed) && !currentRecipients.includes(trimmed)) {
        currentRecipients.push(trimmed);
        setRecipients(currentRecipients);
        setNewRecipientInput('');
      }
    }

    if (currentRecipients.length === 0) {
      warning('Please add at least one recipient email.');
      return;
    }

    setIsSendingEmail(true);
    try {
      const res = await sendPosterEmail(poster.poster_id, {
        to: currentRecipients,
        cc: ccInput ? ccInput.split(',').map(s => s.trim()).filter(Boolean) : [],
        subject: emailSubject,
        message: emailMessage,
        includeLink,
        sendCopy,
      });

      success(`Poster emailed to ${res.count} recipient${res.count === 1 ? '' : 's'}!`);
      setShareHistory(getShareHistory(poster.poster_id));
      setViewMode('main');
    } catch (err) {
      warning('Failed to send email. Please try again.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  // ── Instagram (download + copy caption) ──
  const handleInstagram = useCallback(async () => {
    // Try native share on mobile
    if (navigator.share && posterImageUrl) {
      const file = dataUriToFile(posterImageUrl, `SMVITM_Poster.png`);
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ text: caption, files: [file] });
          success('Shared via Instagram!');
          recordShare('Instagram');
          return;
        } catch (err) {
          if (err.name === 'AbortError') return;
        }
      }
    }
    // Fallback: download + copy caption
    if (posterImageUrl) {
      const link = document.createElement('a');
      link.download = `SMVITM_Poster.png`;
      link.href = posterImageUrl;
      link.click();
    }
    await copyToClipboard(caption, 'Caption');
    info('Poster downloaded and caption copied. Open Instagram and create a new post.');
    recordShare('Instagram');
  }, [caption, posterImageUrl, copyToClipboard, info, success, recordShare]);

  // ── Native Share (More...) ──
  const supportsNativeShare = typeof navigator !== 'undefined' && !!navigator.share;
  const handleNativeShare = useCallback(async () => {
    if (!navigator.share) return;

    const shareData = { title: `SMVITM - ${safeTitle}`, text: caption, url: shareLink };

    // Try to include poster image file if browser supports it
    if (posterImageUrl) {
      const file = dataUriToFile(posterImageUrl, `SMVITM_Poster.png`);
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        shareData.files = [file];
      }
    }

    try {
      await navigator.share(shareData);
      success('Poster shared!');
      recordShare('Native Share');
    } catch (err) {
      if (err.name !== 'AbortError') {
        warning('Share was cancelled or failed. Try another option.');
      }
    }
  }, [caption, shareLink, safeTitle, posterImageUrl, success, warning, recordShare]);

  // ── Keyboard: Escape to close ──
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose]);

  if (!isOpen || !poster) return null;

  const formatShareDate = (dateStr) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  };

  const MAX_CAPTION = 2200;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Share Poster"
    >
      <div className="w-full max-w-lg max-h-[92vh] bg-white rounded-3xl shadow-modal border border-slate-200 overflow-hidden flex flex-col animate-scaleUp">
        {viewMode === 'email' ? (
          <>
            {/* Email Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setViewMode('main')}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                  aria-label="Back to share options"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-maroon-700" />
                    Send Poster by Email
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Email poster announcement to students and faculty
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Email Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Email Delivery Notice */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-maroon-700 mt-0.5" />
                <div>
                  <span className="font-bold">Authenticated Email Dispatch: </span>
                  <span>Emails are sent via the backend poster endpoint for Coordinators and Admins.</span>
                </div>
              </div>

              {/* To: Recipients */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    To (Recipients) <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[10px] text-slate-400">
                    {recipients.length}/20 recipients
                  </span>
                </div>

                <div className="min-h-[44px] p-2 bg-slate-50 border border-slate-200 rounded-xl focus-within:bg-white focus-within:ring-2 focus-within:ring-maroon-500 focus-within:border-maroon-500 transition flex flex-wrap items-center gap-1.5">
                  {recipients.map((email, idx) => (
                    <span
                      key={`${email}-${idx}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-slate-200 text-slate-700 text-xs rounded-lg shadow-2xs font-medium"
                    >
                      <span className="truncate max-w-[200px]">{email}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRecipient(idx)}
                        className="text-slate-400 hover:text-rose-600 p-0.5 transition"
                        aria-label={`Remove ${email}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}

                  {recipients.length < 20 && (
                    <div className="flex-1 min-w-[160px] flex items-center">
                      <input
                        type="email"
                        value={newRecipientInput}
                        onChange={(e) => {
                          setNewRecipientInput(e.target.value);
                          if (emailInputError) setEmailInputError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            handleAddRecipient(newRecipientInput);
                          }
                        }}
                        onBlur={() => {
                          if (newRecipientInput.trim()) {
                            handleAddRecipient(newRecipientInput);
                          }
                        }}
                        placeholder={recipients.length === 0 ? "Enter email and press Enter..." : "Add email..."}
                        className="w-full text-xs bg-transparent border-none outline-hidden p-1 text-slate-800 placeholder-slate-400"
                      />
                    </div>
                  )}
                </div>
                {emailInputError && (
                  <p className="mt-1 text-[11px] text-rose-600 font-medium">{emailInputError}</p>
                )}
                <p className="mt-1 text-[10px] text-slate-400">
                  Pre-filled with student email(s). Type an email and press Enter to add extra recipients.
                </p>
              </div>

              {/* CC */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cc (Optional)
                </label>
                <input
                  type="text"
                  value={ccInput}
                  onChange={(e) => setCcInput(e.target.value)}
                  placeholder="e.g. hod.cs@sode-edu.in, faculty@sode-edu.in"
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>

              {/* Subject */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Subject <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden font-medium text-slate-800"
                />
              </div>

              {/* Message */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Message
                </label>
                <textarea
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  rows={4}
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden resize-none text-slate-800"
                />
              </div>

              {/* Attachment Preview Card */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-14 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0">
                    {posterImageUrl ? (
                      <img src={posterImageUrl} alt="Attachment preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">PNG</div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Paperclip className="w-3.5 h-3.5 text-maroon-700 shrink-0" />
                      <span className="truncate">SMVITM_Poster_{(poster?.edit_data?.studentName || 'Achievement').replace(/[^a-zA-Z0-9]/g, '_')}.png</span>
                    </div>
                    <span className="text-[11px] text-slate-500">Attachment • ~450 KB PNG (high-res poster)</span>
                  </div>
                </div>
              </div>

              {/* Checkboxes */}
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeLink}
                    onChange={(e) => setIncludeLink(e.target.checked)}
                    className="w-4 h-4 rounded text-maroon-700 focus:ring-maroon-500 border-slate-300"
                  />
                  <span className="text-xs text-slate-700">Include link to shared poster page</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendCopy}
                    onChange={(e) => setSendCopy(e.target.checked)}
                    className="w-4 h-4 rounded text-maroon-700 focus:ring-maroon-500 border-slate-300"
                  />
                  <span className="text-xs text-slate-700">Send me a copy</span>
                </label>
              </div>
            </div>

            {/* Email Footer Buttons */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('main')}
                disabled={isSendingEmail}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 transition rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={isSendingEmail || (recipients.length === 0 && !newRecipientInput.trim())}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-maroon-700 hover:bg-maroon-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs transition"
              >
                {isSendingEmail ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Email</span>
                  </>
                )}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-maroon-50 text-maroon-700 flex items-center justify-center">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Share Poster</h3>
                  <p className="text-[11px] text-slate-500">
                    Share to social platforms or send via email
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition"
                aria-label="Close share panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* 1. Poster Thumbnail */}
              <div className="flex justify-center">
                <div className="w-44 aspect-[3/4] rounded-xl overflow-hidden border-2 border-slate-200 shadow-card bg-slate-100">
                  {posterImageUrl ? (
                    <img
                      src={posterImageUrl}
                      alt="Poster preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400 font-bold">
                      No Preview
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Editable Caption */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="share-caption" className="text-xs font-bold text-slate-700">
                    Caption
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-maroon-700 hover:bg-maroon-50 rounded-lg transition"
                    aria-label="Copy caption to clipboard"
                  >
                    {copiedCaption ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCaption ? 'Copied!' : 'Copy caption'}</span>
                  </button>
                </div>
                <textarea
                  ref={captionRef}
                  id="share-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  rows={4}
                  maxLength={MAX_CAPTION}
                  className="w-full px-3.5 py-2.5 text-xs border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:ring-2 focus:ring-maroon-500 focus:outline-hidden resize-none"
                />
                <div className="flex items-center justify-end mt-1">
                  <span className={`text-[10px] font-mono ${caption.length > MAX_CAPTION * 0.9 ? 'text-amber-600' : 'text-slate-400'}`}>
                    {caption.length} / {MAX_CAPTION}
                  </span>
                </div>
              </div>

              {/* 3. Share Target Buttons */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-3 uppercase tracking-wider">
                  Share To
                </h4>
                <div className="grid grid-cols-4 gap-3">
                  {/* WhatsApp */}
                  <button
                    type="button"
                    onClick={handleWhatsApp}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 transition group"
                    aria-label="Share on WhatsApp"
                  >
                    <WhatsAppIcon className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">WhatsApp</span>
                  </button>

                  {/* LinkedIn */}
                  <button
                    type="button"
                    onClick={handleLinkedIn}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition group"
                    aria-label="Share on LinkedIn"
                  >
                    <LinkedInIcon className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">LinkedIn</span>
                  </button>

                  {/* Facebook */}
                  <button
                    type="button"
                    onClick={handleFacebook}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-blue-50 hover:border-blue-400 text-slate-700 hover:text-blue-800 transition group"
                    aria-label="Share on Facebook"
                  >
                    <FacebookIcon className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">Facebook</span>
                  </button>

                  {/* X (Twitter) */}
                  <button
                    type="button"
                    onClick={handleTwitter}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-slate-100 hover:border-slate-400 text-slate-700 hover:text-slate-900 transition group"
                    aria-label="Share on X (Twitter)"
                  >
                    <XTwitterIcon className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">X (Twitter)</span>
                  </button>

                  {/* Instagram */}
                  <button
                    type="button"
                    onClick={handleInstagram}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-pink-50 hover:border-pink-300 text-slate-700 hover:text-pink-700 transition group"
                    aria-label="Share on Instagram"
                  >
                    <InstagramIcon className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">Instagram</span>
                  </button>

                  {/* Email */}
                  <button
                    type="button"
                    onClick={handleEmail}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-amber-50 hover:border-amber-300 text-slate-700 hover:text-amber-700 transition group"
                    aria-label="Send via Email"
                  >
                    <Mail className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">Email</span>
                  </button>

                  {/* Copy Link */}
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-maroon-50 hover:border-maroon-300 text-slate-700 hover:text-maroon-700 transition group"
                    aria-label="Copy poster link"
                  >
                    <Link2 className="w-6 h-6 group-hover:scale-110 transition-transform" />
                    <span className="text-[10px] font-semibold">Copy Link</span>
                  </button>

                  {/* Native Share (More…) */}
                  {supportsNativeShare && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="flex flex-col items-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:bg-indigo-50 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 transition group"
                      aria-label="Open native share sheet"
                    >
                      <ExternalLink className="w-6 h-6 group-hover:scale-110 transition-transform" />
                      <span className="text-[10px] font-semibold">More…</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 4. Download PNG inside panel */}
              <button
                type="button"
                onClick={handleDownloadPNG}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
                aria-label="Download poster PNG"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                <span>Download Poster (PNG)</span>
              </button>

              {/* 5. Share History Chips */}
              {shareHistory.length > 0 && (
                <div>
                  <h4 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Share History
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {shareHistory.slice(0, 12).map((entry, idx) => (
                      <span
                        key={`${entry.platform}-${idx}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-600 text-[10px] font-medium rounded-full border border-slate-200"
                      >
                        <span className="font-semibold">{entry.platform}</span>
                        <span className="text-slate-400">•</span>
                        <span>{formatShareDate(entry.shared_at)}</span>
                      </span>
                    ))}
                    {shareHistory.length > 12 && (
                      <span className="inline-flex items-center px-2.5 py-1 bg-slate-50 text-slate-400 text-[10px] font-medium rounded-full border border-slate-200">
                        +{shareHistory.length - 12} more
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

