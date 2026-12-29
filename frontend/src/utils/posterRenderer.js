import { sanitizeDemoDisplayText, sanitizeDemoCodeText, sanitizeDemoPosterData, sanitizeImageUrl } from './authSessionHelpers.js';

function getUniqueJoined(values = []) {
  const seen = new Set();
  const out = [];
  for (const raw of values) {
    const val = String(raw || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(val);
    }
  }
  return out.join(', ');
}

function isSeededDummyStagePhoto(url) {
  return Boolean(url && /DEMO_ach_/i.test(String(url)));
}

function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Detects whether a poster still points to a seeded blank placeholder PNG or lacks rendered details.
 */
export function isSeededPlaceholderPoster(poster) {
  if (!poster) return true;
  const fileRef = String(poster.poster_file_id || '');
  const url = String(poster.poster_url || '');
  if (!url && !fileRef) return true;
  if (/DEMO_poster_/i.test(fileRef) || /DEMO_poster_/i.test(url)) return true;
  const ed = poster.edit_data || {};
  if (!ed.studentUsn && !ed.position && (!ed.studentName || ed.studentName === ed.title)) {
    return true;
  }
  return false;
}

/**
 * Builds complete, hydrated Canvas poster data by merging verified achievement(s),
 * template styling, and any saved poster edits without falling back to dummy defaults.
 */
