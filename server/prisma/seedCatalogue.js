/* eslint-disable no-console */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
if (!process.env.DATABASE_URL && process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME) {
  const dbPort = process.env.DB_PORT || '3306';
  const dbPass = encodeURIComponent(process.env.DB_PASSWORD || '');
  process.env.DATABASE_URL = `mysql://${process.env.DB_USER}:${dbPass}@${process.env.DB_HOST}:${dbPort}/${process.env.DB_NAME}`;
}
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const STATES_AND_UTS = [
  // 28 States
  { name: 'Andhra Pradesh', type: 'STATE', defaultStateBoardName: 'Andhra Pradesh State Board', defaultRegionalLanguage: 'Telugu', additionalLanguagesJson: ['Telugu', 'Urdu'] },
  { name: 'Arunachal Pradesh', type: 'STATE', defaultStateBoardName: 'Arunachal Pradesh State Board', defaultRegionalLanguage: 'Hindi / English', additionalLanguagesJson: ['Hindi', 'English'] },
  { name: 'Assam', type: 'STATE', defaultStateBoardName: 'SEBA / AHSEC Assam State Board', defaultRegionalLanguage: 'Assamese', additionalLanguagesJson: ['Assamese', 'Bengali', 'Bodo'] },
  { name: 'Bihar', type: 'STATE', defaultStateBoardName: 'BSEB Bihar State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Urdu', 'Maithili'] },
  { name: 'Chhattisgarh', type: 'STATE', defaultStateBoardName: 'CGBSE Chhattisgarh State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Chhattisgarhi'] },
  { name: 'Goa', type: 'STATE', defaultStateBoardName: 'GBSHSE Goa State Board', defaultRegionalLanguage: 'Konkani', additionalLanguagesJson: ['Konkani', 'Marathi'] },
  { name: 'Gujarat', type: 'STATE', defaultStateBoardName: 'GSEB Gujarat State Board', defaultRegionalLanguage: 'Gujarati', additionalLanguagesJson: ['Gujarati', 'Hindi'] },
  { name: 'Haryana', type: 'STATE', defaultStateBoardName: 'HBSE Haryana State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Punjabi'] },
  { name: 'Himachal Pradesh', type: 'STATE', defaultStateBoardName: 'HPBOSE Himachal Pradesh State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Sanskrit'] },
  { name: 'Jharkhand', type: 'STATE', defaultStateBoardName: 'JAC Jharkhand State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Santhali', 'Urdu'] },
  { name: 'Karnataka', type: 'STATE', defaultStateBoardName: 'Karnataka State Board / KSEAB & DPUE PUC', defaultRegionalLanguage: 'Kannada', additionalLanguagesJson: ['Kannada', 'Urdu', 'Marathi', 'Tamil', 'Telugu'] },
  { name: 'Kerala', type: 'STATE', defaultStateBoardName: 'Kerala State Board / DHSE', defaultRegionalLanguage: 'Malayalam', additionalLanguagesJson: ['Malayalam', 'Tamil', 'Kannada'] },
  { name: 'Madhya Pradesh', type: 'STATE', defaultStateBoardName: 'MPBSE Madhya Pradesh State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Urdu'] },
  { name: 'Maharashtra', type: 'STATE', defaultStateBoardName: 'Maharashtra State Board / MSBSHSE', defaultRegionalLanguage: 'Marathi', additionalLanguagesJson: ['Marathi', 'Hindi', 'Urdu'] },
  { name: 'Manipur', type: 'STATE', defaultStateBoardName: 'BOSEM / COHSEM Manipur State Board', defaultRegionalLanguage: 'Manipuri (Meitei)', additionalLanguagesJson: ['Manipuri (Meitei)', 'English'] },
  { name: 'Meghalaya', type: 'STATE', defaultStateBoardName: 'MBOSE Meghalaya State Board', defaultRegionalLanguage: 'Khasi / Garo / English', additionalLanguagesJson: ['Khasi', 'Garo', 'English'] },
  { name: 'Mizoram', type: 'STATE', defaultStateBoardName: 'MBSE Mizoram State Board', defaultRegionalLanguage: 'Mizo', additionalLanguagesJson: ['Mizo', 'English'] },
  { name: 'Nagaland', type: 'STATE', defaultStateBoardName: 'NBSE Nagaland State Board', defaultRegionalLanguage: 'English', additionalLanguagesJson: ['English', 'Ao', 'Sumi'] },
  { name: 'Odisha', type: 'STATE', defaultStateBoardName: 'BSE / CHSE Odisha State Board', defaultRegionalLanguage: 'Odia', additionalLanguagesJson: ['Odia', 'Hindi'] },
  { name: 'Punjab', type: 'STATE', defaultStateBoardName: 'PSEB Punjab State Board', defaultRegionalLanguage: 'Punjabi', additionalLanguagesJson: ['Punjabi', 'Hindi'] },
  { name: 'Rajasthan', type: 'STATE', defaultStateBoardName: 'RBSE Rajasthan State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Sanskrit'] },
  { name: 'Sikkim', type: 'STATE', defaultStateBoardName: 'Sikkim State Board', defaultRegionalLanguage: 'Nepali / Sikkimese', additionalLanguagesJson: ['Nepali', 'Bhutia', 'Lepcha'] },
  { name: 'Tamil Nadu', type: 'STATE', defaultStateBoardName: 'Tamil Nadu State Board', defaultRegionalLanguage: 'Tamil', additionalLanguagesJson: ['Tamil', 'Telugu', 'Urdu'] },
  { name: 'Telangana', type: 'STATE', defaultStateBoardName: 'Telangana State Board / TSBIE', defaultRegionalLanguage: 'Telugu', additionalLanguagesJson: ['Telugu', 'Urdu'] },
  { name: 'Tripura', type: 'STATE', defaultStateBoardName: 'TBSE Tripura State Board', defaultRegionalLanguage: 'Bengali / Kokborok', additionalLanguagesJson: ['Bengali', 'Kokborok'] },
  { name: 'Uttar Pradesh', type: 'STATE', defaultStateBoardName: 'UPMSP Uttar Pradesh State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Urdu', 'Sanskrit'] },
  { name: 'Uttarakhand', type: 'STATE', defaultStateBoardName: 'UBSE Uttarakhand State Board', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Sanskrit'] },
  { name: 'West Bengal', type: 'STATE', defaultStateBoardName: 'WBBSE / WBCHSE West Bengal State Board', defaultRegionalLanguage: 'Bengali', additionalLanguagesJson: ['Bengali', 'Nepali', 'Hindi'] },
  // 8 Union Territories
  { name: 'Andaman and Nicobar Islands', type: 'UT', defaultStateBoardName: 'CBSE / Andaman & Nicobar Education Board', defaultRegionalLanguage: 'Hindi / Bengali / Tamil', additionalLanguagesJson: ['Hindi', 'Bengali', 'Tamil', 'Telugu'] },
  { name: 'Chandigarh', type: 'UT', defaultStateBoardName: 'CBSE / Chandigarh Education Board', defaultRegionalLanguage: 'Punjabi / Hindi', additionalLanguagesJson: ['Punjabi', 'Hindi'] },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'UT', defaultStateBoardName: 'GSEB / UT Education Board', defaultRegionalLanguage: 'Gujarati', additionalLanguagesJson: ['Gujarati', 'Hindi', 'Marathi'] },
  { name: 'Delhi', type: 'UT', defaultStateBoardName: 'DBSE / CBSE Delhi', defaultRegionalLanguage: 'Hindi', additionalLanguagesJson: ['Hindi', 'Punjabi', 'Urdu'] },
  { name: 'Jammu and Kashmir', type: 'UT', defaultStateBoardName: 'JKBOSE Jammu & Kashmir State Board', defaultRegionalLanguage: 'Urdu / Kashmiri / Dogri', additionalLanguagesJson: ['Urdu', 'Kashmiri', 'Dogri', 'Hindi'] },
  { name: 'Ladakh', type: 'UT', defaultStateBoardName: 'JKBOSE / CBSE Ladakh', defaultRegionalLanguage: 'Ladakhi / Urdu / Hindi', additionalLanguagesJson: ['Ladakhi', 'Urdu', 'Hindi'] },
  { name: 'Lakshadweep', type: 'UT', defaultStateBoardName: 'Kerala State Board / Lakshadweep', defaultRegionalLanguage: 'Malayalam', additionalLanguagesJson: ['Malayalam', 'Mahl'] },
  { name: 'Puducherry', type: 'UT', defaultStateBoardName: 'Tamil Nadu / Puducherry State Board', defaultRegionalLanguage: 'Tamil / French', additionalLanguagesJson: ['Tamil', 'French', 'Malayalam', 'Telugu'] }
];

