const PRESET_SCHOOL_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10',
  'Grade 11', 'Grade 12'
];

const KSEAB_MAX_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'
];

const PU_GRADES = [
  '1st PUC Science', '1st PUC Commerce', '1st PUC Arts',
  '2nd PUC Science', '2nd PUC Commerce', '2nd PUC Arts'
];

function getMaxGradesForBoardCode(boardCode) {
  const code = String(boardCode || '').trim().toUpperCase();
  if (code === 'KSE' || code === 'KSEAB' || code === 'STATE') return KSEAB_MAX_GRADES;
  if (code === 'PU_BOARD' || code === 'DPUE' || code === 'PU') return PU_GRADES;
  if (['CBSE', 'ICSE', 'CISCE', 'ICSE_ISC', 'IB', 'IGCSE', 'CAMBRIDGE', 'NIOS'].includes(code)) {
    return PRESET_SCHOOL_GRADES;
  }
  return [];
}

function getBoardRangeGradesBackend(boardObj) {
  const code = String(boardObj?.code || boardObj?.name || '').trim().toUpperCase();
  const maxList = getMaxGradesForBoardCode(code);
  if (maxList.length === 0) return [];
  const fromG = String(boardObj?.fromGrade || '').trim();
  const toG = String(boardObj?.toGrade || '').trim();
  if (!fromG || !toG) return maxList;
  const fromIdx = maxList.indexOf(fromG);
  const toIdx = maxList.indexOf(toG);
  if (fromIdx === -1 || toIdx === -1 || fromIdx > toIdx) return null;
  return maxList.slice(fromIdx, toIdx + 1);
}

function validateBoardToGradeEligibility(boards, selectedGrades) {
  if (!Array.isArray(boards) || boards.length === 0) {
    return null;
  }
  const union = new Set();
  let hasSchoolOrPuBoard = false;

  for (const rawB of boards) {
    const bObj = typeof rawB === 'string' ? { code: rawB } : (rawB || {});
    const code = String(bObj.code || bObj.name || '').trim().toUpperCase();
    const maxList = getMaxGradesForBoardCode(code);
    if (maxList.length === 0) continue;
    hasSchoolOrPuBoard = true;

    const rangeGrades = getBoardRangeGradesBackend(bObj);
    if (rangeGrades === null) {
      return `Invalid From/To Grade range for board ${bObj.name || code}. Ensure From Grade <= To Grade within allowed board coverage.`;
    }
    for (const g of rangeGrades) union.add(g);
  }

  if (!hasSchoolOrPuBoard || !Array.isArray(selectedGrades) || selectedGrades.length === 0) {
    return null;
  }

  for (const g of selectedGrades) {
    if ((PRESET_SCHOOL_GRADES.includes(g) || PU_GRADES.includes(g)) && !union.has(g)) {
      return `Grade "${g}" is outside the approved From–To range of the selected board(s).`;
    }
  }
  return null;
}

function validateConsecutiveAcademicYearBackend(yearStr) {
  const s = String(yearStr || '').trim();
  const m = s.match(/^(\d{4})-(\d{4})$/);
  if (!m) return 'Active Academic Year must be in YYYY-YYYY format (e.g., 2026-2027).';
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (end !== start + 1) return 'Active Academic Year must have consecutive years (e.g., 2026-2027).';
  return null;
}

function validateAcademicTermsBackend(termStructure, terms) {
  if (!termStructure && !terms) return null;
  const expectedCount = termStructure === '3_TERMS' ? 3 : 2;
  if (!Array.isArray(terms) || terms.length < expectedCount) {
    return `All ${expectedCount} academic terms must have Start Date and End Date.`;
  }
  const parsed = [];
  for (let i = 0; i < expectedCount; i++) {
    const t = terms[i] || {};
    const label = t.label || `Term ${i + 1}`;
    const sTime = Date.parse(String(t.startDate || '').trim());
    const eTime = Date.parse(String(t.endDate || '').trim());
    if (Number.isNaN(sTime) || Number.isNaN(eTime)) {
      return `${label}: Valid Start Date and End Date are required.`;
    }
    if (sTime >= eTime) {
      return `${label}: Start Date must be strictly earlier than End Date.`;
    }
    parsed.push({ start: sTime, end: eTime, label });
  }
  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i - 1].end >= parsed[i].start) {
      return `${parsed[i].label} Start Date must be strictly after ${parsed[i - 1].label} End Date.`;
    }
  }
  return null;
}

module.exports = {
  validateBoardToGradeEligibility,
  validateAcademicTermsBackend,
  validateConsecutiveAcademicYearBackend
};
