import React, { useState, useRef } from 'react';
import { Camera, UploadCloud, X, Check, AlertCircle } from 'lucide-react';

export const PhotoUpload = ({
  value,
  onChange,
  error,
  label = 'Profile Photograph (Mandatory)',
  required = true,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState(null);
  const inputRef = useRef(null);

  const processFile = (file) => {
    setFileError(null);
    if (!file) return;

    // Check mime type (JPG, JPEG, PNG only)
    const validTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      setFileError('Invalid file format. Only JPG and PNG image files are permitted.');
      return;
    }

    // Check size limit: max 5 MB
    const maxSizeInBytes = 5 * 1024 * 1024;
    if (file.size > maxSizeInBytes) {
      setFileError('File exceeds 5 MB limit. Please choose a smaller image.');
      return;
    }

    // Convert to Data URL for instant live preview and pass raw File for backend upload
    const reader = new FileReader();
    reader.onload = () => {
      onChange(reader.result, file);
    };
    reader.onerror = () => {
      setFileError('Failed to read image file. Please try again.');
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleRemove = (e) => {
    e.stopPropagation();
    onChange('', null);
    setFileError(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const displayError = error || fileError;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-semibold text-slate-800">
          {label} {required && <span className="text-redAccent">*</span>}
        </label>
        {value && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            <Check className="w-3 h-3" /> Photo Attached
          </span>
        )}
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`relative group cursor-pointer flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl border-2 border-dashed transition-all duration-200 bg-slate-50/50 hover:bg-slate-50 ${
          isDragging
            ? 'border-maroon-600 bg-maroon-50/40'
            : displayError
            ? 'border-rose-400 bg-rose-50/20'
            : value
            ? 'border-emerald-300 bg-white'
            : 'border-slate-300 hover:border-maroon-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          onChange={handleInputChange}
          className="hidden"
          id="photo-upload-input"
        />

        {/* Circular Preview */}
        <div className="relative shrink-0 w-24 h-24 rounded-full border-2 border-slate-200 overflow-hidden shadow-sm bg-white flex items-center justify-center group-hover:scale-102 transition-transform">
          {value ? (
            <img
              src={value}
              alt="Profile Preview"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-slate-400">
              <Camera className="w-8 h-8 stroke-1.5" />
              <span className="text-[10px] font-semibold mt-1 uppercase tracking-wider text-slate-400">Photo</span>
            </div>
          )}

          {value && (
            <button
              type="button"
              onClick={handleRemove}
              className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity duration-200"
              title="Change or remove photo"
            >
              <X className="w-6 h-6 text-white" />
            </button>
          )}
        </div>

        {/* Instructions & Drag Box */}
        <div className="flex-1 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-sm font-semibold text-slate-800">
            <UploadCloud className="w-4 h-4 text-maroon-700" />
            <span>Click to upload or drag &amp; drop</span>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Standard passport / identification photo. Supported formats: <strong className="text-slate-700 font-medium">JPG, PNG</strong> (Max 5 MB).
          </p>
          <div className="mt-2 text-[11px] font-medium text-slate-400 flex items-center justify-center sm:justify-start gap-2">
            <span>• Circular cropped preview</span>
            <span>• Mandatory for student ID card &amp; verification</span>
          </div>
        </div>
      </div>

      {displayError && (
        <div className="flex items-center gap-1.5 text-xs text-rose-600 font-medium mt-1 animate-fadeIn">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}
    </div>
  );
};