const BOARDS_AND_UNIVERSITIES = [
  // School Boards
  { code: 'CBSE', name: 'CBSE', category: 'SCHOOL_BOARD', isStateBoard: false },
  { code: 'CISCE', name: 'CISCE (ICSE / ISC)', category: 'SCHOOL_BOARD', isStateBoard: false },
  { code: 'STATE', name: 'State Board', category: 'SCHOOL_BOARD', isStateBoard: true },
  { code: 'NIOS', name: 'NIOS', category: 'SCHOOL_BOARD', isStateBoard: false },
  { code: 'IB', name: 'IB', category: 'SCHOOL_BOARD', isStateBoard: false },
  { code: 'CAMBRIDGE', name: 'Cambridge International', category: 'SCHOOL_BOARD', isStateBoard: false },
  // UG / PG Universities & Affiliations
  { code: 'VTU', name: 'Visvesvaraya Technological University (VTU)', category: 'UNIVERSITY', isStateBoard: false },
  { code: 'BCU', name: 'Bengaluru City University', category: 'UNIVERSITY', isStateBoard: false },
  { code: 'BU', name: 'Bangalore University', category: 'UNIVERSITY', isStateBoard: false },
  { code: 'UOM', name: 'University of Mysore', category: 'UNIVERSITY', isStateBoard: false },
  { code: 'RGUHS', name: 'Rajiv Gandhi University of Health Sciences (RGUHS)', category: 'UNIVERSITY', isStateBoard: false },
  { code: 'AUTONOMOUS', name: 'Autonomous', category: 'AUTONOMOUS', isStateBoard: false },
  { code: 'DEEMED', name: 'Deemed University', category: 'UNIVERSITY', isStateBoard: false },
  { code: 'UGC_AICTE', name: 'UGC / AICTE Affiliated', category: 'UNIVERSITY', isStateBoard: false }
];

