function normalizeSubjectKey(raw) {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseTimeToMinutes(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return null;
  const ampm = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampm) {
    let h = parseInt(ampm[1], 10);
    const m = parseInt(ampm[2], 10);
    const mer = ampm[3];
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (mer === 'AM' && h === 12) h = 0;
    if (mer === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  const h24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (h24) {
    const h = parseInt(h24[1], 10);
    const m = parseInt(h24[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  }
  return null;
}

function minutesTo12HourIst(mins) {
  const total = ((mins % 1440) + 1440) % 1440;
  let h = Math.floor(total / 60);
  const m = total % 60;
  const mer = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${mer}`;
}

function resolveDailyLimit(examType, examCategory, maxPapersPerDay) {
  if (maxPapersPerDay !== undefined && maxPapersPerDay !== null && Number(maxPapersPerDay) > 0) {
    return Math.min(2, Math.max(1, Number(maxPapersPerDay)));
  }
  const t = String(examType || examCategory || '').toLowerCase();
  if (t.includes('internal') || t.includes('unit')) return 2;
  return 1;
}

function sectionsOverlap(secA, secB) {
  const a = String(secA || 'All').trim().toLowerCase();
  const b = String(secB || 'All').trim().toLowerCase();
  if (!a || !b || a.includes('all') || b.includes('all')) return true;
  return a === b;
}

function validateExamSchedule({
  classOrCourse,
  section,
  examType,
  examCategory,
  maxPapersPerDay,
  papers,
  existingExams = [],
  excludeExamId = null
}) {
  if (!Array.isArray(papers) || papers.length === 0) {
    return { valid: false, message: 'At least 1 Subject Paper schedule is required.' };
  }

  const dailyCap = resolveDailyLimit(examType, examCategory, maxPapersPerDay);
  const seenSubjects = new Map();
  const papersByDate = new Map();

  for (let i = 0; i < papers.length; i++) {
    const p = papers[i] || {};
    const subjRaw = String(p.subject || '').trim();
    const subjKey = normalizeSubjectKey(subjRaw);
    const examDate = String(p.examDate || '').trim();
    const startMins = parseTimeToMinutes(p.startTime);
    let endMins = parseTimeToMinutes(p.endTime);

    if (!subjRaw) {
      return { valid: false, message: `Paper #${i + 1}: Subject is required.` };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) {
      return { valid: false, message: `Paper #${i + 1} (${subjRaw}): Valid Exam Date (YYYY-MM-DD) is required.` };
    }
    if (startMins === null) {
      return { valid: false, message: `Paper #${i + 1} (${subjRaw}): Valid Start Time (IST) is required.` };
    }
    if (endMins === null && Number(p.durationMins) > 0) {
      endMins = startMins + Number(p.durationMins);
    }
    if (endMins === null || endMins <= startMins) {
      return {
        valid: false,
        message: `Paper #${i + 1} (${subjRaw}): End Time (IST) must be strictly later than Start Time (IST).`
      };
    }

    if (seenSubjects.has(subjKey)) {
      return {
        valid: false,
        message: `Duplicate subject "${subjRaw}" is not allowed within the same exam.`
      };
    }
    seenSubjects.set(subjKey, i + 1);

    if (!papersByDate.has(examDate)) papersByDate.set(examDate, []);
    papersByDate.get(examDate).push({
      index: i + 1,
      subject: subjRaw,
      subjKey,
      examDate,
      startMins,
      endMins,
      startTime: minutesTo12HourIst(startMins),
      endTime: minutesTo12HourIst(endMins)
    });
  }

  for (const [dateStr, dayPapers] of papersByDate.entries()) {
    if (dayPapers.length > dailyCap) {
      return {
        valid: false,
        message:
          dailyCap === 1
            ? `Only 1 exam per day is allowed for this exam type (found ${dayPapers.length} papers on ${dateStr}).`
            : `Maximum 2 internal papers allowed on ${dateStr} (non-overlapping timings).`
      };
    }
    const sorted = [...dayPapers].sort((a, b) => a.startMins - b.startMins);
    for (let j = 1; j < sorted.length; j++) {
      const prev = sorted[j - 1];
      const curr = sorted[j];
      if (curr.startMins < prev.endMins) {
        return {
          valid: false,
          message: `Overlapping timings on ${dateStr}: "${prev.subject}" (${prev.startTime}–${prev.endTime}) collides with "${curr.subject}" (${curr.startTime}–${curr.endTime}).`
        };
      }
    }
  }

  // Cross-check against existing exams for the same branch + classOrCourse
  for (const ex of existingExams) {
    if (!ex || (excludeExamId && ex.id === excludeExamId)) continue;
    if (String(ex.classOrCourse || '').trim().toLowerCase() !== String(classOrCourse || '').trim().toLowerCase()) {
      continue;
    }
    if (!sectionsOverlap(ex.section, section)) continue;

    const exPapers = Array.isArray(ex.papers) ? ex.papers : [];
    for (const ep of exPapers) {
      const epDate = String(ep.examDate || '').trim();
      const epSubjKey = normalizeSubjectKey(ep.subject);
      const epStart = parseTimeToMinutes(ep.startTime);
      const epEnd =
        parseTimeToMinutes(ep.endTime) ??
        (epStart !== null && Number(ep.durationMins) > 0 ? epStart + Number(ep.durationMins) : null);

      const dayPapers = papersByDate.get(epDate);
      if (!dayPapers) continue;

      for (const np of dayPapers) {
        if (np.subjKey === epSubjKey) {
          return {
            valid: false,
            message: `Subject conflict on ${epDate}: "${np.subject}" is already scheduled in "${ex.name}" for ${classOrCourse}.`
          };
        }
        if (epStart !== null && epEnd !== null && np.startMins < epEnd && epStart < np.endMins) {
          return {
            valid: false,
            message: `Time conflict on ${epDate}: "${np.subject}" (${np.startTime}–${np.endTime}) overlaps with "${ex.name}" (${ep.subject}).`
          };
        }
      }
    }
  }

  const normalizedPapers = papers.map((p) => {
    const startMins = parseTimeToMinutes(p.startTime);
    const parsedEnd = parseTimeToMinutes(p.endTime);
    const endMins = parsedEnd !== null ? parsedEnd : startMins + (Number(p.durationMins) || 90);
    return {
      subject: String(p.subject || '').trim(),
      examDate: String(p.examDate || '').trim(),
      startTime: minutesTo12HourIst(startMins),
      endTime: minutesTo12HourIst(endMins),
      durationMins: endMins - startMins,
      maxMarks: Number(p.maxMarks) || 100,
      passMarks: Number(p.passMarks) || 35,
      room: String(p.room || 'Hall A').trim() || 'Hall A'
    };
  });

  return { valid: true, dailyCap, normalizedPapers };
}

module.exports = {
  normalizeSubjectKey,
  parseTimeToMinutes,
  minutesTo12HourIst,
  resolveDailyLimit,
  validateExamSchedule
};
