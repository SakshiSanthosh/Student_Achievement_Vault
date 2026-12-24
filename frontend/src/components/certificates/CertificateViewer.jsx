import React, { useState } from 'react';
import JSZip from 'jszip';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  Maximize2,
  Minimize2,
  FileText,
  CheckCircle2,
  Archive,
  Layers,
} from 'lucide-react';

export const CertificateViewer = ({
  certificateUrl,
  certificateUrls,
  certificateName = 'Certificate_Document',
  studentName = 'Student',
  title = 'Achievement Certificate',
  allowDownload = true,
  emptyMessage = 'No certificate document attached.',
  className = '',
}) => {
  // Normalize certificate list (support both single certificateUrl and array certificateUrls)
  const allCerts = React.useMemo(() => {
    if (Array.isArray(certificateUrls) && certificateUrls.length > 0) {
      return certificateUrls.map((c, i) => {
        if (typeof c === 'string') {
          return { url: c, name: `Certificate_${i + 1}` };
        }
        return { url: c.url || c, name: c.name || `Certificate_${i + 1}` };
      });
    }
    if (certificateUrl) {
      return [{ url: certificateUrl, name: certificateName }];
    }
    return [];
  }, [certificateUrl, certificateUrls, certificateName]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const activeCert = allCerts[currentIndex] || allCerts[0];
  const activeUrl = activeCert?.url || '';
  const activeName = activeCert?.name || certificateName;

  const driveMatch =
    typeof activeUrl === 'string'
      ? activeUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([^/&?#]+)/i)
      : null;
  const isDriveLink = Boolean(driveMatch);
  const displayUrl = isDriveLink
    ? `https://drive.google.com/file/d/${driveMatch[1]}/preview`
    : activeUrl;

  const isPdf =
    typeof activeUrl === 'string' &&
    (activeUrl.split('?')[0].toLowerCase().endsWith('.pdf') ||
     activeUrl.startsWith('data:application/pdf'));
  const renderInFrame = isPdf || isDriveLink;

  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.25, 2.5));
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.25, 0.5));
  const handleRotate = () => setRotation(prev => (prev + 90) % 360);
  const handleReset = () => {
    setScale(1);
    setRotation(0);
  };

  const handleDownloadSingle = () => {
    if (!activeUrl) return;
    const link = document.createElement('a');
    link.href = activeUrl;
    link.download = activeName.includes('.') ? activeName : `${activeName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAllZip = async () => {
    if (allCerts.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < allCerts.length; i++) {
        const item = allCerts[i];
        const url = item.url;
        let ext = '.png';
        if (url.includes('data:application/pdf') || url.endsWith('.pdf')) ext = '.pdf';
        else if (url.includes('data:image/jpeg') || url.endsWith('.jpg') || url.endsWith('.jpeg')) ext = '.jpg';
        else if (url.includes('data:image/svg+xml') || url.endsWith('.svg')) ext = '.svg';

        const fileName = (item.name || `Certificate_${i + 1}`).replace(/[^a-zA-Z0-9_\-.]/g, '_');
        const finalName = fileName.includes('.') ? fileName : `${fileName}${ext}`;

        if (url.startsWith('data:')) {
          const commaIdx = url.indexOf(',');
          const base64Data = url.substring(commaIdx + 1);
          zip.file(finalName, base64Data, { base64: true });
        } else {
          try {
            const resp = await fetch(url);
            const blob = await resp.blob();
            zip.file(finalName, blob);
          } catch {
            zip.file(finalName, url);
          }
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const downloadLink = document.createElement('a');
      downloadLink.href = URL.createObjectURL(zipBlob);
      const safeTitle = (title || 'Certificates').replace(/[^a-zA-Z0-9_\-]/g, '_');
      downloadLink.download = `${safeTitle}_All_Certificates.zip`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
    } catch (err) {
      console.error('Failed to create ZIP:', err);
    } finally {
      setIsZipping(false);
    }
  };

  if (allCerts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 bg-slate-50 border border-slate-200 rounded-2xl text-slate-500 text-center">
        <FileText className="w-12 h-12 stroke-1 mb-2 text-slate-300" />
        <p className="text-sm font-medium">{emptyMessage}</p>
      </div>
    );
  }

  const viewerContent = (
    <div className={`relative flex flex-col bg-slate-900 rounded-2xl overflow-hidden shadow-card border border-slate-800 ${className}`}>
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-950/90 text-white border-b border-slate-800/80 z-10 backdrop-blur-xs">
        <div className="flex items-center gap-2 truncate pr-2">
          <span className="p-1 rounded bg-maroon-700/80 text-white text-[10px] font-bold uppercase tracking-wider">
            {isPdf ? 'PDF DOC' : 'IMAGE'}
          </span>
          <span className="text-xs font-semibold text-slate-200 truncate max-w-[200px] sm:max-w-[320px]">
            {activeName}
          </span>
          {allCerts.length > 1 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-college-gold border border-slate-700">
              {currentIndex + 1} of {allCerts.length}
            </span>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {!renderInFrame && (
            <>
              <button
                type="button"
                onClick={handleZoomOut}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono text-slate-400 px-1">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRotate}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition"
                title="Rotate 90°"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
              >
                Reset
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen(prev => !prev)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition ml-1"
            title={isFullscreen ? 'Exit Fullscreen' : 'View Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {allowDownload && (
            <div className="flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-maroon-700 hover:bg-maroon-600 text-white text-xs font-semibold rounded-lg shadow-xs transition"
                title={`Download ${activeName}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Download</span>
              </button>

              {allCerts.length > 1 && (
                <button
                  type="button"
                  onClick={handleDownloadAllZip}
                  disabled={isZipping}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-college-gold hover:bg-amber-400 text-maroon-950 text-xs font-bold rounded-lg shadow-xs transition disabled:opacity-50"
                  title="Download all certificates as a ZIP archive"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{isZipping ? 'Zipping...' : 'Download all (ZIP)'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Multiple Certificates Selector Tab Strip */}
      {allCerts.length > 1 && (
        <div className="flex items-center gap-1.5 px-4 py-2 bg-slate-950/60 border-b border-slate-800 overflow-x-auto">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1 shrink-0">
            <Layers className="w-3 h-3 text-college-gold" /> Certificates:
          </span>
          {allCerts.map((cert, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                setScale(1);
                setRotation(0);
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition shrink-0 flex items-center gap-1 ${
                currentIndex === idx
                  ? 'bg-maroon-700 text-white shadow-xs'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
              }`}
            >
              <span>{idx + 1}.</span>
              <span className="max-w-[120px] truncate">{cert.name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Main Canvas / Viewer Frame */}
      <div className="relative flex-1 min-h-[380px] max-h-[600px] overflow-auto flex flex-col items-center justify-center p-4 bg-slate-950/50 gap-3">
        {renderInFrame ? (
          <>
            <iframe
              src={displayUrl}
              title={title}
              className="w-full h-[500px] rounded-lg border-0 bg-white"
            />
            {isDriveLink && (
              <a
                href={activeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline"
              >
                Open Google Drive Document in New Tab
              </a>
            )}
          </>
        ) : (
          <div className="flex items-center justify-center transition-transform duration-200">
            <img
              src={displayUrl}
              alt={`${studentName} - ${title}`}
              style={{
                transform: `scale(${scale}) rotate(${rotation}deg)`,
                transformOrigin: 'center center',
              }}
              className="max-w-full max-h-[500px] object-contain rounded-lg shadow-2xl transition-transform duration-150"
            />
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="px-4 py-2 bg-slate-900 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
        <span className="flex items-center gap-1 text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Official Institutional Evidence</span>
        </span>
        <span>
          Recipient: <strong className="text-slate-200">{studentName}</strong>
        </span>
      </div>
    </div>
  );

  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-50 p-6 bg-slate-950/80 backdrop-blur-md flex flex-col justify-center animate-fadeIn">
        <div className="max-w-5xl w-full mx-auto h-[90vh] flex flex-col">
          {viewerContent}
        </div>
      </div>
    );
  }

  return viewerContent;
};