const PROGRAMMES = [
  { code: 'PRE_PRIMARY', name: 'Pre-Primary', subtitle: 'Nursery, LKG, UKG', displayOrder: 1, requiresSecondLanguage: false, supportsStreams: false, supportsSpecializations: false },
  { code: 'PRIMARY', name: 'Primary', subtitle: 'Grade 1 to Grade 5', displayOrder: 2, requiresSecondLanguage: true, supportsStreams: false, supportsSpecializations: false },
  { code: 'SECONDARY', name: 'Secondary', subtitle: 'Grade 6 to Grade 10', displayOrder: 3, requiresSecondLanguage: true, supportsStreams: false, supportsSpecializations: false },
  { code: 'SENIOR_SECONDARY_PU', name: 'Senior Secondary / PU', subtitle: 'Grade 11, Grade 12, 1st PU & 2nd PU', displayOrder: 4, requiresSecondLanguage: true, supportsStreams: true, supportsSpecializations: true },
  { code: 'UG', name: 'Undergraduate (UG)', subtitle: 'B.Tech, BCA, BBA, B.Com, B.Sc, BA & More', displayOrder: 5, requiresSecondLanguage: false, supportsStreams: false, supportsSpecializations: true },
  { code: 'PG', name: 'Postgraduate (PG)', subtitle: 'MBA, MCA, M.Sc, M.Tech, M.Com, MA & More', displayOrder: 6, requiresSecondLanguage: false, supportsStreams: false, supportsSpecializations: true }
];

const COURSES_BY_PROGRAMME = {
  PRE_PRIMARY: [
    { code: 'NURSERY', name: 'Nursery', levelType: 'CLASS', displayOrder: 1, classFocusSummary: 'Language and Stories, Numbers, Art and Craft, Rhymes and Music, Play and Motor Skills' },
    { code: 'LKG', name: 'LKG', levelType: 'CLASS', displayOrder: 2, classFocusSummary: 'Phonics and Reading, Numbers and Counting, Art and Craft, Rhymes and Music, Play and Motor Skills' },
    { code: 'UKG', name: 'UKG', levelType: 'CLASS', displayOrder: 3, classFocusSummary: 'Reading and Writing, Maths Readiness, Art and Craft, Music and Dance, Play and Motor Skills' }
  ],
  PRIMARY: [
    { code: 'GRADE_1', name: 'Grade 1', levelType: 'CLASS', displayOrder: 1 },
    { code: 'GRADE_2', name: 'Grade 2', levelType: 'CLASS', displayOrder: 2 },
    { code: 'GRADE_3', name: 'Grade 3', levelType: 'CLASS', displayOrder: 3 },
    { code: 'GRADE_4', name: 'Grade 4', levelType: 'CLASS', displayOrder: 4 },
    { code: 'GRADE_5', name: 'Grade 5', levelType: 'CLASS', displayOrder: 5 }
  ],
  SECONDARY: [
    { code: 'GRADE_6', name: 'Grade 6', levelType: 'CLASS', displayOrder: 1 },
    { code: 'GRADE_7', name: 'Grade 7', levelType: 'CLASS', displayOrder: 2 },
    { code: 'GRADE_8', name: 'Grade 8', levelType: 'CLASS', displayOrder: 3 },
    { code: 'GRADE_9', name: 'Grade 9', levelType: 'CLASS', displayOrder: 4 },
    { code: 'GRADE_10', name: 'Grade 10', levelType: 'CLASS', displayOrder: 5 }
  ],
  SENIOR_SECONDARY_PU: [
    { code: 'GRADE_11', name: 'Grade 11', levelType: 'CLASS', displayOrder: 1 },
    { code: 'GRADE_12', name: 'Grade 12', levelType: 'CLASS', displayOrder: 2 },
    { code: '1ST_PU', name: '1st PU', levelType: 'CLASS', displayOrder: 3 },
    { code: '2ND_PU', name: '2nd PU', levelType: 'CLASS', displayOrder: 4 }
  ],
  UG: [
    { code: 'BTECH', name: 'B.Tech', levelType: 'DEGREE', displayOrder: 1 },
    { code: 'BCA', name: 'BCA', levelType: 'DEGREE', displayOrder: 2 },
    { code: 'BBA', name: 'BBA', levelType: 'DEGREE', displayOrder: 3 },
    { code: 'BCOM', name: 'B.Com', levelType: 'DEGREE', displayOrder: 4 },
    { code: 'BSC', name: 'B.Sc', levelType: 'DEGREE', displayOrder: 5 },
    { code: 'BA', name: 'BA', levelType: 'DEGREE', displayOrder: 6 },
    { code: 'BARCH', name: 'B.Arch', levelType: 'DEGREE', displayOrder: 7 },
    { code: 'BPHARM', name: 'B.Pharm', levelType: 'DEGREE', displayOrder: 8 },
    { code: 'BED', name: 'B.Ed', levelType: 'DEGREE', displayOrder: 9 },
    { code: 'LLB', name: 'LLB', levelType: 'DEGREE', displayOrder: 10 },
    { code: 'MBBS', name: 'MBBS', levelType: 'DEGREE', displayOrder: 11 },
    { code: 'BDS', name: 'BDS', levelType: 'DEGREE', displayOrder: 12 },
    { code: 'BPT', name: 'BPT', levelType: 'DEGREE', displayOrder: 13 },
    { code: 'BDES', name: 'B.Des', levelType: 'DEGREE', displayOrder: 14 }
  ],
  PG: [
    { code: 'MBA', name: 'MBA', levelType: 'DEGREE', displayOrder: 1 },
    { code: 'MCA', name: 'MCA', levelType: 'DEGREE', displayOrder: 2 },
    { code: 'MSC', name: 'M.Sc', levelType: 'DEGREE', displayOrder: 3 },
    { code: 'MTECH', name: 'M.Tech', levelType: 'DEGREE', displayOrder: 4 },
    { code: 'MCOM', name: 'M.Com', levelType: 'DEGREE', displayOrder: 5 },
    { code: 'MA', name: 'MA', levelType: 'DEGREE', displayOrder: 6 },
    { code: 'MPHARM', name: 'M.Pharm', levelType: 'DEGREE', displayOrder: 7 },
    { code: 'MARCH', name: 'M.Arch', levelType: 'DEGREE', displayOrder: 8 },
    { code: 'MED', name: 'M.Ed', levelType: 'DEGREE', displayOrder: 9 },
    { code: 'LLM', name: 'LLM', levelType: 'DEGREE', displayOrder: 10 },
    { code: 'MSW', name: 'MSW', levelType: 'DEGREE', displayOrder: 11 }
  ]
};

