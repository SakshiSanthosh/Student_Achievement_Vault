import { getFromStorage, saveToStorage } from './storage';
import { achievementService } from './achievementService';
import { apiClient } from './apiClient';
import { sanitizeDemoDisplayText } from '../utils/authSessionHelpers';

const SHARE_HISTORY_KEY = 'smvitm_vault_share_history';

export const getShareLink = (posterId) => {
  const origin = window.location.origin;
  return `${origin}/share/poster/${posterId}`;
};

export const getDefaultCaption = (poster) => {
  if (!poster || !poster.edit_data) return '';
  const d = poster.edit_data;

  const isTeam = d.type === 'Team';
  const cleanStudentName = sanitizeDemoDisplayText(d.studentName || '');
  const cleanTeamName = sanitizeDemoDisplayText(d.teamName || '');
  const nameOrTeam = isTeam
    ? (cleanTeamName ? `Team "${cleanTeamName}" (${cleanStudentName})` : cleanStudentName)
    : cleanStudentName;

  const position = d.position || 'an outstanding achievement';
  const title = sanitizeDemoDisplayText(d.title || '') || 'the event';
  const level = d.level || '';
  const department = d.department || 'SMVITM';
  const levelSuffix = level ? ` (${level})` : '';

  return (
    `Congratulations ${nameOrTeam} on winning ${position} at ${title}${levelSuffix}! ` +
    `Proud moment for ${department}, SMVITM. ` +
    `#SMVITM #StudentAchievement`
  );
};

export const getShareHistory = (posterId) => {
  const all = getFromStorage(SHARE_HISTORY_KEY, {});
  return all[posterId] || [];
};

export const addShareEntry = (posterId, platform) => {
  const all = getFromStorage(SHARE_HISTORY_KEY, {});
  if (!all[posterId]) all[posterId] = [];
  all[posterId].unshift({
    platform,
    shared_at: new Date().toISOString(),
  });
  if (all[posterId].length > 50) all[posterId].length = 50;
  saveToStorage(SHARE_HISTORY_KEY, all);
};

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

export const dataUriToFile = (dataUri, filename = 'SMVITM_Poster.png') => {
  const blob = dataUriToBlob(dataUri);
  if (!blob) return null;
  return new File([blob], filename, { type: blob.type });
};

export const getPosterRecipientEmails = async (poster) => {
  if (!poster) return [];
  const emails = [];

  if (poster.edit_data?.members && Array.isArray(poster.edit_data.members)) {
    poster.edit_data.members.forEach((m) => {
      if (m.email && !emails.includes(m.email)) {
        emails.push(m.email);
      }
    });
  }

  if (emails.length === 0 && poster.achievement_id) {
    try {
      const ach = await achievementService.getAchievementById(poster.achievement_id);
      if (ach?.members && Array.isArray(ach.members)) {
        ach.members.forEach((m) => {
          if (m.email && !emails.includes(m.email)) emails.push(m.email);
        });
      }
    } catch {
      // ignore if unavailable
    }
  }

  return emails;
};

export const sendPosterEmail = async (posterId, { to, cc, subject, message, includeLink, sendCopy }) => {
  const ccStr = Array.isArray(cc) ? cc.join(',') : cc;
  const res = await apiClient.post(`/posters/${posterId}/email`, {
    to,
    cc: ccStr || undefined,
    subject,
    message,
    includeLink,
    sendCopy,
  });

  const count = res?.count || (Array.isArray(to) ? to.length : 1);
  const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  addShareEntry(posterId, `Emailed to ${count} recipient${count === 1 ? '' : 's'} - ${dateStr}`);
  return res;
};
