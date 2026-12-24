import React, { useState, useRef } from 'react';
import { FileUp, FileText, Image as ImageIcon, X, AlertCircle, CheckCircle2 } from 'lucide-react';

export const FileUpload = ({
  value, // file URL / data URL
  fileName = '',
  onChange,
  error,
  label = 'Certificate / Document Evidence',
  required = true,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState(null);
  const inputRef = useRef(null);

  const isPdf = (name = '', val = '') => {
    return name.toLowerCase().endsWith('.pdf') || (typeof val === 'string' && val.startsWith('data:application/pdf'));
  };

  const processFile = (file) => {
    setFileError(null);
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      setFileError('Invalid format. Please upload a PDF, JPG, or PNG document.');
      return;
    }

    const maxSize = 5 * 1024 * 1024; // 5 MB
    if (file.size > maxSize) {
      setFileError('File exceeds 5 MB limit. Please optimize the certificate size.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      onChange({
        url: reader.result,
        name: file.name,
        size: (file.size / 1024 / 1024).toFixed(2) + ' MB',
        type: file.type,
        file,
      });
    };
    reader.onerror = () => {
      setFileError('Error reading file. Please try again.');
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

  const handleRemove = (e) => {
    e.stopPropagation();
    onChange(null);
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
            <CheckCircle2 className="w-3.5 h-3.5" /> Certificate Attached
          </span>
        )}
      </div>

      {!value ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-2xl transition bg-slate-50/60 hover:bg-slate-50 text-center ${
            isDragging
              ? 'border-maroon-600 bg-maroon-50/40'
              : displayError
              ? 'border-rose-400 bg-rose-50/20'
              : 'border-slate-300 hover:border-maroon-500'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={(e) => e.target.files && processFile(e.target.files[0])}
            className="hidden"
          />
          <div className="p-3 bg-white shadow-xs rounded-xl text-maroon-700 mb-3 border border-slate-100">
            <FileUp className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Click to upload or drag &amp; drop certificate
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Accepts PDF, JPG, or PNG (Maximum file size: 5 MB)
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between p-3.5 bg-white border border-slate-200 rounded-2xl shadow-xs">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-12 h-12 rounded-xl bg-maroon-50 text-maroon-700 flex items-center justify-center shrink-0 border border-maroon-100">
              {isPdf(fileName, value) ? (
                <FileText className="w-6 h-6 text-rose-700" />
              ) : (
                <ImageIcon className="w-6 h-6 text-maroon-700" />
              )}
            </div>
            <div className="truncate">
              <p className="text-sm font-semibold text-slate-800 truncate">
                {fileName || 'Uploaded_Certificate.pdf'}
              </p>
              <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                <span>{isPdf(fileName, value) ? 'PDF Document' : 'Image File'}</span>
                <span>•</span>
                <span className="text-emerald-700 font-medium">Ready for submission</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRemove}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
            title="Remove and select another file"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {displayError && (
        <div className="flex items-center gap-1.5 text-xs text-rose-600 font-medium mt-1">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}
    </div>
  );
};