const PU_STREAMS_AND_COMBINATIONS = [
  { kind: 'STREAM', name: 'Science', code: 'SCIENCE', parentStreamName: 'Science' },
  { kind: 'STREAM', name: 'Commerce', code: 'COMMERCE', parentStreamName: 'Commerce' },
  { kind: 'STREAM', name: 'Arts / Humanities', code: 'ARTS', parentStreamName: 'Arts / Humanities' },
  { kind: 'COMBINATION', name: 'PCMB (Physics, Chemistry, Mathematics, Biology)', code: 'PCMB', parentStreamName: 'Science' },
  { kind: 'COMBINATION', name: 'PCMC (Physics, Chemistry, Mathematics, Computer Science)', code: 'PCMC', parentStreamName: 'Science' },
  { kind: 'COMBINATION', name: 'PCME (Physics, Chemistry, Mathematics, Electronics)', code: 'PCME', parentStreamName: 'Science' },
  { kind: 'COMBINATION', name: 'PCMS (Physics, Chemistry, Mathematics, Statistics)', code: 'PCMS', parentStreamName: 'Science' },
  { kind: 'COMBINATION', name: 'PCBT (Physics, Chemistry, Biology, Biotechnology)', code: 'PCBT', parentStreamName: 'Science' },
  { kind: 'COMBINATION', name: 'CEBA (Computer Science, Economics, Business Studies, Accountancy)', code: 'CEBA', parentStreamName: 'Commerce' },
  { kind: 'COMBINATION', name: 'SEBA (Statistics, Economics, Business Studies, Accountancy)', code: 'SEBA', parentStreamName: 'Commerce' },
  { kind: 'COMBINATION', name: 'MEBA (Basic Mathematics, Economics, Business Studies, Accountancy)', code: 'MEBA', parentStreamName: 'Commerce' },
  { kind: 'COMBINATION', name: 'HEPS (History, Economics, Political Science, Sociology)', code: 'HEPS', parentStreamName: 'Arts / Humanities' }
];

