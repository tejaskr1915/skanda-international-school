export const PRESET_SCHOOL_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10',
  'Grade 11', 'Grade 12'
];

export const PRESET_PU_PROGRAMMES = [
  '1st PUC Science', '1st PUC Commerce', '1st PUC Arts',
  '2nd PUC Science', '2nd PUC Commerce', '2nd PUC Arts'
];

export const PRESET_DEGREE_PROGRAMMES = [
  'B.Tech CSE', 'B.E.', 'BCA', 'B.Com', 'BBA', 'B.Sc', 'BA', 'MCA', 'MBA', 'M.Sc', 'M.Tech'
];

const GRADES_1_TO_10 = [
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'
];

const GRADES_1_TO_12 = [...GRADES_1_TO_10, 'Grade 11', 'Grade 12'];

export function getGradesForBoardCode(boardCode: string): string[] {
  const code = String(boardCode || '').trim().toUpperCase();
  if (code === 'KSE' || code === 'KSEAB' || code === 'STATE') return GRADES_1_TO_10;
  if (code === 'NIOS') return GRADES_1_TO_12;
  if (['CBSE', 'ICSE', 'CISCE', 'ICSE_ISC', 'IB', 'IGCSE', 'CAMBRIDGE'].includes(code)) {
    return PRESET_SCHOOL_GRADES;
  }
  if (['PU_BOARD', 'DPUE', 'PU'].includes(code)) {
    return PRESET_PU_PROGRAMMES;
  }
  if (['VTU', 'AUTONOMOUS', 'UNIVERSITY', 'BCU', 'BU', 'UOM', 'RGUHS', 'DEEMED', 'UGC_AICTE'].includes(code)) {
    return PRESET_DEGREE_PROGRAMMES;
  }
  return [];
}

export function getEligibleGradesForBoards(
  selectedBoards: string[],
  institutionType: 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL'
): { schoolGrades: string[]; puProgrammes: string[]; degreeProgrammes: string[] } {
  const union = new Set<string>();
  for (const b of selectedBoards) {
    for (const g of getGradesForBoardCode(b)) {
      union.add(g);
    }
  }

  const schoolGrades = (institutionType === 'SCHOOL' || institutionType === 'MULTI_LEVEL')
    ? PRESET_SCHOOL_GRADES.filter((g) => union.has(g))
    : [];

  const puProgrammes = (institutionType === 'PU_COLLEGE' || institutionType === 'MULTI_LEVEL')
    ? PRESET_PU_PROGRAMMES.filter((g) => union.has(g))
    : [];

  const degreeProgrammes = (institutionType === 'DEGREE_COLLEGE' || institutionType === 'MULTI_LEVEL')
    ? PRESET_DEGREE_PROGRAMMES.filter((g) => union.has(g))
    : [];

  return { schoolGrades, puProgrammes, degreeProgrammes };
}

export interface AcademicTermInput {
  label: string;
  startDate: string;
  endDate: string;
}

export function validateAcademicTerms(
  termStructure: '2_TERMS' | '3_TERMS',
  terms: AcademicTermInput[]
): string | null {
  const expectedCount = termStructure === '3_TERMS' ? 3 : 2;
  if (!Array.isArray(terms) || terms.length < expectedCount) {
    return `Please fill Start Date and End Date for all ${expectedCount} terms.`;
  }

  const activeTerms = terms.slice(0, expectedCount);
  const parsed: Array<{ start: number; end: number; label: string }> = [];

  for (let i = 0; i < activeTerms.length; i++) {
    const t = activeTerms[i];
    const label = t.label || `Term ${i + 1}`;
    const sStr = String(t.startDate || '').trim();
    const eStr = String(t.endDate || '').trim();
    if (!sStr || !eStr) {
      return `${label}: Start Date and End Date are required.`;
    }
    const sTime = Date.parse(sStr);
    const eTime = Date.parse(eStr);
    if (Number.isNaN(sTime) || Number.isNaN(eTime)) {
      return `${label}: Enter valid dates (YYYY-MM-DD).`;
    }
    if (sTime >= eTime) {
      return `${label}: Start Date must be strictly earlier than End Date.`;
    }
    parsed.push({ start: sTime, end: eTime, label });
  }

  for (let i = 1; i < parsed.length; i++) {
    if (parsed[i - 1].end >= parsed[i].start) {
      return `${parsed[i].label} Start Date must be strictly after ${parsed[i - 1].label} End Date (zero overlap).`;
    }
  }

  return null;
}
