export const PRESET_SCHOOL_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10',
  'Grade 11', 'Grade 12'
];

export const KSEAB_MAX_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
  'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'
];

export const PRESET_PU_PROGRAMMES = [
  '1st PUC Science', '1st PUC Commerce', '1st PUC Arts',
  '2nd PUC Science', '2nd PUC Commerce', '2nd PUC Arts'
];

export const PRESET_DEGREE_PROGRAMMES = [
  'B.Tech CSE', 'B.E.', 'BCA', 'B.Com', 'BBA', 'B.Sc', 'BA', 'MCA', 'MBA', 'M.Sc', 'M.Tech'
];

const ACADEMIC_LEVEL_ORDER = [
  ...PRESET_SCHOOL_GRADES,
  ...PRESET_PU_PROGRAMMES,
  ...PRESET_DEGREE_PROGRAMMES
];
const ACADEMIC_LEVEL_RANK = new Map(
  ACADEMIC_LEVEL_ORDER.map((name, index) => [name.toLowerCase(), index])
);

export function compareGradeNames(left: string, right: string): number {
  const leftName = String(left || '').trim();
  const rightName = String(right || '').trim();
  const leftRank = ACADEMIC_LEVEL_RANK.get(leftName.toLowerCase());
  const rightRank = ACADEMIC_LEVEL_RANK.get(rightName.toLowerCase());

  if (leftRank !== undefined && rightRank !== undefined) return leftRank - rightRank;
  if (leftRank !== undefined) return -1;
  if (rightRank !== undefined) return 1;
  return leftName.localeCompare(rightName, undefined, { numeric: true, sensitivity: 'base' });
}

export function sortGradeNames(names: readonly string[]): string[] {
  return [...names].sort(compareGradeNames);
}

function getGradeRowName(value: unknown): string {
  if (typeof value !== 'object' || value === null) return '';
  if ('gradeName' in value && typeof value.gradeName === 'string') return value.gradeName;
  if ('name' in value && typeof value.name === 'string') return value.name;
  return '';
}

export function sortGradeRows<T>(rows: readonly T[] | null | undefined): T[] {
  return [...(rows || [])].sort((left, right) =>
    compareGradeNames(getGradeRowName(left), getGradeRowName(right))
  );
}

export function getSectionsForClass(branchDetail: any, className: string): string[] {
  const target = String(className || '').trim().toLowerCase();
  const rows: any[] =
    (Array.isArray(branchDetail?.gradesOrCourses) && branchDetail.gradesOrCourses.length > 0
      ? branchDetail.gradesOrCourses
      : Array.isArray(branchDetail?.academicConfig?.gradeConfigs)
      ? branchDetail.academicConfig.gradeConfigs
      : []) || [];

  const matched = target
    ? rows.find((r: any) => {
        const n = String(r?.name || r?.gradeName || '').trim().toLowerCase();
        return n === target;
      })
    : null;

  const rawSec = matched?.sections;
  let parsed: string[] = [];
  if (Array.isArray(rawSec)) {
    parsed = rawSec.map((s) => String(s || '').trim()).filter(Boolean);
  } else if (typeof rawSec === 'string') {
    parsed = rawSec.split(',').map((s) => s.trim()).filter(Boolean);
  }
  const unique = Array.from(new Set(parsed));
  return unique.length > 0 ? unique : ['A'];
}

export type InstitutionTypeOption = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';

export interface BoardDefinition {
  code: string;
  name: string;
  category: 'SCHOOL' | 'PU' | 'DEGREE';
  maxGrades: string[];
  rangeNote: string;
}