const DEGREE_SPECIALIZATIONS = {
  // 14 UG Degrees
  BTECH: [
    'Computer Science Engineering', 'Information Technology', 'Electronics and Communication',
    'Electrical and Electronics', 'Mechanical Engineering', 'Civil Engineering',
    'Artificial Intelligence and Machine Learning', 'Data Science', 'Cyber Security',
    'Robotics and Automation', 'Chemical Engineering', 'Biotechnology',
    'Aerospace Engineering', 'Electronics and Instrumentation', 'Other / Not Listed'
  ],
  BCA: [
    'Computer Applications', 'Software Development', 'Data Science', 'Artificial Intelligence',
    'Cyber Security', 'Cloud Computing', 'Web and Mobile App Development', 'Other / Not Listed'
  ],
  BBA: [
    'Finance', 'Marketing', 'Human Resources', 'Business Analytics', 'International Business',
    'Entrepreneurship', 'Logistics and Supply Chain', 'Digital Marketing', 'Other / Not Listed'
  ],
  BCOM: [
    'General', 'Accounting', 'Finance', 'Computer Applications', 'Taxation',
    'Banking and Insurance', 'Business Analytics', 'International Business',
    'Professional (CA / ACCA / CMA foundation)', 'Other / Not Listed'
  ],
  BSC: [
    'Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'Biotechnology', 'Biology',
    'Electronics', 'Statistics', 'Microbiology', 'Biochemistry', 'Botany', 'Zoology',
    'Environmental Science', 'Data Science', 'Forensic Science', 'Psychology', 'Other / Not Listed'
  ],
  BA: [
    'English', 'Economics', 'History', 'Psychology', 'Political Science', 'Sociology',
    'Geography', 'Journalism and Mass Communication', 'Public Administration', 'Philosophy',
    'Languages (Kannada, Hindi, Sanskrit, Telugu, Tamil)', 'Other / Not Listed'
  ],
  BARCH: ['Architecture (5-year programme)', 'Other / Not Listed'],
  BPHARM: ['Pharmacy', 'Other / Not Listed'],
  BED: ['Science', 'Mathematics', 'Social Science', 'English', 'Languages', 'Other / Not Listed'],
  LLB: ['LLB (3-year)', 'BA LLB (5-year)', 'BBA LLB (5-year)', 'B.Com LLB (5-year)', 'Other / Not Listed'],
  MBBS: ['Medicine and Surgery', 'Other / Not Listed'],
  BDS: ['Dental Surgery', 'Other / Not Listed'],
  BPT: ['Physiotherapy', 'Other / Not Listed'],
  BDES: [
    'Fashion Design', 'Interior Design', 'Graphic / Communication Design',
    'Product Design', 'UX / Interaction Design', 'Animation and VFX', 'Other / Not Listed'
  ],
  // 11 PG Degrees
  MBA: [
    'Finance', 'Marketing', 'Human Resources', 'Operations', 'Business Analytics',
    'International Business', 'Healthcare Management', 'Digital Marketing',
    'Supply Chain and Logistics', 'Entrepreneurship', 'Banking and Insurance',
    'Information Technology Management', 'Other / Not Listed'
  ],
  MCA: [
    'Computer Applications', 'Software Development', 'Data Science',
    'Artificial Intelligence and Machine Learning', 'Cyber Security', 'Cloud Computing', 'Other / Not Listed'
  ],
  MSC: [
    'Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'Biotechnology', 'Statistics',
    'Electronics', 'Microbiology', 'Biochemistry', 'Botany', 'Zoology',
    'Environmental Science', 'Data Science', 'Psychology', 'Other / Not Listed'
  ],
  MTECH: [
    'Computer Science', 'Artificial Intelligence', 'Data Science', 'Electronics',
    'Mechanical Engineering', 'VLSI Design', 'Embedded Systems', 'Structural Engineering',
    'Thermal Engineering', 'Power Systems', 'Cyber Security', 'Robotics and Automation', 'Other / Not Listed'
  ],
  MCOM: [
    'Accounting and Finance', 'Taxation', 'Banking', 'International Business',
    'Business Analytics', 'Computer Applications', 'Other / Not Listed'
  ],
  MA: [
    'English', 'Economics', 'History', 'Psychology', 'Political Science', 'Sociology',
    'Geography', 'Journalism and Mass Communication', 'Public Administration', 'Philosophy',
    'Languages (Kannada, Hindi, Sanskrit)', 'Other / Not Listed'
  ],
  MPHARM: [
    'Pharmaceutics', 'Pharmacology', 'Pharmaceutical Chemistry',
    'Pharmacognosy', 'Pharmaceutical Analysis', 'Other / Not Listed'
  ],
  MARCH: ['Architecture', 'Urban Design', 'Landscape Architecture', 'Sustainable Architecture', 'Other / Not Listed'],
  MED: ['Curriculum and Instruction', 'Educational Technology', 'Guidance and Counselling', 'Special Education', 'Educational Leadership', 'Other / Not Listed'],
  LLM: ['Constitutional Law', 'Corporate Law', 'Criminal Law', 'Intellectual Property Law', 'International Law', 'Family Law', 'Other / Not Listed'],
  MSW: ['Medical and Psychiatric Social Work', 'Community Development', 'Human Resource Management', 'Family and Child Welfare', 'Other / Not Listed']
};

