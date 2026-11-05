/**
 * Certificate Parser Utility
 * Extracts structured achievement fields and confidence scores from raw certificate text.
 */

const MONTH_MAP = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

/**
 * Extracts and formats date to YYYY-MM-DD
 */
export function extractDate(text) {
  if (!text) return { value: '', confidence: 'Low' };

  // 1. Match YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = text.match(/\b(20\d{2})[-/.](0[1-9]|1[0-2])[-/.](0[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return {
      value: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`,
      confidence: 'High',
    };
  }

  // 2. Match DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    return {
      value: `${dmyMatch[3]}-${month}-${day}`,
      confidence: 'High',
    };
  }

  // 3. Match "12 Sep 2026", "12th September 2026", "September 12, 2026", "Sep 12th, 2026"
  // DD Month YYYY
  const dayMonthYear = text.match(
    /\b(0?[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[,\s]+(20\d{2})\b/i
  );
  if (dayMonthYear) {
    const day = dayMonthYear[1].padStart(2, '0');
    const mStr = dayMonthYear[2].toLowerCase();
    const month = MONTH_MAP[mStr] || '01';
    return {
      value: `${dayMonthYear[3]}-${month}-${day}`,
      confidence: 'High',
    };
  }

  // Month DD, YYYY
  const monthDayYear = text.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(0?[1-9]|[12]\d|3[01])(?:st|nd|rd|th)?[,\s]+(20\d{2})\b/i
  );
  if (monthDayYear) {
    const mStr = monthDayYear[1].toLowerCase();
    const month = MONTH_MAP[mStr] || '01';
    const day = monthDayYear[2].padStart(2, '0');
    return {
      value: `${monthDayYear[3]}-${month}-${day}`,
      confidence: 'High',
    };
  }

  // 4. Look for 4-digit recent year (e.g. 2024, 2025, 2026) as fallback
  const yearMatch = text.match(/\b(202[0-9])\b/);
  if (yearMatch) {
    return {
      value: `${yearMatch[1]}-01-01`,
      confidence: 'Medium',
    };
  }

  return { value: '', confidence: 'Low' };
}

/**
 * Extracts position/rank
 */
export function extractPosition(text) {
  if (!text) return { value: '', confidence: 'Low' };
  const lower = text.toLowerCase();

  // Elite / Distinction (NPTEL, etc.) - check first before "silver medal"
  if (/\b(elite\s*\+\s*gold|elite\s*\+\s*silver|elite)\b/i.test(lower)) {
    return { value: 'Elite', confidence: 'High' };
  }

  // First place / Winner / 1st prize
  if (
    /\b(1st\s*prize|first\s*prize|1st\s*place|first\s*place|1st\s*rank|first\s*rank|secured\s*first|secured\s*1st|winner|champion|gold\s*medal)\b/i.test(
      lower
    )
  ) {
    const isWinner = /\b(winner|champion)\b/i.test(lower) && !/\b(first\s*prize|1st\s*prize|first\s*place|1st\s*place)\b/i.test(lower);
    return { value: isWinner ? 'Winner' : 'First', confidence: 'High' };
  }

  // Second place / Runner up / 2nd prize
  if (
    /\b(2nd\s*prize|second\s*prize|2nd\s*place|second\s*place|2nd\s*rank|second\s*rank|secured\s*second|secured\s*2nd|runner-?up|runners-?up|silver\s*medal)\b/i.test(
      lower
    )
  ) {
    const isRunnerUp = /\brunner-?up\b/i.test(lower);
    return { value: isRunnerUp ? 'Runner-up' : 'Second', confidence: 'High' };
  }

  // Third place / 3rd prize
  if (
    /\b(3rd\s*prize|third\s*prize|3rd\s*place|third\s*place|3rd\s*rank|third\s*rank|secured\s*third|secured\s*3rd|bronze\s*medal)\b/i.test(
      lower
    )
  ) {
    return { value: 'Third', confidence: 'High' };
  }

  // Merit
  if (/\b(certificate of merit|merit|distinction)\b/i.test(lower)) {
    return { value: 'Merit', confidence: 'High' };
  }

  // Appreciation
  if (/\b(appreciation|special\s*mention|consolation)\b/i.test(lower)) {
    return { value: 'Appreciation', confidence: 'High' };
  }

  // Certified / Completed (Certifications, Internships)
  if (
    /\b(has successfully completed|certificate of completion|successfully completed|certified|course completion)\b/i.test(
      lower
    )
  ) {
    return { value: 'Completed', confidence: 'High' };
  }

  // Participation
  if (
    /\b(certificate of participation|participated in|active participation|participated|participant|attended)\b/i.test(
      lower
    )
  ) {
    return { value: 'Participation', confidence: 'High' };
  }

  // Weak/medium fallback
  if (/\bfirst\b/i.test(lower)) return { value: 'First', confidence: 'Medium' };
  if (/\bsecond\b/i.test(lower)) return { value: 'Second', confidence: 'Medium' };
  if (/\bthird\b/i.test(lower)) return { value: 'Third', confidence: 'Medium' };
  if (/\bparticipation\b/i.test(lower)) return { value: 'Participation', confidence: 'Medium' };

  return { value: '', confidence: 'Low' };
}

/**
 * Extracts event level (College, State, National, International)
 */
export function extractLevel(text) {
  if (!text) return { value: 'College', confidence: 'Low' };
  const lower = text.toLowerCase();

  // International
  if (/\b(international|global|world|across nations|ieee\s+international)\b/i.test(lower)) {
    return { value: 'International', confidence: 'High' };
  }

  // National
  if (
    /\b(national|all india|smart india|national level|across india|iit|nit|aicte|nptel)\b/i.test(lower)
  ) {
    return { value: 'National', confidence: 'High' };
  }

  // State / Zonal
  if (/\b(state level|state|vtu zonal|zonal|inter-?university|karnataka|district)\b/i.test(lower)) {
    return { value: 'State', confidence: 'High' };
  }

  // College / Intra-college / Inter-college
  if (
    /\b(inter-?college|intra-?college|college level|institutional|departmental|campus|smvitm|sode)\b/i.test(
      lower
    )
  ) {
    return { value: 'College', confidence: 'High' };
  }

  return { value: 'College', confidence: 'Low' };
}

/**
 * Extracts category (Technical, Sports, Cultural, Academic, Internship, Certification)
 */
export function extractCategory(text) {
  if (!text) return { value: 'Technical', confidence: 'Low' };
  const lower = text.toLowerCase();

  // Explicit priority for Internship
  if (/\b(internship|intern|industrial training|trainee|apprentice)\b/i.test(lower)) {
    return { value: 'Internship', confidence: 'High' };
  }

  // Explicit priority for Certification
  if (
    /\b(nptel|coursera|udemy|edx|aws certified|cisco certified|azure|oracle certified|google cloud certified)\b/i.test(
      lower
    ) ||
    /\b(certificate of completion|completed the online course|certification course)\b/i.test(lower)
  ) {
    return { value: 'Certification', confidence: 'High' };
  }

  // Score counter for categories
  const scores = {
    Technical: 0,
    Sports: 0,
    Cultural: 0,
    Academic: 0,
    Internship: 0,
    Certification: 0,
  };

  // Keyword rules with weights
  if (/\b(hackathon|coding|codefest|bug bounty|robotics|web dev|software|hardware|circuit|iot|ai|machine learning|cloud|ideation lab|devops|cybersecurity)\b/i.test(lower)) {
    scores.Technical += 3;
  }
  if (/\b(technical|project|paper presentation|conference|ieee|workshop|developer)\b/i.test(lower)) {
    scores.Technical += 2;
  }

  if (/\b(cricket|football|athletics|kabaddi|volleyball|badminton|basketball|chess|marathon|swimming|table tennis|throwball)\b/i.test(lower)) {
    scores.Sports += 3;
  }
  if (/\b(sports|tournament|championship|match|sports meet|athletic meet|vtu sports)\b/i.test(lower)) {
    scores.Sports += 2;
  }

  if (/\b(dance|music|drama|singing|song|classical|theatre|skit|poetry|poem|literary|debate|fashion|mime|folk|art|painting|sketch)\b/i.test(lower)) {
    scores.Cultural += 3;
  }
  if (/\b(cultural|fest|festival|talent|kavita samelana|creative)\b/i.test(lower)) {
    scores.Cultural += 2;
  }

  if (/\b(scholarship|cgpa|topper|rank holder|math olympiad|science olympiad|quiz olympiad|academic excellence)\b/i.test(lower)) {
    scores.Academic += 3;
  }
  if (/\b(academic|quiz|merit scholarship|examination)\b/i.test(lower)) {
    scores.Academic += 2;
  }

  if (/\b(course|certification|certified|training program)\b/i.test(lower)) {
    scores.Certification += 2;
  }

  // Find max scored category
  let bestCategory = 'Technical';
  let maxScore = 0;
  for (const [cat, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      bestCategory = cat;
    }
  }

  if (maxScore >= 3) {
    return { value: bestCategory, confidence: 'High' };
  } else if (maxScore > 0) {
    return { value: bestCategory, confidence: 'Medium' };
  }

  return { value: 'Technical', confidence: 'Low' };
}

/**
 * Extracts recipient student name
 */
export function extractStudentName(text) {
  if (!text) return { value: '', confidence: 'Low' };

  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  // 1. Look for inline phrasing on a single line: "certify that [Mr./Ms.] Name [has/for]"
  const inlineMatch = text.match(
    /(?:this is to certify that|presented to|awarded to|proudly presented to|is hereby awarded to)\s*:?\s*(?:mr\.|ms\.|mrs\.|dr\.)?\s*([A-Z][a-zA-Z\s.'-]{2,40}?)(?=\s+(?:has|for|bearing|of|in|who|this|\r?\n|$))/i
  );
  if (inlineMatch && inlineMatch[1]) {
    const clean = cleanName(inlineMatch[1]);
    if (isValidName(clean)) {
      return { value: clean, confidence: 'High' };
    }
  }

  // 2. Look for anchor lines:
  const anchorRegex = /^(?:this is to certify that|certificate of \w+|presented to|awarded to|proudly presented to|is hereby awarded to)$/i;
  for (let i = 0; i < lines.length; i++) {
    if (anchorRegex.test(lines[i]) || /awarded to|presented to|certify that/i.test(lines[i])) {
      // Check next 1-2 lines
      for (let j = i + 1; j <= Math.min(i + 2, lines.length - 1); j++) {
        // Stop if line is another header
        if (/^(?:for|has|in|under|on|dated|this certifies)/i.test(lines[j])) break;
        const candidate = cleanName(lines[j]);
        if (isValidName(candidate)) {
          return { value: candidate, confidence: 'High' };
        }
      }
    }
  }

  // 3. Look for "Mr./Ms. Name" anywhere on its own line or with boundary
  const prefixMatch = text.match(/\b(?:Mr\.|Ms\.|Mrs\.)\s+([A-Z][a-zA-Z\s.'-]{2,35})/);
  if (prefixMatch && prefixMatch[1]) {
    const clean = cleanName(prefixMatch[1]);
    if (isValidName(clean)) {
      return { value: clean, confidence: 'Medium' };
    }
  }

  return { value: '', confidence: 'Low' };
}

function cleanName(str) {
  if (!str) return '';
  return str
    .replace(/^(?:mr\.|ms\.|mrs\.|dr\.|shri|kumari)\s+/i, '')
    .replace(/(?:,?\s*(?:this certifies.*|student of.*|bearing usn.*|usn.*|has successfully.*|has secured.*|of department.*|for participating.*))$/i, '')
    .replace(/[^a-zA-Z\s.'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidName(name) {
  if (!name || name.length < 3 || name.length > 40) return false;
  // Ignore header words mistakenly picked up
  const blacklisted = /certificate|achievement|participation|institution|university|technology|management|coordinator|principal|director|department/i;
  return !blacklisted.test(name);
}

const POSITION_WORDS = /^(?:1st|first|2nd|second|3rd|third|winner|runner-?up|champion|gold|silver|bronze)?\s*(?:prize|place|rank|medal)$/i;

/**
 * Extracts achievement / event / course title
 */
export function extractTitle(text) {
  if (!text) return { value: '', confidence: 'Low' };

  // 1. First priority: Check for explicit quoted title e.g. "Smart India Hackathon 2024"
  const quoteMatches = [...text.matchAll(/["“]([A-Za-z0-9\s:&'–—-]{5,85})["”]/g)];
  for (const m of quoteMatches) {
    const candidate = cleanTitle(m[1]);
    if (
      candidate.length >= 6 &&
      !/certificate|achievement|participation|completion/i.test(candidate) &&
      !POSITION_WORDS.test(candidate)
    ) {
      return { value: candidate, confidence: 'High' };
    }
  }

  // 2. Look for "in the event of / in the event / in the competition / in the [Title]"
  const patternEvent = text.match(
    /(?:in the event of|in the event|in the competition|in the)\s+["“]?([A-Za-z0-9\s:&'–—-]{5,85}?)(?:["”]|\s*(?:under the category|held on|organized by|conducted by|at\s+[A-Z]|on\s+\d|\.\s*|\r?\n|$))/i
  );
  if (patternEvent && patternEvent[1]) {
    const title = cleanTitle(patternEvent[1]);
    if (title.length >= 5 && !POSITION_WORDS.test(title)) {
      return { value: title, confidence: 'High' };
    }
  }

  // 3. Look for "for winning / participating in / securing X in [Title]"
  const patternWin = text.match(
    /(?:for winning|for participating in|for active participation in|for secured|for securing)\s+(?:(?:1st|first|2nd|second|3rd|third)\s+(?:prize|place|rank)\s+(?:in|for)\s+)?(?:the\s+)?["“]?([A-Za-z0-9\s:&'–—-]{5,85}?)(?:["”]|\s*(?:under the category|held on|organized by|conducted by|at\s+[A-Z]|on\s+\d|\.\s*|\r?\n|$))/i
  );
  if (patternWin && patternWin[1]) {
    const title = cleanTitle(patternWin[1]);
    if (title.length >= 5 && !POSITION_WORDS.test(title)) {
      return { value: title, confidence: 'High' };
    }
  }

  // 4. Look for "has successfully completed [the course / Title]" or "completing the course [Title]"
  const patternCourse = text.match(
    /(?:has successfully completed|completed the online course|completing the course|certification course in|certified as)\s+(?:the\s+)?(?:(?:\d+\s+total\s+hours\s+)?(?:online\s+)?course\s+)?["“]?([A-Za-z0-9\s:&'–—-]{5,85}?)(?:["”]|\s*(?:with a|offered by|held on|organized by|from\s+[A-Z]|on\s+\d|\.\s*|\r?\n|$))/i
  );
  if (patternCourse && patternCourse[1]) {
    const title = cleanTitle(patternCourse[1]);
    if (title.length >= 5 && !POSITION_WORDS.test(title)) {
      return { value: title, confidence: 'High' };
    }
  }

  // 5. Look for lines after "completing the course"
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    if (/completing the course/i.test(lines[i]) && i + 1 < lines.length) {
      const nextLine = cleanTitle(lines[i + 1]);
      if (nextLine.length >= 4 && !/with a|score|roll no/i.test(nextLine)) {
        return { value: nextLine, confidence: 'High' };
      }
    }
  }

  // 6. Look for Certificate of ... in [Title]
  const patternCertIn = text.match(
    /Certificate of (?:Achievement|Participation|Excellence|Merit|Completion)\s+in\s+["“]?([A-Za-z0-9\s:&'–—-]{5,85}?)(?:["”]|\s*(?:held on|organized by|\.\s*|\r?\n|$))/i
  );
  if (patternCertIn && patternCertIn[1]) {
    const title = cleanTitle(patternCertIn[1]);
    if (title.length >= 5 && !POSITION_WORDS.test(title)) {
      return { value: title, confidence: 'High' };
    }
  }

  // 7. Fallback: Search for prominent capitalized lines
  const ignoredKeywords = /certificate|presented to|awarded to|certify that|principal|dean|coordinator|director|smvitm|institute|university|mutt|bantakal|udpi|seal|dated|score|roll no|ministry|department of/i;

  for (const line of lines) {
    if (line.length >= 10 && line.length <= 90 && !ignoredKeywords.test(line) && !POSITION_WORDS.test(line)) {
      const cleaned = cleanTitle(line);
      if (cleaned.length >= 8) {
        return { value: cleaned, confidence: 'Medium' };
      }
    }
  }

  return { value: '', confidence: 'Low' };
}

function cleanTitle(title) {
  if (!title) return '';
  return title
    .replace(/^(?:the\s+|an\s+|a\s+|for\s+|in\s+)/i, '')
    .replace(/(?:held on.*|organized by.*|conducted by.*|dated.*|with a consolidated.*|with score.*)$/i, '')
    .replace(/^[":'“\s]+|[":'”\s.,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks if the extracted student name matches the logged-in student's profile name.
 * Returns { isMatch: boolean, warning: boolean }
 */
export function checkStudentNameMatch(extractedName, profileName) {
  if (!extractedName || !profileName) {
    return { isMatch: true, warning: false };
  }

  const cleanExtracted = extractedName.toLowerCase().replace(/[^a-z]/g, '');
  const cleanProfile = profileName.toLowerCase().replace(/[^a-z]/g, '');

  if (!cleanExtracted || !cleanProfile) {
    return { isMatch: true, warning: false };
  }

  // Direct substring or inclusion
  if (cleanExtracted.includes(cleanProfile) || cleanProfile.includes(cleanExtracted)) {
    return { isMatch: true, warning: false };
  }

  // Token word match
  const extractedTokens = extractedName.toLowerCase().split(/\s+/).filter(t => t.length >= 3);
  const profileTokens = profileName.toLowerCase().split(/\s+/).filter(t => t.length >= 3);

  const hasCommonToken = extractedTokens.some(t => profileTokens.includes(t));
  if (hasCommonToken) {
    return { isMatch: true, warning: false };
  }

  // Clearly does not match
  return {
    isMatch: false,
    warning: true,
    message: 'The name on this certificate does not seem to match your profile. Please make sure you are uploading your own certificate.',
  };
}

/**
 * Main certificate text parser
 * @param {string} rawText - OCR or PDF text extracted from certificate
 * @returns {{ rawText: string, fields: object, confidence: object }}
 */
export function parseCertificateText(rawText = '') {
  const text = (rawText || '').trim();

  const titleRes = extractTitle(text);
  const categoryRes = extractCategory(text);
  const levelRes = extractLevel(text);
  const positionRes = extractPosition(text);
  const dateRes = extractDate(text);
  const studentNameRes = extractStudentName(text);

  return {
    rawText: text,
    fields: {
      title: titleRes.value,
      category: categoryRes.value,
      level: levelRes.value,
      position: positionRes.value,
      date: dateRes.value,
      studentName: studentNameRes.value,
      description: titleRes.value ? `Achievement in ${titleRes.value}.` : '',
    },
    confidence: {
      title: titleRes.confidence,
      category: categoryRes.confidence,
      level: levelRes.confidence,
      position: positionRes.confidence,
      date: dateRes.confidence,
      studentName: studentNameRes.confidence,
    },
  };
}