export function buildHydratedPosterData(poster = null, achievement = null, template = null, linkedAchievements = []) {
  const linkedList = Array.isArray(linkedAchievements) && linkedAchievements.length > 0
    ? linkedAchievements
    : (achievement ? [achievement] : (Array.isArray(poster?.linked_achievements) ? poster.linked_achievements : []));
  const primaryAch = achievement || linkedList[0] || null;

  const isTeam = primaryAch?.type === 'Team' || Boolean(primaryAch?.team_id);
  const collectedMembers = [];
  for (const item of linkedList) {
    if (Array.isArray(item?.members) && item.members.length > 0) {
      for (const m of item.members) {
        collectedMembers.push({
          user_id: m.user_id,
          name: sanitizeDemoDisplayText(m.name || ''),
          usn: sanitizeDemoCodeText(m.usn || m.usn_or_emp_id || ''),
          dept: m.department || m.dept || item.student_dept || '',
          photo_url: sanitizeImageUrl(m.photo_url),
          is_lead: Boolean(m.is_lead),
        });
      }
    } else if (item) {
      collectedMembers.push({
        user_id: item.student_id,
        name: sanitizeDemoDisplayText(item.student_name || ''),
        usn: sanitizeDemoCodeText(item.student_usn || ''),
        dept: item.student_dept || '',
        photo_url: sanitizeImageUrl(item.student_photo),
        is_lead: true,
      });
    }
  }

  const teamNames = getUniqueJoined(collectedMembers.map((m) => m.name));
  const teamUsns = getUniqueJoined(collectedMembers.map((m) => m.usn));
  const departmentsJoined = getUniqueJoined(
    linkedList.map((a) => a?.student_dept || a?.department).filter(Boolean)
  );
  const positionsJoined = getUniqueJoined(
    linkedList.map((a) => a?.position).filter(Boolean)
  );
  const levelsJoined = getUniqueJoined(
    linkedList.map((a) => a?.level).filter(Boolean)
  );
  const titlesJoined = getUniqueJoined(
    linkedList.map((a) => sanitizeDemoDisplayText(a?.title || '')).filter(Boolean)
  );

  const tmplLc = template?.layout_config || {};
  const tmplTheme = template?.theme || tmplLc?._theme || tmplLc || {};
  const tmplEvent = tmplLc?.eventPhoto;

  const additionalPics = Array.from(
    new Set(
      linkedList
        .flatMap((a) => [
          ...(Array.isArray(a?.additional_picture_urls) ? a.additional_picture_urls : []),
          a?.event_photo_url,
        ])
        .map((u) => sanitizeImageUrl(u))
        .filter((u) => Boolean(u) && !isSeededDummyStagePhoto(u))
    )
  );
  const primaryPhoto = sanitizeImageUrl(
    primaryAch?.student_photo || collectedMembers.find((m) => m.photo_url)?.photo_url
  );
  const eventPhoto = additionalPics[0] || '';

  const baseData = {
    achievement_id: primaryAch?.achievement_id ?? poster?.achievement_id ?? '',
    template_id: template?.template_id ?? poster?.template_id ?? '',
    type: isTeam ? 'Team' : (primaryAch?.type || 'Individual'),
    teamName: sanitizeDemoDisplayText(primaryAch?.team_name || ''),
    members: collectedMembers,
    headerText: tmplLc.headerText || 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT',
    subHeaderText: sanitizeDemoDisplayText(tmplLc.subHeaderText || 'SMVITM, BANTAKAL'),
    congratsText: tmplLc.congratsText || 'HEARTY CONGRATULATIONS',
    studentName: teamNames || sanitizeDemoDisplayText(primaryAch?.student_name || '') || 'Student Name',
    studentUsn: teamUsns || sanitizeDemoCodeText(primaryAch?.student_usn || '') || '',
    department: departmentsJoined || primaryAch?.student_dept || 'SMVITM, Bantakal',
    title: titlesJoined || sanitizeDemoDisplayText(primaryAch?.title || '') || 'Student Achievement',
    position: positionsJoined || primaryAch?.position || 'Winner',
    level: levelsJoined || primaryAch?.level || 'Institutional',
    date: primaryAch?.achievement_date || '',
    photoUrl: primaryPhoto || '',
    additionalPictures: additionalPics,
    photoSource: eventPhoto ? 'both' : 'profile',
    eventPhotoUrl: eventPhoto,
    eventPhotoX: tmplEvent?.x ?? 400,
    eventPhotoY: tmplEvent?.y ?? 775,
    eventPhotoWidth: tmplEvent?.width ?? 260,
    eventPhotoHeight: tmplEvent?.height ?? 145,
    eventPhotoScale: 1.0,
    primaryColor: tmplTheme.primaryColor || tmplLc.primaryColor || '#8B1A3A',
    accentColor: tmplTheme.accentColor || tmplLc.accentColor || '#D4AF37',
    bgColor: tmplTheme.bgColor || tmplLc.bgColor || '#FAF5F5',
    textColor: tmplTheme.textColor || tmplLc.textColor || '#1A181B',
    fontFamily: tmplTheme.fontHeading || tmplLc.fontHeading || 'Outfit',
    photoShape: tmplLc.photoShape || 'circle',
    photoX: 400,
    photoY: 385,
    photoScale: 1.0,
  };

  const rawEdit = poster?.edit_data ? sanitizeDemoPosterData(poster.edit_data) : null;
  if (!rawEdit) return sanitizeDemoPosterData(baseData);

  const isSeededCaptionOnly =
    !rawEdit.studentUsn &&
    !rawEdit.position &&
    Boolean(rawEdit.studentName && rawEdit.title && rawEdit.studentName === rawEdit.title);

  const merged = { ...baseData };
  for (const [k, v] of Object.entries(rawEdit)) {
    if (v === undefined || v === null || v === '') continue;
    if (k === 'studentName' && isSeededCaptionOnly && baseData.studentName && baseData.studentName !== 'Student Name') {
      continue;
    }
    if ((k === 'photoUrl' || k === 'eventPhotoUrl') && (!sanitizeImageUrl(v) || isSeededDummyStagePhoto(v))) {
      continue;
    }
    if (k === 'photoSource' && !merged.eventPhotoUrl && v !== 'profile') {
      continue;
    }
    merged[k] = v;
  }

  return sanitizeDemoPosterData(merged);
}

export function drawCoverImage(ctx, img, x, y, w, h, radius = 14) {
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
}

