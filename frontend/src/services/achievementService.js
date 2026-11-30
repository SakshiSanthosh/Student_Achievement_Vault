import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storage';
import { INITIAL_ACHIEVEMENTS, INITIAL_TEAM_ACHIEVEMENTS, INITIAL_VERIFICATIONS, COORDINATOR_NAME } from '../data/mockData';
import { apiClient } from './apiClient';

export const achievementService = {
  getAchievements: (filters = {}) => {
    // Background sync with live API
    apiClient.get('/achievements').then((serverAchs) => {
      if (Array.isArray(serverAchs)) {
        saveToStorage(STORAGE_KEYS.ACHIEVEMENTS, serverAchs);
      }
    }).catch(() => {
      // offline fallback
    });

    let list = getFromStorage(STORAGE_KEYS.ACHIEVEMENTS, null);
    let changed = false;

    if (!list) {
      list = [...INITIAL_ACHIEVEMENTS];
      // Ensure all initial team achievements exist in persistent storage on first run
      if (Array.isArray(INITIAL_TEAM_ACHIEVEMENTS)) {
        INITIAL_TEAM_ACHIEVEMENTS.forEach(teamAch => {
          if (!list.some(a => a.achievement_id === teamAch.achievement_id)) {
            list.push(teamAch);
          }
        });
      }
      changed = true;
    }

    // Backfill standard properties for legacy individual records if missing
    list = list.map(a => {
      let itemChanged = false;
      const updated = { ...a };
      if (!updated.type) {
        updated.type = 'Individual';
        itemChanged = true;
      }
      if (updated.team_name === undefined) {
        updated.team_name = '';
        itemChanged = true;
      }
      if (!updated.uploaded_by) {
        updated.uploaded_by = updated.student_id;
        itemChanged = true;
      }
      if (!Array.isArray(updated.members) || updated.members.length === 0) {
        updated.members = [
          {
            user_id: updated.student_id,
            name: updated.student_name,
            usn: updated.student_usn,
            department: updated.student_dept,
            photo_url: updated.student_photo,
            is_lead: true,
          },
        ];
        itemChanged = true;
      }
      if (updated.event_photo_url === undefined) {
        updated.event_photo_url = null;
        itemChanged = true;
      }
      if (!Array.isArray(updated.certificate_urls) || updated.certificate_urls.length === 0) {
        updated.certificate_urls = updated.certificate_url ? [updated.certificate_url] : [];
        itemChanged = true;
      }
      if (!updated.certificate_url && updated.certificate_urls && updated.certificate_urls.length > 0) {
        updated.certificate_url = updated.certificate_urls[0];
        itemChanged = true;
      }
      if (!Array.isArray(updated.additional_picture_urls)) {
        updated.additional_picture_urls = updated.event_photo_url ? [updated.event_photo_url] : [];
        itemChanged = true;
      }
      if (!updated.event_photo_url && updated.additional_picture_urls && updated.additional_picture_urls.length > 0) {
        updated.event_photo_url = updated.additional_picture_urls[0];
        itemChanged = true;
      }
      if (itemChanged) changed = true;
      return updated;
    });

    if (changed) {
      saveToStorage(STORAGE_KEYS.ACHIEVEMENTS, list);
    }

    // Filter by student_id: includes both individual and team achievements they belong to
    if (filters.student_id) {
      list = list.filter(
        a =>
          a.student_id === filters.student_id ||
          (Array.isArray(a.members) && a.members.some(m => m.user_id === filters.student_id))
      );
    }
    if (filters.status && filters.status !== 'All') {
      list = list.filter(a => a.status === filters.status);
    }
    if (filters.category && filters.category !== 'All') {
      list = list.filter(a => a.category === filters.category);
    }
    if (filters.level && filters.level !== 'All') {
      list = list.filter(a => a.level === filters.level);
    }
    if (filters.department && filters.department !== 'All') {
      list = list.filter(a => a.student_dept === filters.department);
    }
    if (filters.type && filters.type !== 'All') {
      list = list.filter(a => (a.type || 'Individual') === filters.type);
    }
    if (filters.student_name && filters.student_name.trim()) {
      const qName = filters.student_name.toLowerCase().trim();
      list = list.filter(a => {
        const members = Array.isArray(a.members) && a.members.length > 0
          ? a.members
          : [{ name: a.student_name }];
        const matchMember = members.some(m => m.name && m.name.toLowerCase().includes(qName));
        const matchDirect = a.student_name && a.student_name.toLowerCase().includes(qName);
        const matchTeam = a.team_name && a.team_name.toLowerCase().includes(qName);
        return matchMember || matchDirect || matchTeam;
      });
    }
    if (filters.student_usn && filters.student_usn.trim()) {
      const qUsn = filters.student_usn.toLowerCase().trim();
      list = list.filter(a => {
        const members = Array.isArray(a.members) && a.members.length > 0
          ? a.members
          : [{ usn: a.student_usn }];
        const matchMember = members.some(m => {
          const usnVal = m.usn || m.usn_or_emp_id || '';
          return usnVal.toLowerCase().includes(qUsn);
        });
        const matchDirect = a.student_usn && a.student_usn.toLowerCase().includes(qUsn);
        return matchMember || matchDirect;
      });
    }
    if (filters.search) {
      const q = filters.search.toLowerCase().trim();
      list = list.filter(a => {
        const members = Array.isArray(a.members) && a.members.length > 0
          ? a.members
          : [{ name: a.student_name, usn: a.student_usn }];
        const matchMembers = members.some(m =>
          (m.name && m.name.toLowerCase().includes(q)) ||
          ((m.usn || m.usn_or_emp_id) && (m.usn || m.usn_or_emp_id).toLowerCase().includes(q))
        );
        return (
          a.title.toLowerCase().includes(q) ||
          (a.student_name && a.student_name.toLowerCase().includes(q)) ||
          (a.student_usn && a.student_usn.toLowerCase().includes(q)) ||
          (a.team_name && a.team_name.toLowerCase().includes(q)) ||
          (a.description && a.description.toLowerCase().includes(q)) ||
          matchMembers
        );
      });
    }

    return list;
  },

  getAchievementById: (id) => {
    const list = achievementService.getAchievements();
    return list.find(a => a.achievement_id === id) || null;
  },

  getAchievementsByStudent: (studentId) => {
    return achievementService.getAchievements({ student_id: studentId });
  },

  addAchievement: async (achievementData, studentUser) => {
    const list = getFromStorage(STORAGE_KEYS.ACHIEVEMENTS, INITIAL_ACHIEVEMENTS);
    const newId = `ACH_${new Date().getFullYear()}_${Date.now().toString().slice(-4)}`;
    const isTeam = achievementData.type === 'Team';

    let membersList = [];
    if (isTeam && Array.isArray(achievementData.members) && achievementData.members.length > 0) {
      membersList = achievementData.members.map(m => ({
        user_id: m.user_id,
        name: m.name,
        usn: m.usn || m.usn_or_emp_id,
        department: m.department,
        photo_url: m.photo_url,
        is_lead: m.user_id === studentUser.user_id,
      }));
      if (!membersList.some(m => m.user_id === studentUser.user_id)) {
        membersList.unshift({
          user_id: studentUser.user_id,
          name: studentUser.name,
          usn: studentUser.usn_or_emp_id,
          department: studentUser.department,
          photo_url: studentUser.photo_url,
          is_lead: true,
        });
      }
    } else {
      membersList = [
        {
          user_id: studentUser.user_id,
          name: studentUser.name,
          usn: studentUser.usn_or_emp_id,
          department: studentUser.department,
          photo_url: studentUser.photo_url,
          is_lead: true,
        },
      ];
    }
    
    const certUrls = Array.isArray(achievementData.certificate_urls) && achievementData.certificate_urls.length > 0
      ? achievementData.certificate_urls
      : (achievementData.certificate_url ? [achievementData.certificate_url] : []);

    const addPicUrls = Array.isArray(achievementData.additional_picture_urls)
      ? achievementData.additional_picture_urls
      : (achievementData.event_photo_url ? [achievementData.event_photo_url] : []);

    let newRecord = {
      achievement_id: newId,
      type: isTeam ? 'Team' : 'Individual',
      team_name: isTeam ? (achievementData.team_name || '') : '',
      uploaded_by: studentUser.user_id,
      student_id: studentUser.user_id,
      student_name: studentUser.name,
      student_usn: studentUser.usn_or_emp_id,
      student_dept: studentUser.department,
      student_photo: studentUser.photo_url,
      members: membersList,
      event_photo_url: addPicUrls[0] || achievementData.event_photo_url || null,
      additional_picture_urls: addPicUrls,
      category: achievementData.category,
      title: achievementData.title,
      description: achievementData.description || '',
      level: achievementData.level,
      position: achievementData.position,
      achievement_date: achievementData.achievement_date,
      certificate_url: certUrls[0] || achievementData.certificate_url || '',
      certificate_urls: certUrls,
      certificate_name: achievementData.certificate_name || 'certificate.pdf',
      status: 'Pending',
      submitted_at: new Date().toISOString(),
    };

    // Await live backend API creation to obtain real database integer ID
    try {
      const serverRes = await apiClient.post('/achievements', {
        title: achievementData.title,
        category: achievementData.category,
        level: achievementData.level,
        position: achievementData.position,
        achievement_date: achievementData.achievement_date,
        description: achievementData.description,
        type: achievementData.type,
        team_name: achievementData.team_name,
        members: achievementData.members,
        certificate_url: certUrls[0] || null,
        event_photo_url: addPicUrls[0] || null,
      });

      if (serverRes && (serverRes.achievement_id || (serverRes.achievement && serverRes.achievement.achievement_id))) {
        const realAch = serverRes.achievement || serverRes;
        newRecord = {
          ...newRecord,
          ...realAch,
          achievement_id: realAch.achievement_id,
        };
      }
    } catch (err) {
      console.warn('Live API sync notice:', err.message);
    }

    const updated = [newRecord, ...list];
    saveToStorage(STORAGE_KEYS.ACHIEVEMENTS, updated);
    return newRecord;
  },

  resubmitAchievement: async (id, updatedData) => {
    const list = getFromStorage(STORAGE_KEYS.ACHIEVEMENTS, INITIAL_ACHIEVEMENTS);
    let updatedRecord = null;
    const certUrls = Array.isArray(updatedData.certificate_urls) && updatedData.certificate_urls.length > 0
      ? updatedData.certificate_urls
      : (updatedData.certificate_url ? [updatedData.certificate_url] : []);

    const addPicUrls = Array.isArray(updatedData.additional_picture_urls)
      ? updatedData.additional_picture_urls
      : (updatedData.event_photo_url ? [updatedData.event_photo_url] : []);

    // Synchronize with live backend resubmit if valid ID
    try {
      if (typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id))) {
        const serverRes = await apiClient.post(`/achievements/${id}/resubmit`, updatedData);
        if (serverRes) {
          updatedRecord = serverRes;
        }
      }
    } catch (err) {
      console.warn('Live API resubmit sync notice:', err.message);
    }

    const updated = list.map(item => {
      if (item.achievement_id === id) {
        const itemCertUrls = certUrls.length > 0 ? certUrls : (item.certificate_urls || [item.certificate_url]);
        const itemAddPicUrls = addPicUrls.length > 0 ? addPicUrls : (item.additional_picture_urls || []);

        const merged = {
          ...item,
          ...updatedData,
          ...(updatedRecord || {}),
          certificate_urls: itemCertUrls,
          certificate_url: itemCertUrls[0] || updatedData.certificate_url || item.certificate_url,
          additional_picture_urls: itemAddPicUrls,
          event_photo_url: itemAddPicUrls[0] || updatedData.event_photo_url || item.event_photo_url || null,
          status: 'Pending',
          resubmitted_at: new Date().toISOString(),
        };
        updatedRecord = merged;
        return merged;
      }
      return item;
    });

    saveToStorage(STORAGE_KEYS.ACHIEVEMENTS, updated);
    return updatedRecord || updated.find(a => a.achievement_id === id);
  },

  verifyAchievement: (achievementId, facultyUser, decision, remarks) => {
    if (!['Verified', 'Rejected'].includes(decision)) {
      throw new Error('Decision must be either Verified or Rejected.');
    }
    if (decision === 'Rejected' && (!remarks || remarks.trim() === '')) {
      throw new Error('Coordinator remarks are MANDATORY when rejecting an achievement.');
    }

    // Update achievement status
    const achievements = getFromStorage(STORAGE_KEYS.ACHIEVEMENTS, INITIAL_ACHIEVEMENTS);
    const updatedAchievements = achievements.map(ach => {
      if (ach.achievement_id === achievementId) {
        return {
          ...ach,
          status: decision,
        };
      }
      return ach;
    });
    saveToStorage(STORAGE_KEYS.ACHIEVEMENTS, updatedAchievements);

    // Save verification log
    const verifications = getFromStorage(STORAGE_KEYS.VERIFICATIONS, INITIAL_VERIFICATIONS);
    const newVerification = {
      verification_id: `VER_${Date.now()}`,
      achievement_id: achievementId,
      verified_by: facultyUser.user_id,
      faculty_name: facultyUser.name,
      decision: decision,
      remarks: remarks ? remarks.trim() : (decision === 'Verified' ? 'Approved by coordinator.' : ''),
      verified_at: new Date().toISOString(),
    };

    // Filter out existing verification for this achievement if re-verified
    const updatedVerifications = [
      newVerification,
      ...verifications.filter(v => v.achievement_id !== achievementId),
    ];
    saveToStorage(STORAGE_KEYS.VERIFICATIONS, updatedVerifications);

    // Forward verification decision to backend atomic RPC
    apiClient.post(`/verification/${achievementId}/decide`, {
      decision,
      remarks: remarks ? remarks.trim() : (decision === 'Verified' ? 'Approved by coordinator.' : ''),
    }).catch(err => {
      console.warn('Live RPC verification sync notice:', err.message);
    });

    return {
      achievement: updatedAchievements.find(a => a.achievement_id === achievementId),
      verification: newVerification,
    };
  },

  getVerifications: (achievementId = null) => {
    let list = getFromStorage(STORAGE_KEYS.VERIFICATIONS, INITIAL_VERIFICATIONS);
    let changed = false;
    list = list.map(v => {
      if (v.faculty_name === 'Prof. Sandesh Kumar' || v.verified_by === 'USR_FAC_01') {
        if (v.faculty_name !== COORDINATOR_NAME) {
          changed = true;
          return { ...v, faculty_name: COORDINATOR_NAME };
        }
      }
      return v;
    });
    if (changed) {
      saveToStorage(STORAGE_KEYS.VERIFICATIONS, list);
    }
    if (achievementId) {
      return list.find(v => v.achievement_id === achievementId) || null;
    }
    return list;
  },
};
