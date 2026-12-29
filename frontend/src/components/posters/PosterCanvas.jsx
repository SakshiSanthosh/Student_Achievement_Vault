import React, { useRef, useEffect, useState, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import { sanitizeDemoPosterData } from '../../utils/authSessionHelpers';
import { drawPosterOnCanvas } from '../../utils/posterRenderer';
import {
  Download,
  RotateCcw,
  RotateCw,
  Save,
  RefreshCw,
  Type,
  Palette,
  Image as ImageIcon,
  FileImage,
  Sparkles,
  Upload,
  Trash2,
  Camera,
  Check,
} from 'lucide-react';

export const PosterCanvas = ({
  initialData,
  onSave,
  onRegenerate,
  isSaving = false,
}) => {
  const canvasRef = useRef(null);
  const eventPhotoFileInputRef = useRef(null);

  // Editable poster state (defaults match original format)
  const [posterState, setPosterState] = useState(() => {
    const cleanInit = sanitizeDemoPosterData(initialData || {});
    return {
      headerText: cleanInit?.headerText || 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
      subHeaderText: cleanInit?.subHeaderText || 'SMVITM, BANTAKAL',
      congratsText: cleanInit?.congratsText || 'HEARTY CONGRATULATIONS',
      studentName: cleanInit?.studentName || 'Student Name',
      studentUsn: cleanInit?.studentUsn || '4MW24AD055',
      department: cleanInit?.department || 'SMVITM, Bantakal',
      title: cleanInit?.title || 'National Level Hackathon Winner',
      position: cleanInit?.position || 'First Place',
      level: cleanInit?.level || 'National Level',
      date: cleanInit?.date || '2025-02-15',
      primaryColor: cleanInit?.primaryColor || '#8B1A3A',
      accentColor: cleanInit?.accentColor || '#D4AF37',
      bgColor: cleanInit?.bgColor || '#FAF5F5',
      textColor: cleanInit?.textColor || '#1A181B',
      fontFamily: cleanInit?.fontFamily || 'Outfit',
      photoX: cleanInit?.photoX ?? 400,
      photoY: cleanInit?.photoY ?? 390,
      photoScale: cleanInit?.photoScale ?? 1.0,
      photoShape: cleanInit?.photoShape || 'circle', // 'circle' | 'rounded'
      photoUrl: cleanInit?.photoUrl || '',
      // Team & Event photo options
      type: cleanInit?.type || 'Individual',
      teamName: cleanInit?.teamName || '',
      additionalPictures: cleanInit?.additionalPictures || cleanInit?.additional_picture_urls || [],
      photoSource: cleanInit?.photoSource || (cleanInit?.eventPhotoUrl ? 'both' : 'profile'), // 'profile' | 'event' | 'both'
      eventPhotoUrl: cleanInit?.eventPhotoUrl || (cleanInit?.additionalPictures?.[0] || ''),
      eventPhotoX: cleanInit?.eventPhotoX ?? 400,
      eventPhotoY: cleanInit?.eventPhotoY ?? 740,
      eventPhotoWidth: cleanInit?.eventPhotoWidth ?? 280,
      eventPhotoHeight: cleanInit?.eventPhotoHeight ?? 160,
      eventPhotoScale: cleanInit?.eventPhotoScale ?? 1.0,
    };
  });

  // History stack for Undo / Redo
  const [history, setHistory] = useState([posterState]);
  const [historyIdx, setHistoryIdx] = useState(0);

  // Active tab in studio tools — default to 'text' as it was originally
  const [activeTab, setActiveTab] = useState('text'); // 'text' | 'photo' | 'style'

  // Dragging state for photo or event photo
  const [dragTarget, setDragTarget] = useState(null); // null | 'profile' | 'event'
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Loaded photo HTMLImageElements
  const [loadedImg, setLoadedImg] = useState(null);
  const [loadedEventImg, setLoadedEventImg] = useState(null);

  // Sync state if initialData changes externally (e.g. template swap, edit open, or regenerate)
  useEffect(() => {
    if (initialData) {
      const cleanInit = sanitizeDemoPosterData(initialData);
      setPosterState((prev) => {
        const merged = { ...prev, ...cleanInit };
        setHistory([merged]);
        setHistoryIdx(0);
        return merged;
      });
    }
  }, [initialData]);

  // Load profile photo into Image object
  useEffect(() => {
    if (!posterState.photoUrl) {
      setLoadedImg(null);
      return;
    }
    const img = new Image();
    if (!posterState.photoUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => setLoadedImg(img);
    img.onerror = () => setLoadedImg(null);
    img.src = posterState.photoUrl;
  }, [posterState.photoUrl]);

  // Load event photo into Image object
  useEffect(() => {
    if (!posterState.eventPhotoUrl) {
      setLoadedEventImg(null);
      return;
    }
    const img = new Image();
    if (!posterState.eventPhotoUrl.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => setLoadedEventImg(img);
    img.onerror = () => setLoadedEventImg(null);
    img.src = posterState.eventPhotoUrl;
  }, [posterState.eventPhotoUrl]);

  // Push state to undo/redo history
  const updatePosterState = (updates) => {
    const nextState = { ...posterState, ...updates };
    setPosterState(nextState);

    const newHistory = history.slice(0, historyIdx + 1);
    newHistory.push(nextState);
    if (newHistory.length > 25) newHistory.shift();
    setHistory(newHistory);
    setHistoryIdx(newHistory.length - 1);
  };

  const handleUndo = () => {
    if (historyIdx > 0) {
      const prevIdx = historyIdx - 1;
      setHistoryIdx(prevIdx);
      setPosterState(history[prevIdx]);
    }
  };

  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      setPosterState(history[nextIdx]);
    }
  };

  // Helper: Draw image with cover crop inside a rounded rect
  const drawCoverImage = (ctx, img, x, y, w, h, radius = 14) => {
    if (!img) return;
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.clip();

    const imgRatio = img.width / img.height;
    const targetRatio = w / h;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;

    if (imgRatio > targetRatio) {
      sh = img.height;
      sw = img.height * targetRatio;
      sx = (img.width - sw) / 2;
    } else {
      sw = img.width;
      sh = img.width / targetRatio;
      sy = (img.height - sh) / 2;
    }

    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    ctx.restore();
  };

  // Draw Poster on Canvas
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    drawPosterOnCanvas(ctx, posterState, {
      loadedImg,
      loadedEventImg,
      width: 800,
      height: 1060,
    });
  }, [posterState, loadedImg, loadedEventImg]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // Canvas Mouse interaction for dragging photo / event photo
  const handleCanvasMouseDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = (e.clientX - rect.left) * scaleX;
    const clientY = (e.clientY - rect.top) * scaleY;

    // Check event photo drag
    const showEvent = (posterState.photoSource === 'event' || posterState.photoSource === 'both') && Boolean(posterState.eventPhotoUrl);
    if (showEvent) {
      const ew = ((posterState.eventPhotoWidth || 280) * (posterState.eventPhotoScale || 1.0)) / 2;
      const eh = ((posterState.eventPhotoHeight || 160) * (posterState.eventPhotoScale || 1.0)) / 2;
      const ex = posterState.eventPhotoX ?? 400;
      const ey = posterState.eventPhotoY ?? 740;
      if (
        clientX >= ex - ew && clientX <= ex + ew &&
        clientY >= ey - eh && clientY <= ey + eh
      ) {
        setDragTarget('event');
        setDragStart({ x: clientX - ex, y: clientY - ey });
        return;
      }
    }

    // Check profile photo drag
    if (posterState.photoSource !== 'event') {
      const px = posterState.photoX ?? 400;
      const py = posterState.photoY ?? 390;
      const radius = 95 * (posterState.photoScale || 1.0);
      const dist = Math.sqrt(Math.pow(clientX - px, 2) + Math.pow(clientY - py, 2));
      if (dist <= radius) {
        setDragTarget('profile');
        setDragStart({ x: clientX - px, y: clientY - py });
      }
    }
  };

  const handleCanvasMouseMove = (e) => {
    if (!dragTarget) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = (e.clientX - rect.left) * scaleX;
    const clientY = (e.clientY - rect.top) * scaleY;

    if (dragTarget === 'event') {
      setPosterState((prev) => ({
        ...prev,
        eventPhotoX: Math.round(clientX - dragStart.x),
        eventPhotoY: Math.round(clientY - dragStart.y),
      }));
    } else if (dragTarget === 'profile') {
      setPosterState((prev) => ({
        ...prev,
        photoX: Math.round(clientX - dragStart.x),
        photoY: Math.round(clientY - dragStart.y),
      }));
    }
  };

  const handleCanvasMouseUp = () => {
    if (dragTarget === 'event') {
      setDragTarget(null);
      updatePosterState({ eventPhotoX: posterState.eventPhotoX, eventPhotoY: posterState.eventPhotoY });
    } else if (dragTarget === 'profile') {
      setDragTarget(null);
      updatePosterState({ photoX: posterState.photoX, photoY: posterState.photoY });
    }
  };

  // Event photo file upload / replace
  const handleEventPhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please upload a valid JPG or PNG image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const base64 = uploadEvent.target?.result;
      if (base64) {
        updatePosterState({
          eventPhotoUrl: base64,
          photoSource: posterState.photoSource === 'profile' ? 'both' : posterState.photoSource,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const exportCanvasDataUrl = (quality = 0.92) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    renderCanvas();
    try {
      return canvas.toDataURL('image/png', quality);
    } catch {
      // Fallback redraw without cross-origin images if tainted
      const ctx = canvas.getContext('2d');
      drawPosterOnCanvas(ctx, posterState, { loadedImg: null, loadedEventImg: null, width: 800, height: 1060 });
      try {
        return canvas.toDataURL('image/png', quality);
      } catch {
        return null;
      }
    }
  };

  // Download High-Res PNG
  const handleDownloadPNG = () => {
    const dataUrl = exportCanvasDataUrl(1.0);
    if (!dataUrl) return;
    const link = document.createElement('a');
    const safeTitle = (posterState.studentName || 'achievement').replace(/[^a-zA-Z0-9]/g, '_');
    link.download = `SMVITM_Poster_${safeTitle}.png`;
    link.href = dataUrl;
    link.click();
  };

  // Download High-Res PDF using jsPDF
  const handleDownloadPDF = () => {
    const imgData = exportCanvasDataUrl(1.0);
    if (!imgData) return;
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 278);
    const safeTitle = (posterState.studentName || 'achievement').replace(/[^a-zA-Z0-9]/g, '_');
    pdf.save(`SMVITM_Poster_${safeTitle}.pdf`);
  };

  // Save poster handler
  const handleSavePoster = () => {
    const previewDataUrl = exportCanvasDataUrl(0.92);
    if (onSave) {
      onSave({
        edit_data: posterState,
        poster_url: previewDataUrl,
      });
    }
  };

  return (
    <div className="flex flex-col xl:flex-row gap-6 items-start">
      {/* Canvas Viewport */}
      <div className="flex-1 w-full flex flex-col items-center bg-slate-900/95 p-6 rounded-3xl border border-slate-800 shadow-2xl">
        {/* Canvas Toolbar */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-3 py-1 bg-maroon-700/80 text-white text-xs font-semibold rounded-lg">
              <Sparkles className="w-3.5 h-3.5" /> Live Canvas Studio
            </span>
            <span className="text-xs text-slate-400 hidden sm:inline">
              Click &amp; drag photo to reposition
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyIdx <= 0}
              className="p-1.5 bg-slate-800 text-slate-300 hover:text-white rounded-lg disabled:opacity-40 transition"
              title="Undo"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyIdx >= history.length - 1}
              className="p-1.5 bg-slate-800 text-slate-300 hover:text-white rounded-lg disabled:opacity-40 transition"
              title="Redo"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="p-1.5 bg-slate-800 text-slate-300 hover:text-white rounded-lg transition"
                title="Regenerate from Template"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Live Canvas Element */}
        <div className="relative overflow-hidden rounded-2xl shadow-2xl border-4 border-slate-800 bg-white">
          <canvas
            ref={canvasRef}
            width={800}
            height={1060}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            className={`w-full max-w-[500px] h-auto object-contain ${
              dragTarget ? 'cursor-grabbing' : 'cursor-default'
            }`}
          />
        </div>

        {/* Bottom Actions: Save, PNG, PDF */}
        <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-5 mt-4 border-t border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPNG}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl border border-slate-700 transition"
            >
              <FileImage className="w-4 h-4 text-emerald-400" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded-xl border border-slate-700 transition"
            >
              <Download className="w-4 h-4 text-rose-400" />
              Download PDF (Print)
            </button>
          </div>

          <button
            type="button"
            onClick={handleSavePoster}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2 bg-maroon-700 hover:bg-maroon-800 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50"
          >
            {isSaving ? (
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Poster
          </button>
        </div>
      </div>

      {/* Side Editor Controls Panel */}
      <div className="w-full xl:w-96 bg-white border border-slate-200 rounded-3xl p-6 shadow-card shrink-0">
        <h4 className="text-base font-bold text-slate-900 mb-4 flex items-center justify-between font-display">
          <span>Live Poster Controls</span>
          {posterState.type === 'Team' && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              Team
            </span>
          )}
        </h4>

        {/* Tab selection — Original order: Text, Photo, Style */}
        <div className="flex p-1 bg-slate-100 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => setActiveTab('text')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'text' ? 'bg-white text-maroon-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Type className="w-3.5 h-3.5" /> Text
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('photo')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'photo' ? 'bg-white text-maroon-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" /> Photo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('style')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition ${
              activeTab === 'style' ? 'bg-white text-maroon-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Palette className="w-3.5 h-3.5" /> Style
          </button>
        </div>

        {/* Tab 1: Text Fields */}
        {activeTab === 'text' && (
          <div className="space-y-4">
            {posterState.type === 'Team' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Team Name
                </label>
                <input
                  type="text"
                  value={posterState.teamName}
                  onChange={(e) => updatePosterState({ teamName: e.target.value })}
                  placeholder="e.g. CodeCraft Innovators"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {posterState.type === 'Team' ? 'Team Members' : 'Student Name'}
              </label>
              {posterState.type === 'Team' ? (
                <textarea
                  rows={2}
                  value={posterState.studentName}
                  onChange={(e) => updatePosterState({ studentName: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              ) : (
                <input
                  type="text"
                  value={posterState.studentName}
                  onChange={(e) => updatePosterState({ studentName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                USN &amp; Department
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={posterState.studentUsn}
                  onChange={(e) => updatePosterState({ studentUsn: e.target.value })}
                  placeholder="USN"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
                <input
                  type="text"
                  value={posterState.department}
                  onChange={(e) => updatePosterState({ department: e.target.value })}
                  placeholder="Department"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Achievement Title
              </label>
              <textarea
                rows={2}
                value={posterState.title}
                onChange={(e) => updatePosterState({ title: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Position / Award
                </label>
                <input
                  type="text"
                  value={posterState.position}
                  onChange={(e) => updatePosterState({ position: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level
                </label>
                <input
                  type="text"
                  value={posterState.level}
                  onChange={(e) => updatePosterState({ level: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Headline Banner
              </label>
              <input
                type="text"
                value={posterState.congratsText}
                onChange={(e) => updatePosterState({ congratsText: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department Header
              </label>
              <input
                type="text"
                value={posterState.subHeaderText}
                onChange={(e) => updatePosterState({ subHeaderText: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
              />
            </div>
          </div>
        )}

        {/* Tab 2: Photo Adjustments & Options */}
        {activeTab === 'photo' && (
          <div className="space-y-5">
            {/* Photo Source Choice */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Photo Source Choice
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => updatePosterState({ photoSource: 'profile' })}
                  className={`py-2 px-1 text-center rounded-xl text-xs font-semibold border transition ${
                    posterState.photoSource === 'profile'
                      ? 'border-maroon-700 bg-maroon-50 text-maroon-700 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Profile Photo
                </button>
                <button
                  type="button"
                  onClick={() => updatePosterState({ photoSource: 'event' })}
                  className={`py-2 px-1 text-center rounded-xl text-xs font-semibold border transition ${
                    posterState.photoSource === 'event'
                      ? 'border-maroon-700 bg-maroon-50 text-maroon-700 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Event Photo
                </button>
                <button
                  type="button"
                  onClick={() => updatePosterState({ photoSource: 'both' })}
                  className={`py-2 px-1 text-center rounded-xl text-xs font-semibold border transition ${
                    posterState.photoSource === 'both'
                      ? 'border-maroon-700 bg-maroon-50 text-maroon-700 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Both
                </button>
              </div>
            </div>

            {/* Profile Photo Controls */}
            {posterState.photoSource !== 'event' && (
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <span className="text-xs font-bold text-slate-800 block">Profile Photo Settings</span>
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Photo Size Scale</span>
                    <span>{Math.round(posterState.photoScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.6"
                    max="1.5"
                    step="0.05"
                    value={posterState.photoScale}
                    onChange={(e) => updatePosterState({ photoScale: parseFloat(e.target.value) })}
                    className="w-full accent-maroon-700"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Horizontal Position (X)
                    </label>
                    <input
                      type="number"
                      value={posterState.photoX}
                      onChange={(e) => updatePosterState({ photoX: parseInt(e.target.value) || 400 })}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Vertical Position (Y)
                    </label>
                    <input
                      type="number"
                      value={posterState.photoY}
                      onChange={(e) => updatePosterState({ photoY: parseInt(e.target.value) || 390 })}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                    Photo Border Shape
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => updatePosterState({ photoShape: 'circle' })}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-xl border transition ${
                        posterState.photoShape === 'circle'
                          ? 'border-maroon-700 bg-maroon-50 text-maroon-700 font-bold'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      Circular
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePosterState({ photoShape: 'rounded' })}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-xl border transition ${
                        posterState.photoShape === 'rounded'
                          ? 'border-maroon-700 bg-maroon-50 text-maroon-700 font-bold'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      Rounded Square
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Prize / Event Photo Controls */}
            {(posterState.photoSource === 'event' || posterState.photoSource === 'both') && (
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-maroon-700" />
                    Prize / Event Photo
                  </span>
                  {posterState.eventPhotoUrl && (
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      Loaded
                    </span>
                  )}
                </div>

                {/* Selectable Additional Pictures from Achievement */}
                {posterState.additionalPictures && posterState.additionalPictures.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-slate-600 block">
                      Select from achievement pictures ({posterState.additionalPictures.length}):
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {posterState.additionalPictures.map((picUrl, idx) => {
                        const isSelected = posterState.eventPhotoUrl === picUrl;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => updatePosterState({ eventPhotoUrl: picUrl })}
                            className={`relative rounded-xl overflow-hidden aspect-[4/3] border-2 transition ${
                              isSelected
                                ? 'border-maroon-700 ring-2 ring-maroon-700/20'
                                : 'border-slate-200 hover:border-slate-300 opacity-70 hover:opacity-100'
                            }`}
                          >
                            <img src={picUrl} alt={`Achievement pic ${idx + 1}`} className="w-full h-full object-cover" />
                            {isSelected && (
                              <span className="absolute bottom-1 right-1 p-0.5 bg-maroon-700 text-white rounded-md">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {posterState.eventPhotoUrl ? (
                  <div className="space-y-2">
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 h-24 bg-white flex items-center justify-center">
                      <img
                        src={posterState.eventPhotoUrl}
                        alt="Event ceremony"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => eventPhotoFileInputRef.current?.click()}
                        className="flex-1 py-1.5 px-3 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5 text-slate-500" />
                        Replace Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePosterState({ eventPhotoUrl: '', photoSource: 'profile' })}
                        className="py-1.5 px-3 bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl transition flex items-center justify-center gap-1"
                        title="Remove event photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <button
                      type="button"
                      onClick={() => eventPhotoFileInputRef.current?.click()}
                      className="w-full p-3.5 border-2 border-dashed border-slate-300 hover:border-maroon-400 rounded-xl bg-white text-center cursor-pointer transition flex flex-col items-center justify-center gap-1"
                    >
                      <Upload className="w-5 h-5 text-slate-400" />
                      <span className="text-xs font-semibold text-slate-700">Upload Event Photo</span>
                      <span className="text-[10px] text-slate-400">JPG or PNG (max 5 MB)</span>
                    </button>
                  </div>
                )}

                <input
                  ref={eventPhotoFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleEventPhotoUpload}
                  className="hidden"
                />

                {posterState.eventPhotoUrl && (
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                      <span>Event Photo Scale</span>
                      <span>{Math.round(posterState.eventPhotoScale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="1.5"
                      step="0.05"
                      value={posterState.eventPhotoScale}
                      onChange={(e) => updatePosterState({ eventPhotoScale: parseFloat(e.target.value) })}
                      className="w-full accent-maroon-700"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200/80 text-amber-800 text-xs">
              <strong>Tip:</strong> You can also directly click and drag the photo on the canvas with your mouse!
            </div>
          </div>
        )}

        {/* Tab 3: Colors & Fonts */}
        {activeTab === 'style' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Display Font
              </label>
              <select
                value={posterState.fontFamily}
                onChange={(e) => updatePosterState({ fontFamily: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-maroon-500 focus:outline-hidden"
              >
                <option value="Outfit">Outfit (Modern College Display)</option>
                <option value="Inter">Inter (Clean Sans)</option>
                <option value="Georgia">Georgia (Classic Academic)</option>
                <option value="'Times New Roman'">Times New Roman (Traditional)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Primary Brand Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={posterState.primaryColor}
                  onChange={(e) => updatePosterState({ primaryColor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={posterState.primaryColor}
                  onChange={(e) => updatePosterState({ primaryColor: e.target.value })}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Accent Gold / Highlight
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={posterState.accentColor}
                  onChange={(e) => updatePosterState({ accentColor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={posterState.accentColor}
                  onChange={(e) => updatePosterState({ accentColor: e.target.value })}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Canvas Background Tint
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={posterState.bgColor}
                  onChange={(e) => updatePosterState({ bgColor: e.target.value })}
                  className="w-9 h-9 rounded-lg border border-slate-200 cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={posterState.bgColor}
                  onChange={(e) => updatePosterState({ bgColor: e.target.value })}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