export function drawPosterOnCanvas(
  ctx,
  posterState,
  { loadedImg = null, loadedEventImg = null, width = 800, height = 1060 } = {}
) {
  if (!ctx || !posterState) return;

  // 1. Background
  ctx.fillStyle = posterState.bgColor || '#FAF5F5';
  ctx.fillRect(0, 0, width, height);

  // Decorative gradient header block
  const primary = posterState.primaryColor || '#8B1A3A';
  const accent = posterState.accentColor || '#D4AF37';
  const grad = ctx.createLinearGradient(0, 0, width, 240);
  grad.addColorStop(0, primary);
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, 210);
  ctx.quadraticCurveTo(width / 2, 260, 0, 210);
  ctx.closePath();
  ctx.fill();

  // Subtle Gold divider line
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 212);
  ctx.quadraticCurveTo(width / 2, 262, width, 212);
  ctx.stroke();

  // 2. Header Text (College Name)
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = `bold 18px ${posterState.fontFamily || 'Outfit'}, 'Outfit', sans-serif`;
  const header = (posterState.headerText || 'SHRI MADHWA VADIRAJA INSTITUTE OF TECHNOLOGY & MANAGEMENT').toUpperCase();
  ctx.fillText(header, width / 2, 55);

  // College Subheader / Trust
  ctx.font = `500 12px 'Inter', sans-serif`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillText('A Unit of Shri Sode Vadiraja Mutt Education Trust, Udupi | Accredited by NAAC', width / 2, 80);

  // Department Badge Header
  ctx.font = `bold 16px ${posterState.fontFamily || 'Outfit'}, 'Outfit', sans-serif`;
  ctx.fillStyle = accent;
  const subHeader = (posterState.subHeaderText || 'SMVITM, BANTAKAL').toUpperCase();
  ctx.fillText(subHeader, width / 2, 115);

  // Gold decorative icon/badge pill
  const congrats = (posterState.congratsText || 'HEARTY CONGRATULATIONS').toUpperCase();
  const pillText = `★  ${congrats}  ★`;
  ctx.font = `bold 17px ${posterState.fontFamily || 'Outfit'}, 'Outfit', sans-serif`;
  const pillWidth = ctx.measureText(pillText).width + 50;
  ctx.fillStyle = accent;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect((width - pillWidth) / 2, 145, pillWidth, 38, 19);
  } else {
    ctx.rect((width - pillWidth) / 2, 145, pillWidth, 38);
  }
  ctx.fill();

  ctx.fillStyle = '#1E293B';
  ctx.fillText(pillText, width / 2, 170);

  const showProfile = posterState.photoSource !== 'event';
  const hasRealEventPhoto = Boolean(posterState.eventPhotoUrl) && !isSeededDummyStagePhoto(posterState.eventPhotoUrl);
  const showEvent = (posterState.photoSource === 'event' || posterState.photoSource === 'both') && hasRealEventPhoto;

  // 3. Student Photo Area
  const photoRadius = 85 * (posterState.photoScale || 1.0);
  const px = posterState.photoX ?? 400;
  const py = posterState.photoY ?? 385;

  if (showProfile) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;

    if (posterState.photoShape === 'circle') {
      ctx.beginPath();
      ctx.arc(px, py, photoRadius + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(px - photoRadius - 4, py - photoRadius - 4, (photoRadius + 4) * 2, (photoRadius + 4) * 2, 24);
      } else {
        ctx.rect(px - photoRadius - 4, py - photoRadius - 4, (photoRadius + 4) * 2, (photoRadius + 4) * 2);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    if (posterState.photoShape === 'circle') {
      ctx.arc(px, py, photoRadius, 0, Math.PI * 2);
    } else if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(px - photoRadius, py - photoRadius, photoRadius * 2, photoRadius * 2, 20);
    } else {
      ctx.rect(px - photoRadius, py - photoRadius, photoRadius * 2, photoRadius * 2);
    }
    ctx.clip();

    if (loadedImg) {
      drawCoverImage(ctx, loadedImg, px - photoRadius, py - photoRadius, photoRadius * 2, photoRadius * 2, 0);
    } else {
      // Crisp monogram fallback when no external photo is loaded
      ctx.fillStyle = primary;
      ctx.fillRect(px - photoRadius, py - photoRadius, photoRadius * 2, photoRadius * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold 44px ${posterState.fontFamily || 'Outfit'}, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(getInitials(posterState.studentName), px, py + 15);
    }
    ctx.restore();
  }

  // 4. Student Name & Credentials
  let detailsStartY = showProfile ? py + photoRadius + 48 : 340;

  if (posterState.type === 'Team' && posterState.teamName) {
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `bold 14px 'Inter', sans-serif`;
    ctx.fillText(`TEAM • ${posterState.teamName.toUpperCase()}`, width / 2, detailsStartY - 12);
    detailsStartY += 18;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = primary;
  const sName = posterState.studentName || 'Student Name';
  const nameFontSize = sName.length > 35 ? 24 : 30;
  ctx.font = `bold ${nameFontSize}px ${posterState.fontFamily || 'Outfit'}, 'Outfit', sans-serif`;
  ctx.fillText(sName, width / 2, detailsStartY);

  // USN & Department
  ctx.fillStyle = '#475569';
  ctx.font = `600 15px 'Inter', sans-serif`;
  const usnLabel = posterState.type === 'Team' ? 'USNs' : 'USN';
  const usnLine = posterState.studentUsn
    ? `${usnLabel}: ${posterState.studentUsn}  •  ${posterState.department || 'SMVITM, Bantakal'}`
    : `${posterState.department || 'SMVITM, Bantakal'}`;
  ctx.fillText(usnLine, width / 2, detailsStartY + 26);

  // Thin elegant separator
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(220, detailsStartY + 42);
  ctx.lineTo(580, detailsStartY + 42);
  ctx.stroke();

  // 5. Achievement Details Card Box (pre-measure title lines so date & card never overlap)
  const cardY = detailsStartY + 56;
  const titleFontSize = String(posterState.title || '').length > 52 ? 19 : 22;
  ctx.font = `bold ${titleFontSize}px ${posterState.fontFamily || 'Outfit'}, 'Outfit', sans-serif`;
  const words = (posterState.title || '').split(' ').filter(Boolean);
  const maxTitleWidth = width - 190;
  const titleLines = [];
  let line = '';
  for (let n = 0; n < words.length; n += 1) {
    const testLine = `${line}${words[n]} `;
    if (ctx.measureText(testLine).width > maxTitleWidth && n > 0) {
      titleLines.push(line.trim());
      line = `${words[n]} `;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) titleLines.push(line.trim());

  const titleStartOffset = 82;
  const titleBlockHeight = Math.max(1, titleLines.length) * 26;
  const dateRowHeight = posterState.date ? 36 : 16;
  const minCardH = showEvent ? 162 : 195;
  const cardH = Math.max(minCardH, titleStartOffset + titleBlockHeight + dateRowHeight);

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(70, cardY, width - 140, cardH, 20);
  } else {
    ctx.rect(70, cardY, width - 140, cardH);
  }
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Position & Level Badges
  const badgeY = cardY + 38;
  const posText = (posterState.position || 'WINNER').toUpperCase();
  ctx.font = `bold 13px 'Inter', sans-serif`;
  const posWidth = Math.min(280, ctx.measureText(posText).width + 30);

  ctx.fillStyle = primary;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect((width / 2) - posWidth - 10, badgeY - 22, posWidth, 32, 16);
  } else {
    ctx.rect((width / 2) - posWidth - 10, badgeY - 22, posWidth, 32);
  }
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(posText, (width / 2) - (posWidth / 2) - 10, badgeY);

  const lvlText = (posterState.level || 'LEVEL').toUpperCase();
  const lvlWidth = Math.min(260, ctx.measureText(lvlText).width + 30);
  ctx.fillStyle = '#0B2545';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect((width / 2) + 10, badgeY - 22, lvlWidth, 32, 16);
  } else {
    ctx.rect((width / 2) + 10, badgeY - 22, lvlWidth, 32);
  }
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(lvlText, (width / 2) + (lvlWidth / 2) + 10, badgeY);

  // Title of Achievement
  ctx.fillStyle = posterState.textColor || '#1A181B';
  ctx.font = `bold ${titleFontSize}px ${posterState.fontFamily || 'Outfit'}, 'Outfit', sans-serif`;
  titleLines.forEach((txt, idx) => {
    ctx.fillText(txt, width / 2, cardY + titleStartOffset + idx * 26);
  });

  // Date
  if (posterState.date) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 13px 'Inter', sans-serif`;
    ctx.fillText(`Date of Event: ${posterState.date}`, width / 2, cardY + cardH - 18);
  }

  // 6. Draw Event Photo safely below the Achievement Details Card (never overlapping card or footer)
  const footerY = 960;
  if (showEvent) {
    const minEventY = cardY + cardH + 16;
    const requestedEy = posterState.eventPhotoY ?? minEventY;
    const ey = Math.max(minEventY, Math.min(requestedEy, footerY - 90));
    const maxAvailH = Math.max(80, footerY - 14 - ey);
    const rawEw = (posterState.eventPhotoWidth || 260) * (posterState.eventPhotoScale || 1.0);
    const rawEh = (posterState.eventPhotoHeight || 145) * (posterState.eventPhotoScale || 1.0);
    const eh = Math.min(rawEh, maxAvailH);
    const ew = rawEw * (eh / Math.max(1, rawEh));
    const ex = (posterState.eventPhotoX ?? 400) - ew / 2;

    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(ex - 2, ey - 2, ew + 4, eh + 4, 14);
    } else {
      ctx.rect(ex - 2, ey - 2, ew + 4, eh + 4);
    }
    ctx.stroke();
    ctx.restore();

    if (loadedEventImg) {
      drawCoverImage(ctx, loadedEventImg, ex, ey, ew, eh, 12);
    } else {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(ex, ey, ew, eh);
      ctx.fillStyle = '#64748B';
      ctx.font = `bold 13px 'Inter', sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('SMVITM ACHIEVEMENT MOMENT', ex + ew / 2, ey + eh / 2);
    }
  }

  // 7. Footer / Sign-off block
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, footerY, width, 100);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(width, footerY);
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = `bold 13px 'Inter', sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('HOD & Coordinator', 80, footerY + 38);
  ctx.font = `500 11px 'Inter', sans-serif`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(posterState.department || 'SMVITM, Bantakal', 80, footerY + 56);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `bold 13px 'Inter', sans-serif`;
  ctx.fillText('Principal & Dean (Academics)', width - 80, footerY + 38);
  ctx.font = `500 11px 'Inter', sans-serif`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('SMVITM, Bantakal', width - 80, footerY + 56);

  // Decorative Bottom Primary Bar
  ctx.fillStyle = primary;
  ctx.fillRect(0, height - 10, width, 10);
}

function loadCorsImage(url, timeoutMs = 2500) {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (img) => {
      if (!settled) {
        settled = true;
        resolve(img);
      }
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    if (!String(url).startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      clearTimeout(timer);
      finish(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    img.src = url;
  });
}

/**
 * Renders a hydrated poster offscreen on Canvas and returns a PNG data URL with complete text & visuals.
 */
export async function renderPosterDataUrl(hydratedData) {
  if (typeof document === 'undefined' || !hydratedData) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 1060;
  const ctx = canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  const [loadedImg, loadedEventImg] = await Promise.all([
    hydratedData.photoSource !== 'event' ? loadCorsImage(hydratedData.photoUrl) : Promise.resolve(null),
    hydratedData.photoSource === 'event' || hydratedData.photoSource === 'both'
      ? loadCorsImage(hydratedData.eventPhotoUrl)
      : Promise.resolve(null),
  ]);

  drawPosterOnCanvas(ctx, hydratedData, { loadedImg, loadedEventImg, width: 800, height: 1060 });

  try {
    return canvas.toDataURL('image/png', 0.92);
  } catch {
    // Retry without external image if browser marked canvas tainted
    drawPosterOnCanvas(ctx, hydratedData, { loadedImg: null, loadedEventImg: null, width: 800, height: 1060 });
    try {
      return canvas.toDataURL('image/png', 0.92);
    } catch {
      return null;
    }
  }
}