const SUBJECT_CATALOGUE = {
  PRE_PRIMARY: {
    core: [
      'English (Alphabet and Phonics)',
      'Basic Mathematics (Numbers and Counting)',
      'Environmental Awareness',
      'Rhymes and Stories',
      'Drawing and Colouring',
      'Art and Craft',
      'Physical Activities and Outdoor Play',
      'Social Skills and Good Habits',
      'Motor Skills (Hand-Eye Coordination)',
      'Music and Movement',
      'Moral Values and Circle Time',
      'Sensory Play'
    ],
    secondLanguages: [],
    additional: [
      'Dance', 'Yoga', 'Storytelling Club', 'Spoken Hindi',
      'Regional Language (Introduction)', 'Abacus', 'Clay Modelling',
      'Basic Computer Awareness', 'Other / Not Listed'
    ]
  },
  PRIMARY_1_2: {
    core: [
      'English (Reading, Writing and Grammar)',
      'Mathematics',
      'Environmental Studies (EVS)',
      'General Knowledge',
      'Art and Craft',
      'Physical Education',
      'Moral Science / Value Education'
    ],
    secondLanguages: [
      '__STATE_LANGUAGE__', 'Hindi Course-A', 'Hindi Course-B (beginner level)',
      'Sanskrit', 'Urdu', 'Arabic', 'Other / Not listed'
    ],
    additional: [
      'Computer Basics', 'Music (Vocal)', 'Dance', 'Abacus', 'Yoga',
      'Drawing and Painting', 'Storytelling and Public Speaking', 'Spoken English', 'Other / Not Listed'
    ]
  },
  PRIMARY_3_5: {
    core: [
      'English (Reading, Writing and Grammar)',
      'Mathematics',
      'Environmental Studies / Science',
      'Social Studies',
      'General Knowledge',
      'ICT Basics',
      'Physical Education',
      'Art and Craft',
      'Moral Science / Value Education'
    ],
    secondLanguages: [
      '__STATE_LANGUAGE__', 'Hindi Course-A', 'Hindi Course-B (beginner level)',
      'Sanskrit', 'Urdu', 'Arabic', 'Other / Not listed'
    ],
    additional: [
      'Music (Vocal / Instrumental)', 'Dance', 'Abacus', 'Yoga', 'Robotics and Coding',
      'Drawing and Painting', 'Public Speaking and Elocution', 'Spoken English', 'Chess',
      'Sports Training (Cricket, Football, Basketball, Athletics)', 'Other / Not Listed'
    ]
  },
  SECONDARY_6_8: {
    core: [
      'English (Language and Literature)',
      'Mathematics',
      'Science (Physics, Chemistry, Biology)',
      'Social Science (History, Civics, Geography, Economics)',
      'ICT / Computer Science Basics',
      'Physical Education and Health',
      'Moral Science / Value Education'
    ],
    secondLanguages: [
      '__STATE_LANGUAGE__', 'Hindi Course-A', 'Hindi Course-B (beginner level)',
      'Sanskrit', 'Urdu', 'Arabic', 'French (Foreign Language)', 'German (Foreign Language)', 'Other / Not listed'
    ],
    additional: [
      'Third Language', 'Computer Applications', 'Artificial Intelligence (Introduction)',
      'Robotics and Coding', 'Art Education (Drawing and Painting)', 'Music (Vocal / Instrumental)',
      'Dance', 'Drama and Theatre', 'Home Science', 'Yoga', 'Sports Training',
      'Environmental Education', 'Other / Not Listed'
    ]
  },
  SECONDARY_9_10: {
    core: [
      'English (Language and Literature)',
      'Mathematics',
      'Science (Physics, Chemistry, Biology)',
      'Social Science (History, Civics, Geography, Economics)',
      'Information and Communication Technology (ICT)',
      'Physical Education and Health'
    ],
    secondLanguages: [
      '__STATE_LANGUAGE__', 'Hindi Course-A', 'Hindi Course-B (beginner level)',
      'Sanskrit', 'Urdu', 'Arabic', 'French (Foreign Language)', 'German (Foreign Language)', 'Other / Not listed'
    ],
    additional: [
      'Third Language', 'Computer Applications', 'Information Technology (Skill Subject)',
      'Artificial Intelligence', 'Economic Applications', 'Commercial Applications',
      'Environmental Applications', 'Technical Drawing Applications', 'Home Science',
      'Fashion Designing', 'Art Education', 'Music (Vocal / Instrumental)',
      'Dance', 'Drama and Theatre', 'Mass Media', 'Other / Not Listed'
    ]
  },
  PU: {
    core: ['English'],
    secondLanguages: [
      '__STATE_LANGUAGE__', 'Hindi', 'Sanskrit', 'Urdu', 'Tamil', 'Telugu',
      'Malayalam', 'Marathi', 'Arabic', 'French', 'German', 'Other / Not listed'
    ],
    sciencePool: ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Computer Science', 'Electronics', 'Statistics', 'Biotechnology'],
    commercePool: ['Accountancy', 'Business Studies', 'Economics', 'Mathematics', 'Statistics', 'Computer Science', 'Basic Mathematics', 'Entrepreneurship'],
    artsPool: [
      'History', 'Political Science', 'Geography', 'Sociology', 'Psychology', 'Economics',
      'Philosophy', 'Education', 'Home Science', 'Journalism and Mass Communication',
      'Fine Arts', 'Music', 'Logic', 'Kannada Literature', 'Hindi Literature', 'Sanskrit Literature',
      'Urdu Literature', 'Telugu Literature', 'Tamil Literature', 'Malayalam Literature'
    ],
    additional: [
      'Computer Science', 'Mathematics', 'Statistics', 'Psychology', 'Economics',
      'Physical Education', 'Environmental Science', 'Entrepreneurship', 'Biotechnology',
      'Electronics', 'Home Science', 'Fine Arts', 'Music', 'Yoga', 'Other / Not Listed'
    ]
  },
  UG_PG: {
    core: ['Core Foundation & Discipline Major', 'Research / Laboratory Practicum', 'University Project / Seminar'],
    addons: [
      'Communication Skills', 'Soft Skills and Aptitude', 'Personality Development',
      'Data Analytics (Certificate)', 'Digital Marketing (Certificate)', 'Financial Literacy',
      'Foreign Language', 'Entrepreneurship', 'Research Methodology', 'Environmental Studies', 'Other / Not Listed'
    ]
  }
};

