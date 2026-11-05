/**
 * Certificate Reader Service
 * Client-side extraction service using Tesseract.js (lazy-loaded) and pdf.js.
 * Encapsulated in readCertificate(file, onProgress).
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseCertificateText } from '../utils/certificateParser';

// Configure pdfjs worker in Vite
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;
  } catch {
    // Fallback if needed
  }
}

/**
 * Reads and analyzes certificate file (PDF, JPG, PNG, SVG).
 * @param {File|Blob|string|object} fileInput - Uploaded file or data URL object
 * @param {Function} [onProgress] - Optional progress callback ({ step, progress, message })
 * @returns {Promise<{ rawText: string, fields: object, confidence: object, previewUrl: string, error?: string }>}
 */
export async function readCertificate(fileInput, onProgress) {
  const notify = (step, progress, message) => {
    if (typeof onProgress === 'function') {
      try {
        onProgress({ step, progress, message });
      } catch {
        // ignore callback error
      }
    }
  };

  notify('start', 10, 'Initializing certificate reader...');

  let file = fileInput;
  let fileDataUrl = '';
  let fileName = '';
  let fileType = '';

  if (fileInput && typeof fileInput === 'object') {
    if (fileInput.file instanceof File || fileInput.file instanceof Blob) {
      file = fileInput.file;
      fileDataUrl = fileInput.url || '';
      fileName = fileInput.name || file.name || '';
      fileType = fileInput.type || file.type || '';
    } else if (fileInput instanceof File || fileInput instanceof Blob) {
      file = fileInput;
      fileName = file.name || '';
      fileType = file.type || '';
    } else if (fileInput.url) {
      fileDataUrl = fileInput.url;
      fileName = fileInput.name || '';
      fileType = fileInput.type || '';
    }
  } else if (typeof fileInput === 'string') {
    fileDataUrl = fileInput;
  }

  const isPdf =
    fileType === 'application/pdf' ||
    fileName.toLowerCase().endsWith('.pdf') ||
    (typeof fileDataUrl === 'string' && fileDataUrl.startsWith('data:application/pdf'));

  const isSvg =
    fileType.includes('svg') ||
    fileName.toLowerCase().endsWith('.svg') ||
    (typeof fileDataUrl === 'string' && fileDataUrl.startsWith('data:image/svg+xml'));

  let rawText = '';
  let previewUrl = fileDataUrl || '';

  try {
    // --- CASE 1: SVG Certificate (e.g. mock data or vector certificate) ---
    if (isSvg) {
      notify('reading', 40, 'Reading vector certificate text...');
      if (fileDataUrl) {
        previewUrl = fileDataUrl;
        const decoded = decodeURIComponent(fileDataUrl);
        // Extract text elements from SVG
        rawText = decoded.replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/\s+/g, ' ');
      } else if (file instanceof Blob) {
        const text = await file.text();
        previewUrl = URL.createObjectURL(file);
        rawText = text.replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/\s+/g, ' ');
      }
      notify('done', 100, 'Details extracted');
    }

    // --- CASE 2: PDF Document ---
    else if (isPdf) {
      notify('reading', 25, 'Loading PDF document...');
      let arrayBuffer;
      if (file instanceof Blob) {
        arrayBuffer = await file.arrayBuffer();
        if (!previewUrl) {
          previewUrl = URL.createObjectURL(file);
        }
      } else if (fileDataUrl && fileDataUrl.startsWith('data:')) {
        const base64 = fileDataUrl.split(',')[1];
        const binary = atob(base64);
        const len = binary.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        arrayBuffer = bytes.buffer;
      }

      if (arrayBuffer) {
        notify('reading', 40, 'Extracting PDF text layer...');
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(1);

        // Render page 1 to canvas for image preview & potential OCR
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport }).promise;

        // Use canvas rendering as preview image
        try {
          previewUrl = canvas.toDataURL('image/png');
        } catch {
          // keep existing previewUrl
        }

        // Try extracting embedded text layer
        const textContent = await page.getTextContent();
        const extractedStrings = textContent.items.map((item) => item.str || '').filter(Boolean);
        const pdfText = extractedStrings.join(' ');

        if (pdfText && pdfText.trim().length > 30) {
          rawText = pdfText;
          notify('parsing', 90, 'Finding details...');
        } else {
          // Scanned PDF with no embedded text: run OCR on canvas!
          notify('ocr', 50, 'Running OCR scan on PDF page...');
          rawText = await runTesseractOcr(canvas, notify);
        }
      }
    }

    // --- CASE 3: Image File (JPG, PNG, WebP) ---
    else {
      notify('reading', 30, 'Preparing certificate image...');
      let imageSource = file;

      if (!previewUrl && file instanceof Blob) {
        previewUrl = URL.createObjectURL(file);
        imageSource = file;
      } else if (fileDataUrl) {
        previewUrl = fileDataUrl;
        imageSource = fileDataUrl;
      }

      notify('ocr', 45, 'Scanning text from certificate...');
      rawText = await runTesseractOcr(imageSource, notify);
    }

    notify('parsing', 95, 'Finding details...');
    const parsed = parseCertificateText(rawText);

    notify('done', 100, 'Certificate read successfully');
    return {
      ...parsed,
      previewUrl: previewUrl || fileDataUrl || '',
    };
  } catch (err) {
    console.warn('Certificate extraction encountered an error:', err);
    notify('error', 100, 'Could not read certificate text automatically');

    // Never block user: return empty fields with low confidence
    return {
      rawText: rawText || '',
      fields: {
        title: '',
        category: 'Technical',
        level: 'College',
        position: '',
        date: '',
        studentName: '',
        description: '',
      },
      confidence: {
        title: 'Low',
        category: 'Low',
        level: 'Low',
        position: 'Low',
        date: 'Low',
        studentName: 'Low',
      },
      previewUrl: previewUrl || fileDataUrl || '',
      error: 'We could not read this certificate clearly. Please fill in the details below.',
    };
  }
}

/**
 * Helper to run lazy-loaded Tesseract.js OCR
 */
async function runTesseractOcr(imageSource, notify) {
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && notify) {
          const p = Math.min(85, Math.round(50 + (m.progress || 0) * 35));
          notify('ocr', p, 'Scanning text with OCR...');
        }
      },
    });

    const ret = await worker.recognize(imageSource);
    await worker.terminate();
    return ret.data?.text || '';
  } catch (err) {
    console.warn('Tesseract OCR error:', err);
    return '';
  }
}