export const BOARD_DEFINITIONS: BoardDefinition[] = [
  { code: 'CBSE', name: 'CBSE', category: 'SCHOOL', maxGrades: PRESET_SCHOOL_GRADES, rangeNote: 'Nursery – Grade 12' },
  { code: 'KSEAB', name: 'KSEAB (Karnataka State Board)', category: 'SCHOOL', maxGrades: KSEAB_MAX_GRADES, rangeNote: 'Nursery – Grade 10 (Classes 11–12 fall under PU)' },
  { code: 'ICSE', name: 'ICSE / ISC (CISCE)', category: 'SCHOOL', maxGrades: PRESET_SCHOOL_GRADES, rangeNote: 'Nursery – Grade 12' },
  { code: 'IB', name: 'IB (PYP / MYP / DP)', category: 'SCHOOL', maxGrades: PRESET_SCHOOL_GRADES, rangeNote: 'PYP (Nursery–5), MYP (6–10), DP/CP (11–12)' },
  { code: 'IGCSE', name: 'Cambridge (IGCSE)', category: 'SCHOOL', maxGrades: PRESET_SCHOOL_GRADES, rangeNote: 'Nursery – Grade 12 (IGCSE 9–10, AS/A Level 11–12)' },
  { code: 'PU_BOARD', name: 'PU Board (DPUE)', category: 'PU', maxGrades: PRESET_PU_PROGRAMMES, rangeNote: '1st PUC & 2nd PUC (Grades 11–12)' },
  { code: 'VTU', name: 'VTU', category: 'DEGREE', maxGrades: PRESET_DEGREE_PROGRAMMES, rangeNote: 'Degree courses (Semesters / Years)' },
  { code: 'AUTONOMOUS', name: 'Autonomous', category: 'DEGREE', maxGrades: PRESET_DEGREE_PROGRAMMES, rangeNote: 'Degree courses (Semesters / Years)' },
  { code: 'UGC', name: 'UGC / University', category: 'DEGREE', maxGrades: PRESET_DEGREE_PROGRAMMES, rangeNote: 'Degree courses (Semesters / Years)' }
];

export interface BoardConfigItem {
  code: string;
  name: string;
  licenceNumber: string;
  fromGrade: string;
  toGrade: string;
}

export function normalizeBoardCode(code: string): string {
  const c = String(code || '').trim().toUpperCase();
  if (c === 'KSE' || c === 'STATE') return 'KSEAB';
  if (c === 'ICSE_ISC' || c === 'CISCE') return 'ICSE';
  if (c === 'CAMBRIDGE') return 'IGCSE';
  if (c === 'DPUE' || c === 'PU') return 'PU_BOARD';
  return c;
}

export function getBoardsForInstitutionType(instType: InstitutionTypeOption): BoardDefinition[] {
  if (instType === 'SCHOOL') return BOARD_DEFINITIONS.filter((b) => b.category === 'SCHOOL');
  if (instType === 'PU_COLLEGE') return BOARD_DEFINITIONS.filter((b) => b.category === 'PU');
  if (instType === 'DEGREE_COLLEGE') return BOARD_DEFINITIONS.filter((b) => b.category === 'DEGREE');
  return BOARD_DEFINITIONS;
}

export function getGradesForBoardCode(boardCode: string): string[] {
  const code = normalizeBoardCode(boardCode);
  const def = BOARD_DEFINITIONS.find((b) => b.code === code);
  if (def) return def.maxGrades;
  if (code === 'NIOS') return PRESET_SCHOOL_GRADES;
  return [];
}

export function getGradesInBoardRange(boardCode: string, fromGrade?: string, toGrade?: string): string[] {
  const maxList = getGradesForBoardCode(boardCode);
  if (maxList.length === 0) return [];
  const f = String(fromGrade || '').trim();
  const t = String(toGrade || '').trim();
  if (!f || !t) return maxList;
  const fIdx = maxList.indexOf(f);
  const tIdx = maxList.indexOf(t);
  if (fIdx === -1 || tIdx === -1 || fIdx > tIdx) return [];
  return maxList.slice(fIdx, tIdx + 1);
}

export function getEligibleGradesForBoardConfigs(
  boardConfigs: Array<{ code: string; fromGrade?: string; toGrade?: string }>,
  institutionType: InstitutionTypeOption
): { schoolGrades: string[]; puProgrammes: string[]; degreeProgrammes: string[] } {
  const union = new Set<string>();
  for (const bc of boardConfigs) {
    for (const g of getGradesInBoardRange(bc.code, bc.fromGrade, bc.toGrade)) {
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

export function validateConsecutiveAcademicYear(yearStr: string): string | null {
  const s = String(yearStr || '').trim();
  const m = s.match(/^(\d{4})-(\d{4})$/);
  if (!m) return 'Academic Year must be YYYY-YYYY (e.g., 2026-2027).';
  const start = Number(m[1]);
  const end = Number(m[2]);
  if (end !== start + 1) return 'Academic Year must have consecutive years (e.g., 2026-2027).';
  return null;
}

export function getEligibleGradesForBoards(
  selectedBoards: string[],
  institutionType: InstitutionTypeOption
): { schoolGrades: string[]; puProgrammes: string[]; degreeProgrammes: string[] } {
  return getEligibleGradesForBoardConfigs(
    selectedBoards.map((code) => ({ code })),
    institutionType
  );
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
