/**
 * shareService.js
 * Generates mock share links, default captions, and manages per-poster share history.
 *
 * NOTE FOR PRODUCTION:
 * Real social-media preview cards (image thumbnails, Open Graph tags) require:
 *   1. A hosted poster image URL (not a data-URI).
 *   2. Server-rendered <meta property="og:image"> tags on the shared-poster page.
 * Once a backend is connected, replace `getShareLink` to return the real hosted URL
 * and serve proper OG tags on `/share/poster/:id`.
 */

import { getFromStorage, saveToStorage } from './storage';
import { userService } from './userService';
import { achievementService } from './achievementService';

const SHARE_HISTORY_KEY = 'smvitm_vault_share_history';

/**
 * Build a mock public URL for a saved poster.
 * In production this would point to a server-hosted page with Open Graph tags.
 */
export const getShareLink = (posterId) => {
  const origin = window.location.origin;
  return `${origin}/share/poster/${posterId}`;
};

/**
 * Build an auto-filled caption string from poster edit_data.
 * Works for both Individual and Team achievements.
 */
export const getDefaultCaption = (poster) => {
  if (!poster || !poster.edit_data) return '';
  const d = poster.edit_data;

  const isTeam = d.type === 'Team';
  const nameOrTeam = isTeam
    ? (d.teamName ? `Team "${d.teamName}" (${d.studentName})` : d.studentName)
    : d.studentName;

  const position = d.position || 'an outstanding achievement';
  const title = d.title || 'the event';
  const level = d.level || '';
  const department = d.department || 'SMVITM';

  const levelSuffix = level ? ` (${level})` : '';

  return (
    `Congratulations ${nameOrTeam} on winning ${position} at ${title}${levelSuffix}! ` +
    `Proud moment for ${department}, SMVITM. ` +
    `#SMVITM #StudentAchievement`
  );
};

/**
 * Get the share history entries for a specific poster.
 * Returns an array of { platform, shared_at } objects.
 */
export const getShareHistory = (posterId) => {
  const all = getFromStorage(SHARE_HISTORY_KEY, {});
  return all[posterId] || [];
};

/**
 * Record a share action for a poster.
 */
export const addShareEntry = (posterId, platform) => {
  const all = getFromStorage(SHARE_HISTORY_KEY, {});
  if (!all[posterId]) all[posterId] = [];
  all[posterId].unshift({
    platform,
    shared_at: new Date().toISOString(),
  });
  // Keep at most 50 entries per poster
  if (all[posterId].length > 50) all[posterId].length = 50;
  saveToStorage(SHARE_HISTORY_KEY, all);
};

/**
 * Helper: convert a canvas data-URI to a Blob.
 */
export const dataUriToBlob = (dataUri) => {
  if (!dataUri) return null;
  try {
    const parts = dataUri.split(',');
    const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/png';
    const byteString = atob(parts[1]);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mime });
  } catch {
    return null;
  }
};

/**
 * Helper: convert data-URI to a File object for the Web Share API.
 */
export const dataUriToFile = (dataUri, filename = 'SMVITM_Poster.png') => {
  const blob = dataUriToBlob(dataUri);
  if (!blob) return null;
  return new File([blob], filename, { type: blob.type });
};

/**
 * Extract recipient student emails for a poster (Individual or Team members).
 */
export const getPosterRecipientEmails = (poster) => {
  if (!poster) return [];
  const emails = [];
  const achId = poster.achievement_id;
  const allUsers = userService.getUsers();

  // If edit_data contains members
  if (poster.edit_data?.members && Array.isArray(poster.edit_data.members)) {
    poster.edit_data.members.forEach((m) => {
      const u = allUsers.find(user => user.user_id === m.user_id || user.usn_or_emp_id === m.usn);
      if (u && u.email && !emails.includes(u.email)) {
        emails.push(u.email);
      } else if (m.usn) {
        const fallback = `${m.usn.toLowerCase()}@sode-edu.in`;
        if (!emails.includes(fallback)) emails.push(fallback);
      }
    });
  }

  // If still empty or individual, try matching achievement
  if (emails.length === 0 && achId) {
    const ach = achievementService.getAchievementById(achId);
    if (ach) {
      if (ach.members && Array.isArray(ach.members) && ach.members.length > 0) {
        ach.members.forEach((m) => {
          const u = allUsers.find(user => user.user_id === m.user_id || user.usn_or_emp_id === m.usn);
          if (u && u.email && !emails.includes(u.email)) {
            emails.push(u.email);
          } else if (m.usn) {
            const fallback = `${m.usn.toLowerCase()}@sode-edu.in`;
            if (!emails.includes(fallback)) emails.push(fallback);
          }
        });
      } else if (ach.student_id) {
        const u = allUsers.find(user => user.user_id === ach.student_id);
        if (u && u.email && !emails.includes(u.email)) {
          emails.push(u.email);
        } else if (ach.student_usn) {
          emails.push(`${ach.student_usn.toLowerCase()}@sode-edu.in`);
        }
      }
    }
  }

  // Fallback from edit_data
  if (emails.length === 0 && poster.edit_data?.studentUsn) {
    emails.push(`${poster.edit_data.studentUsn.toLowerCase()}@sode-edu.in`);
  }

  return emails;
};

/**
 * Mock email sender service function for posters.
 * Simulates API request and logs into poster share history.
 */
export const sendPosterEmail = async (posterId, { to, cc, subject, message, includeLink, sendCopy }) => {
  // Simulate brief network delay
  await new Promise((resolve) => setTimeout(resolve, 600));
  const toList = Array.isArray(to) ? to : (to ? [to] : []);
  const count = toList.length;
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  addShareEntry(posterId, `Emailed to ${count} recipient${count === 1 ? '' : 's'} - ${dateStr}`);
  return { success: true, count };
};