async function ensureSubject(name, category = 'CORE', isLanguage = false) {
  return prisma.subjectMaster.upsert({
    where: { name },
    update: { category, isLanguage, isActive: true },
    create: { name, category, isLanguage, isCustom: false, isActive: true }
  });
}

async function ensureMapping({ programmeId, courseClassId = null, streamSpecializationId = null, subjectId, roleType, displayOrder = 0 }) {
  const existing = await prisma.curriculumSubjectMapping.findFirst({
    where: {
      branchId: null,
      boardId: null,
      programmeId,
      courseClassId,
      streamSpecializationId,
      subjectId,
      roleType
    }
  });
  if (existing) return existing;
  return prisma.curriculumSubjectMapping.create({
    data: {
      branchId: null,
      boardId: null,
      programmeId,
      courseClassId,
      streamSpecializationId,
      subjectId,
      roleType,
      isEnabled: true,
      displayOrder
    }
  });
}

async function seedCatalogue() {
  console.log('🌱 Seeding All-India Academic Catalogue...');

  // 1. States & UTs
  const stateMap = new Map();
  for (const s of STATES_AND_UTS) {
    const rec = await prisma.stateUT.upsert({
      where: { name: s.name },
      update: {
        type: s.type,
        defaultStateBoardName: s.defaultStateBoardName,
        defaultRegionalLanguage: s.defaultRegionalLanguage,
        additionalLanguagesJson: s.additionalLanguagesJson,
        isActive: true
      },
      create: {
        name: s.name,
        type: s.type,
        defaultStateBoardName: s.defaultStateBoardName,
        defaultRegionalLanguage: s.defaultRegionalLanguage,
        additionalLanguagesJson: s.additionalLanguagesJson,
        isActive: true
      }
    });
    stateMap.set(s.name, rec);
  }
  console.log(`  ✓ Seeded ${stateMap.size} States & UTs`);

  // 2. Education Boards & Universities
  for (const b of BOARDS_AND_UNIVERSITIES) {
    await prisma.educationBoard.upsert({
      where: { code: b.code },
      update: { name: b.name, category: b.category, isStateBoard: b.isStateBoard, isActive: true },
      create: { code: b.code, name: b.name, category: b.category, isStateBoard: b.isStateBoard, isActive: true }
    });
  }
  console.log(`  ✓ Seeded ${BOARDS_AND_UNIVERSITIES.length} Boards & Universities`);

  // 3. Programmes
  const progMap = new Map();
  for (const p of PROGRAMMES) {
    const rec = await prisma.academicProgramme.upsert({
      where: { code: p.code },
      update: {
        name: p.name,
        subtitle: p.subtitle,
        displayOrder: p.displayOrder,
        requiresSecondLanguage: p.requiresSecondLanguage,
        supportsStreams: p.supportsStreams,
        supportsSpecializations: p.supportsSpecializations,
        isActive: true
      },
      create: { ...p, isActive: true }
    });
    progMap.set(p.code, rec);
  }
  console.log(`  ✓ Seeded ${progMap.size} Academic Programmes`);

  // 4. Courses & Classes
  const courseMap = new Map();
  for (const [progCode, list] of Object.entries(COURSES_BY_PROGRAMME)) {
    const prog = progMap.get(progCode);
    for (const c of list) {
      const rec = await prisma.courseClass.upsert({
        where: { programmeId_code: { programmeId: prog.id, code: c.code } },
        update: {
          name: c.name,
          levelType: c.levelType,
          classFocusSummary: c.classFocusSummary || null,
          displayOrder: c.displayOrder,
          isActive: true
        },
        create: {
          programmeId: prog.id,
          code: c.code,
          name: c.name,
          levelType: c.levelType,
          classFocusSummary: c.classFocusSummary || null,
          displayOrder: c.displayOrder,
          isCustom: false,
          isActive: true
        }
      });
      courseMap.set(`${progCode}:${c.code}`, rec);
    }
  }
  console.log(`  ✓ Seeded ${courseMap.size} Courses & Classes`);

  // 5. PU Streams & Combinations + UG/PG Specializations
  const puProg = progMap.get('SENIOR_SECONDARY_PU');
  const streamMap = new Map();
  for (const item of PU_STREAMS_AND_COMBINATIONS) {
    let rec = await prisma.streamSpecialization.findFirst({
      where: { programmeId: puProg.id, courseClassId: null, name: item.name }
    });
    if (!rec) {
      rec = await prisma.streamSpecialization.create({
        data: {
          programmeId: puProg.id,
          courseClassId: null,
          kind: item.kind,
          name: item.name,
          code: item.code,
          parentStreamName: item.parentStreamName,
          isCustom: false,
          isActive: true
        }
      });
    }
    streamMap.set(`PU:${item.code || item.name}`, rec);
  }

  let specCount = PU_STREAMS_AND_COMBINATIONS.length;
  for (const [degCode, specs] of Object.entries(DEGREE_SPECIALIZATIONS)) {
    const progCode = ['MBA', 'MCA', 'MSC', 'MTECH', 'MCOM', 'MA', 'MPHARM', 'MARCH', 'MED', 'LLM', 'MSW'].includes(degCode) ? 'PG' : 'UG';
    const prog = progMap.get(progCode);
    const course = courseMap.get(`${progCode}:${degCode}`);
    for (const specName of specs) {
      const existing = await prisma.streamSpecialization.findFirst({
        where: { programmeId: prog.id, courseClassId: course.id, name: specName }
      });
      if (!existing) {
        await prisma.streamSpecialization.create({
          data: {
            programmeId: prog.id,
            courseClassId: course.id,
            kind: 'SPECIALIZATION',
            name: specName,
            code: null,
            parentStreamName: course.name,
            isCustom: false,
            isActive: true
          }
        });
      }
      specCount++;
    }
  }
  console.log(`  ✓ Seeded ${specCount} Streams, Combinations & Specializations`);

  // 6. Subjects & Global Default Curriculum Mappings
  const seedListForCourse = async (progCode, courseCodes, cfg) => {
    const prog = progMap.get(progCode);
    for (const cCode of courseCodes) {
      const course = courseMap.get(`${progCode}:${cCode}`);
      let idx = 0;
      for (const sName of cfg.core || []) {
        const sub = await ensureSubject(sName, 'CORE', false);
        await ensureMapping({ programmeId: prog.id, courseClassId: course.id, subjectId: sub.id, roleType: 'CORE', displayOrder: idx++ });
      }
      idx = 0;
      for (const sName of cfg.secondLanguages || []) {
        const sub = await ensureSubject(sName, 'SECOND_LANGUAGE', true);
        await ensureMapping({ programmeId: prog.id, courseClassId: course.id, subjectId: sub.id, roleType: 'SECOND_LANGUAGE', displayOrder: idx++ });
      }
      idx = 0;
      for (const sName of cfg.additional || []) {
        const sub = await ensureSubject(sName, 'ADDITIONAL', sName === 'Third Language');
        await ensureMapping({ programmeId: prog.id, courseClassId: course.id, subjectId: sub.id, roleType: 'ADDITIONAL', displayOrder: idx++ });
      }
    }
  };

  await seedListForCourse('PRE_PRIMARY', ['NURSERY', 'LKG', 'UKG'], SUBJECT_CATALOGUE.PRE_PRIMARY);
  await seedListForCourse('PRIMARY', ['GRADE_1', 'GRADE_2'], SUBJECT_CATALOGUE.PRIMARY_1_2);
  await seedListForCourse('PRIMARY', ['GRADE_3', 'GRADE_4', 'GRADE_5'], SUBJECT_CATALOGUE.PRIMARY_3_5);
  await seedListForCourse('SECONDARY', ['GRADE_6', 'GRADE_7', 'GRADE_8'], SUBJECT_CATALOGUE.SECONDARY_6_8);
  await seedListForCourse('SECONDARY', ['GRADE_9', 'GRADE_10'], SUBJECT_CATALOGUE.SECONDARY_9_10);

  // PU Core, Second Language, Additional & Stream Pools
  await seedListForCourse('SENIOR_SECONDARY_PU', ['GRADE_11', 'GRADE_12', '1ST_PU', '2ND_PU'], {
    core: SUBJECT_CATALOGUE.PU.core,
    secondLanguages: SUBJECT_CATALOGUE.PU.secondLanguages,
    additional: SUBJECT_CATALOGUE.PU.additional
  });

  const puStreamPools = [
    { key: 'PU:SCIENCE', pool: SUBJECT_CATALOGUE.PU.sciencePool },
    { key: 'PU:COMMERCE', pool: SUBJECT_CATALOGUE.PU.commercePool },
    { key: 'PU:ARTS', pool: SUBJECT_CATALOGUE.PU.artsPool }
  ];
  for (const { key, pool } of puStreamPools) {
    const st = streamMap.get(key);
    let idx = 0;
    for (const sName of pool) {
      const sub = await ensureSubject(sName, 'ELECTIVE', sName.includes('Literature'));
      await ensureMapping({ programmeId: puProg.id, streamSpecializationId: st.id, subjectId: sub.id, roleType: 'COMBINATION_POOL', displayOrder: idx++ });
    }
  }

  // UG & PG Common Core & Add-Ons
  for (const progCode of ['UG', 'PG']) {
    const prog = progMap.get(progCode);
    let idx = 0;
    for (const sName of SUBJECT_CATALOGUE.UG_PG.core) {
      const sub = await ensureSubject(sName, 'CORE', false);
      await ensureMapping({ programmeId: prog.id, subjectId: sub.id, roleType: 'CORE', displayOrder: idx++ });
    }
    idx = 0;
    for (const sName of SUBJECT_CATALOGUE.UG_PG.addons) {
      const sub = await ensureSubject(sName, 'UG_PG_ADDON', sName === 'Foreign Language');
      await ensureMapping({ programmeId: prog.id, subjectId: sub.id, roleType: 'ADDITIONAL', displayOrder: idx++ });
    }
  }

  console.log('  ✓ Seeded SubjectMaster & CurriculumSubjectMapping defaults');
  console.log('✅ All-India Academic Catalogue seed complete!');
}

if (require.main === module) {
  seedCatalogue()
    .catch((err) => {
      console.error('❌ Catalogue seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

module.exports = { seedCatalogue };
