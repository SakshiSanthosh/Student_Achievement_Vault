'use strict';

const { supabase, supabaseAdmin } = require('./client');
const env = require('../../config/env');
const logger = require('../../utils/logger');

/**
 * Supabase Storage Integration Service
 * Manages certificate, profile photo, and poster uploads via Supabase Storage buckets.
 * Co-exists with Google Drive REST API to provide seamless migration capabilities.
 */

const BUCKETS = Object.freeze({
  CERTIFICATES: 'certificates',
  PROFILE_PHOTOS: 'profile-photos',
  POSTERS: 'posters',
});

const storageService = {
  BUCKETS,

  /**
   * Uploads a file buffer to a target Supabase Storage bucket.
   *
   * @param {Object} params
   * @param {string} params.bucket - Target bucket name ('certificates', 'profile-photos', 'posters')
   * @param {string} params.path - Destination object path (e.g. 'cert_10_1732958400.pdf')
   * @param {Buffer} params.buffer - File buffer
   * @param {string} params.mimeType - File content type
   * @param {boolean} [params.upsert=false] - Whether to overwrite existing file
   */
  async uploadFile({ bucket, path, buffer, mimeType, upsert = false }) {
    const client = supabaseAdmin || supabase;
    if (!client) {
      throw new Error('Supabase Storage client is unconfigured.');
    }

    const { data, error } = await client.storage
      .from(bucket)
      .upload(path, buffer, {
        contentType: mimeType,
        upsert,
      });

    if (error) {
      logger.error(`Supabase Storage upload failed for bucket "${bucket}", path "${path}":`, error);
      throw new Error(`Storage upload failed: ${error.message}`);
    }

    logger.info(`File uploaded successfully to Supabase Storage: [${bucket}] ${path}`);
    return {
      bucket,
      path: data.path,
      id: data.id || data.path,
      fullPath: data.fullPath,
    };
  },

  /**
   * Generates a time-limited signed URL for private bucket downloads.
   * Default expiration: 3600 seconds (1 hour).
   */
  async getSignedUrl(bucket, path, expiresInSeconds = 3600) {
    const client = supabaseAdmin || supabase;
    if (!client) throw new Error('Supabase Storage client is unconfigured.');

    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(path, expiresInSeconds);

    if (error) {
      logger.error(`Failed to create signed URL for [${bucket}] ${path}:`, error);
      throw error;
    }

    return data.signedUrl;
  },

  /**
   * Returns a public URL for public bucket objects (e.g. published posters).
   */
  getPublicUrl(bucket, path) {
    const client = supabaseAdmin || supabase;
    if (!client) return '';

    const { data } = client.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  },

  /**
   * Downloads a file stream / buffer from Supabase Storage.
   */
  async downloadFile(bucket, path) {
    const client = supabaseAdmin || supabase;
    if (!client) throw new Error('Supabase Storage client is unconfigured.');

    const { data, error } = await client.storage
      .from(bucket)
      .download(path);

    if (error) {
      logger.error(`Download failed for [${bucket}] ${path}:`, error);
      throw error;
    }

    return data;
  },

  /**
   * Parses sb:<bucket>/<path> or Supabase storage public/sign URLs into { bucket, path }.
   */
  parseFileRef(fileRef) {
    if (!fileRef || typeof fileRef !== 'string') return null;
    const str = fileRef.trim();

    if (str.startsWith('sb:')) {
      const cleaned = decodeURIComponent(str.slice(3));
      const slashIdx = cleaned.indexOf('/');
      if (slashIdx > 0) {
        const bucket = cleaned.slice(0, slashIdx);
        const path = cleaned.slice(slashIdx + 1);
        if (Object.values(BUCKETS).includes(bucket) && path) {
          return { bucket, path };
        }
      }
    }

    const storageMatch = str.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?]+)/);
    if (storageMatch) {
      const bucket = storageMatch[1];
      const path = decodeURIComponent(storageMatch[2]);
      if (Object.values(BUCKETS).includes(bucket) && path) {
        return { bucket, path };
      }
    }

    return null;
  },

  /**
   * Resolves a storage file reference (sb: or legacy Supabase Storage URL) to a time-limited signed URL.
   * Preserves external links (Google Drive, data URLs, etc.).
   */
  async resolveAccessibleUrl(fileRef, expiresInSeconds = 3600) {
    if (!fileRef || typeof fileRef !== 'string') return null;
    const parsed = this.parseFileRef(fileRef);
    if (parsed) {
      try {
        return await this.getSignedUrl(parsed.bucket, parsed.path, expiresInSeconds);
      } catch (err) {
        logger.warn(`Failed to resolve signed URL for [${parsed.bucket}] ${parsed.path}:`, err.message);
        return null;
      }
    }
    return fileRef;
  },

  /**
   * Deletes a file from Supabase Storage.
   */
  async deleteFile(bucket, path) {
    const client = supabaseAdmin || supabase;
    if (!client) throw new Error('Supabase Storage client is unconfigured.');

    const { data, error } = await client.storage
      .from(bucket)
      .remove([path]);

    if (error) {
      logger.error(`Delete failed for [${bucket}] ${path}:`, error);
      throw error;
    }

    return data;
  },
};

module.exports = storageService;
