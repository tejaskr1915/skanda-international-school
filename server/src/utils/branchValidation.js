const PRESET_SCHOOL_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10',
  'Grade 11', 'Grade 12'
];

const GRADES_1_TO_10 = [
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'
];

const GRADES_1_TO_12 = [...GRADES_1_TO_10, 'Grade 11', 'Grade 12'];

function getGradesForBoardCode(boardCode) {
  const code = String(boardCode || '').trim().toUpperCase();
  if (code === 'KSE' || code === 'KSEAB' || code === 'STATE') return GRADES_1_TO_10;
  if (code === 'NIOS') return GRADES_1_TO_12;
  if (['CBSE', 'ICSE', 'CISCE', 'ICSE_ISC', 'IB', 'IGCSE', 'CAMBRIDGE'].includes(code)) {
    return PRESET_SCHOOL_GRADES;
  }
  return [];
}

function validateBoardToGradeEligibility(boards, selectedGrades) {
  if (!Array.isArray(boards) || boards.length === 0 || !Array.isArray(selectedGrades) || selectedGrades.length === 0) {
    return null;
  }
  const boardCodes = boards.map((b) => (typeof b === 'string' ? b : b?.code || b?.name || '')).filter(Boolean);
  const schoolBoardsOnly = boardCodes.filter((c) => {
    const up = String(c).toUpperCase();
    return ['KSE', 'KSEAB', 'STATE', 'NIOS', 'CBSE', 'ICSE', 'CISCE', 'ICSE_ISC', 'IB', 'IGCSE', 'CAMBRIDGE'].includes(up);
  });
  if (schoolBoardsOnly.length === 0) return null;

  const union = new Set();
  for (const b of schoolBoardsOnly) {
    for (const g of getGradesForBoardCode(b)) union.add(g);
  }

  for (const g of selectedGrades) {
    if (PRESET_SCHOOL_GRADES.includes(g) && !union.has(g)) {
      return `Grade "${g}" is not eligible under the selected board(s): ${schoolBoardsOnly.join(', ')}.`;
    }
  }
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
  validateAcademicTermsBackend
};
