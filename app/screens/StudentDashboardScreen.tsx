import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useAppDispatch } from '../store/hooks';
import { fetchStudentDashboard } from '../store/slices/studentParentSlice';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { StudentHeader } from '../components/StudentHeader';
import { StudentFooter } from '../components/StudentFooter';
import { generateApplicationPdf } from '../utils/pdfGenerator';
import {
  EnrolledDashboardOverview,
  AttendanceModule,
  TimetableModule,
  HomeworkModule,
  ExamsModule,
  FeesModule,
  StudyMaterialModule,
  NoticesModule,
  LibraryModule,
  TransportModule,
  HostelModule,
  DocumentsModule
} from '../components/StudentPortalModules';
import {
  LeaveStudentModule,
  MessagesStudentModule,
  PtmStudentModule,
  LabsStudentModule,
  ActivitiesStudentModule,
  PlacementsStudentModule
} from '../components/StudentPortalModulesExtra';
import { PortalChrome } from '../components/PortalChrome';
import { ParentPtmAlertBanner } from '../components/ParentPtmAlertBanner';

interface StudentDashboardProps {
  lockNotice?: string;
  initialTab?: string;
}

const TAB_TO_SLUG: Record<string, string> = {
  Dashboard: 'dashboard',
  Attendance: 'attendance',
  Timetable: 'timetable',
  Homework: 'homework',
  Exams: 'exams',
  Fees: 'fees',
  Study: 'study-material',
  Notices: 'notices',
  Leave: 'leave',
  Messages: 'messages',
  PTM: 'ptm',
  Library: 'library',
  Transport: 'transport',
  Hostel: 'hostel',
  Labs: 'labs',
  Activities: 'activities',
  Documents: 'documents',
  Placements: 'placements',
  Profile: 'profile'
};

export const StudentDashboardScreen: React.FC<StudentDashboardProps> = ({ lockNotice, initialTab }) => {
  const dispatch = useAppDispatch();
  const { user, portalUser, application, navigateTo, activeChildId } = useAuth();
  const [activeTab, setActiveTab] = useState(initialTab || 'Dashboard');
  const [pdfDownloading, setPdfDownloading] = useState(false);
  const [portalData, setPortalData] = useState<any>(null);
  const [libraryBooks, setLibraryBooks] = useState<any[]>([]);
  const [myLibrary, setMyLibrary] = useState<any>(null);
  const [myGatePasses, setMyGatePasses] = useState<any[]>([]);

  useEffect(() => {
    if (portalUser?.id) {
      void dispatch(fetchStudentDashboard(activeChildId || undefined));
    }
  }, [portalUser?.id, activeChildId, dispatch]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const studentDetails = application?.studentDetails || {};
  const liveStudent = portalData?.student;
  const studentName = (
    liveStudent?.fullName ||
    ((studentDetails.firstName && studentDetails.lastName)
      ? [studentDetails.firstName, studentDetails.middleName, studentDetails.lastName].filter(Boolean).join(' ')
      : studentDetails.fullName) ||
    user?.fullName ||
    portalUser?.fullName ||
    ''
  ).trim() || 'Student';
  const appNo = liveStudent?.admissionNo || application?.applicationNo || 'Not Assigned';
  const displayClass = liveStudent?.classOrCourse || application?.classOrCourse || 'Not Assigned';
  const displaySection = liveStudent?.section ? ` • Sec ${liveStudent.section}` : '';
  const displayBoard = liveStudent?.boardOrUniversity || liveStudent?.boardOrDept || application?.boardOrUniversity || application?.board?.replace('_', ' / ') || 'Not Assigned';
  const displayProgramme = liveStudent?.programmeCode || application?.programmeCode || '';
  const displayStateUt = liveStudent?.stateUt || application?.stateUt || '';
  const displayRegionalLang = liveStudent?.regionalLanguage || application?.regionalLanguage || '';
  const displayStreamSpec = liveStudent?.subjectCombination || liveStudent?.streamOrSpecialization || application?.subjectCombination || application?.streamOrSpecialization || '';
  const displaySecondLang = liveStudent?.secondLanguage || application?.secondLanguage || application?.selectedSubjects?.secondLanguage || '';
  const displayAdditionalSub = liveStudent?.additionalSubject || application?.additionalSubject || '';
  const displayInstType = liveStudent?.institutionType || application?.institutionType || '—';
  const displayAcademicYear = liveStudent?.academicYear || application?.academicYear || '2026-2027';
  const displayMode = liveStudent?.attendanceMode || application?.mode || 'DAILY';
  const displayBranchName = liveStudent?.branch?.name || portalUser?.branch?.name || '—';
  const rawPhone = String(liveStudent?.mobile || liveStudent?.parentMobile || user?.mobile || portalUser?.mobile || '').replace(/\D/g, '').slice(-10);
  const displayPhone = rawPhone ? `+91 ${rawPhone}` : 'Not provided';
  const displayEmail = liveStudent?.email || user?.email || portalUser?.email || 'Not provided';
  const displaySubjects: string[] = Array.isArray(liveStudent?.coreSubjectsJson) && liveStudent.coreSubjectsJson.length > 0
    ? liveStudent.coreSubjectsJson
    : Array.isArray(liveStudent?.subjects) && liveStudent.subjects.length > 0
    ? liveStudent.subjects
    : Array.isArray(application?.coreSubjectsJson) && application.coreSubjectsJson.length > 0
    ? application.coreSubjectsJson
    : Array.isArray(application?.selectedSubjects?.subjects)
    ? application.selectedSubjects.subjects
    : [];
  const status = application?.status || (portalUser?.role === 'STUDENT' ? 'ENROLLED' : 'SUBMITTED');

  // RBAC Gating: Full student sidebar unlocked ONLY when status === 'ACCEPTED' or 'ENROLLED'
  const isEnrolled = status === 'ACCEPTED' || status === 'ENROLLED' || portalUser?.role === 'STUDENT';

  useEffect(() => {
    if (!isEnrolled) return;
    let active = true;
    (async () => {
      try {
        const view = await api.getStudentPortalView().catch(() => null);
        if (active && view) setPortalData(view);
      } catch {}
      try {
        const [books, myLib, passes] = await Promise.all([
          api.getLibraryBooks().catch(() => []),
          api.getMyLibrary().catch(() => null),
          api.getMyGatePasses().catch(() => [])
        ]);
        if (active) {
          if (Array.isArray(books)) setLibraryBooks(books);
          if (myLib) setMyLibrary(myLib);
          if (Array.isArray(passes)) setMyGatePasses(passes);
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, [isEnrolled]);

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    const slug = TAB_TO_SLUG[tabId] || 'dashboard';
    navigateTo(`/student/${slug}`);
  };

  const sidebarLinks = isEnrolled
    ? [
        { id: 'Dashboard', icon: '🏠', label: 'Dashboard' },
        { id: 'Attendance', icon: '📅', label: 'Attendance' },
        { id: 'Timetable', icon: '🕒', label: 'Timetable' },
        { id: 'Homework', icon: '📝', label: 'Homework' },
        { id: 'Exams', icon: '📊', label: 'Exams & Results' },
        { id: 'Fees', icon: '💳', label: 'Fees' },
        { id: 'Study', icon: '📖', label: 'Study Material' },
        { id: 'Notices', icon: '📢', label: 'Notices' },
        { id: 'Leave', icon: '🗓️', label: 'Leave' },
        { id: 'Messages', icon: '💬', label: 'Messages' },
        { id: 'PTM', icon: '🤝', label: 'PTM' },
        { id: 'Library', icon: '📚', label: 'Library' },
        { id: 'Transport', icon: '🚌', label: 'Transport' },
        { id: 'Hostel', icon: '🏨', label: 'Hostel' },
        { id: 'Labs', icon: '🔬', label: 'Labs' },
        { id: 'Activities', icon: '🏅', label: 'Activities' },
        { id: 'Documents', icon: '📑', label: 'Documents' },
        { id: 'Placements', icon: '💼', label: 'Placements' },
        { id: 'Profile', icon: '👤', label: 'Profile' }
      ]
    : [
        { id: 'Dashboard', icon: '🏠', label: 'Application Summary' },
        { id: 'Documents', icon: '📑', label: 'Uploaded Documents' },
        { id: 'Profile', icon: '👤', label: 'My Profile' }
      ];

  const trackerSteps = [
    { title: 'Submitted', done: true, current: status === 'SUBMITTED', date: application?.submittedAt ? new Date(application.submittedAt).toLocaleDateString() : 'Today' },
    { title: 'Under Review', done: ['UNDER_REVIEW', 'ACCEPTED', 'SHORTLISTED', 'ENROLLED'].includes(status), current: status === 'UNDER_REVIEW', date: 'In Progress' },
    { title: 'Shortlisted', done: ['ACCEPTED', 'SHORTLISTED', 'ENROLLED'].includes(status), current: status === 'SHORTLISTED', date: 'Expected 3-5 days' },
    { title: 'Accepted & Enrolled', done: isEnrolled, current: isEnrolled, date: isEnrolled ? 'Enrolled' : 'Final Decision' }
  ];

  const handleDownloadPdf = () => {
    if (!application) {
      Alert.alert('Error', 'No application data found to download.');
      return;
    }
    setPdfDownloading(true);
    try {
      generateApplicationPdf(application);
    } catch (e: any) {
      console.warn('Client PDF generation error, trying fallback:', e);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(`${api.getBaseUrl()}/applications/${appNo}/pdf`, '_blank');
      }
    } finally {
      setPdfDownloading(false);
    }
  };

  const mainCanvas = (
    <View style={styles.contentCanvas}>
            {/* READ-ONLY LOCKED NOTICE (Applicant Dashboard only) */}
            {activeTab === 'Dashboard' && (
              <ParentPtmAlertBanner
                studentId={liveStudent?.id || activeChildId || undefined}
                studentClass={displayClass !== 'Not Assigned' ? displayClass : undefined}
                studentSection={liveStudent?.section || undefined}
                onOpenPtm={() => handleSelectTab('PTM')}
              />
            )}
            {activeTab === 'Dashboard' && !isEnrolled && (lockNotice || (application && application.status !== 'DRAFT')) && (
              <View style={styles.lockNoticeBanner}>
                <Text style={styles.lockNoticeIcon}>🔒</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lockNoticeTitle}>Application Locked for Review</Text>
                  <Text style={styles.lockNoticeText}>
                    {lockNotice || 'Your application has already been submitted and locked for review.'}
                  </Text>
                </View>
              </View>
            )}

            {/* TOP NOTICE: SUBMITTED / ENROLLED CONFIRMATION BANNER (Dashboard only) */}
            {activeTab === 'Dashboard' && (
              <View style={styles.statusBanner}>
                <View style={styles.statusLeft}>
                  <View style={styles.successDot}>
                    <Text style={styles.successDotText}>✓</Text>
                  </View>
                  <View>
                    <Text style={styles.statusTitle}>
                      {isEnrolled ? `Enrolled Student Record: ${appNo}` : `Official Application File: ${appNo}`}
                    </Text>
                    <Text style={styles.statusSubtitle}>
                      Status: <Text style={styles.statusHighlight}>{status}</Text> • Academic Session 2026–2027
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  testID="download-pdf-btn"
                  style={styles.downloadPdfBtn}
                  onPress={handleDownloadPdf}
                  activeOpacity={0.85}
                >
                  <Text style={styles.downloadPdfText}>
                    {pdfDownloading ? '⏳ Generating PDF...' : '📥 Download Application PDF'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* LIVE APPLICATION STATUS TRACKER (Pre-Enrollment Dashboard only) */}
            {activeTab === 'Dashboard' && !isEnrolled && (
              <View style={styles.cardSection}>
                <Text style={styles.cardSectionTitle}>Application Lifecycle Tracker</Text>
                <View style={styles.trackerRow}>
                  {trackerSteps.map((step, idx) => (
                    <View key={idx} style={styles.trackerNode}>
                      <View
                        style={[
                          styles.trackerCircle,
                          step.done && styles.trackerCircleDone,
                          step.current && styles.trackerCircleCurrent
                        ]}
                      >
                        <Text style={[styles.trackerCircleText, step.done && styles.trackerCircleTextDone]}>
                          {step.done ? '✓' : idx + 1}
                        </Text>
                      </View>
                      <Text style={[styles.trackerStepTitle, step.done && styles.trackerStepTitleDone]}>
                        {step.title}
                      </Text>
                      <Text style={styles.trackerDate}>{step.date}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* STUDENT PROFILE CARD */}
            {(activeTab === 'Dashboard' || activeTab === 'Profile') && (
              <View style={styles.profileHeroCard}>
                <View style={styles.profileAvatarBox}>
                  <Text style={styles.profileAvatarIcon}>🎓</Text>
                </View>
                <View style={styles.profileDetailsCol}>
                  <View style={styles.profileBadgeRow}>
                    <View style={styles.verifiedBadge}>
                      <Text style={styles.verifiedText}>{isEnrolled ? '✓ Enrolled Student' : '✓ Mobile Verified Applicant'}</Text>
                    </View>
                    <View style={styles.classBadge}>
                      <Text style={styles.classBadgeText}>{displayClass}{displaySection}</Text>
                    </View>
                  </View>
                  <Text style={styles.profileName}>{studentName}</Text>
                  <Text style={styles.profileMeta}>
                    Student ID: {appNo}{liveStudent?.rollNumber ? ` • Roll No: ${liveStudent.rollNumber}` : ''} • Campus: {displayBranchName} • {displayBoard} • Mode: {displayMode}
                  </Text>
                  <Text style={styles.profileContact}>
                    📱 {displayPhone} • ✉️ {displayEmail}
                  </Text>
                </View>
              </View>
            )}

            {/* ORGANIZED APPLICATION SUMMARY CARDS */}
            <View style={styles.cardsGrid}>
              {/* Card 1: Programme & Board */}
              {(activeTab === 'Dashboard') && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryCardTitle}>🏫 Programme & Board</Text>
                  </View>
                  <View style={styles.summaryCardBody}>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Campus Branch: </Text>
                      {displayBranchName}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Institution Type: </Text>
                      {displayInstType}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Class / Course: </Text>
                      {displayClass}{displaySection}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Board / Department: </Text>
                      {displayBoard}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Academic Year: </Text>
                      {displayAcademicYear}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Attendance Mode: </Text>
                      {displayMode}
                    </Text>
                  </View>
                </View>
              )}

              {/* Card 2: Selected Subjects */}
              {(activeTab === 'Dashboard' || activeTab === 'Profile') && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryCardTitle}>📚 Enrolled Subjects & Academic Profile</Text>
                  </View>
                  <View style={styles.summaryCardBody}>
                    {displayProgramme ? (
                      <Text style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Programme: </Text>
                        {displayProgramme}{displayStreamSpec ? ` • ${displayStreamSpec}` : ''}
                      </Text>
                    ) : null}
                    {displayStateUt ? (
                      <Text style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>State & Regional Language: </Text>
                        {displayStateUt}{displayRegionalLang ? ` (${displayRegionalLang})` : ''}
                      </Text>
                    ) : null}
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Core Compulsory Subjects: </Text>
                      {displaySubjects.length > 0 ? displaySubjects.join(', ') : 'No subjects configured for this class yet'}
                    </Text>
                    {displaySecondLang ? (
                      <Text style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Second Language: </Text>
                        {displaySecondLang}
                      </Text>
                    ) : null}
                    {displayAdditionalSub ? (
                      <Text style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>Additional Subject: </Text>
                        {displayAdditionalSub}
                      </Text>
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={{ backgroundColor: '#EFF6FF', borderColor: '#1D4ED8', borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 }}
                        onPress={() => {
                          const url = api.getCatalogueSyllabusPdfUrl({
                            programmeCode: displayProgramme || 'PRIMARY',
                            branchId: liveStudent?.branchId || portalUser?.branchId || undefined,
                          });
                          if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(url, '_blank');
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8' }}>📄 Download Syllabus PDF</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              )}

              {/* Card 3: Personal & Demographic Details */}
              {(activeTab === 'Dashboard' || activeTab === 'Profile') && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryCardTitle}>👤 Personal Details</Text>
                  </View>
                  <View style={styles.summaryCardBody}>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Full Name: </Text>
                      {studentName}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Date of Birth: </Text>
                      {liveStudent?.dob || application?.studentDetails?.dob || 'Not provided'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Gender & Blood Group: </Text>
                      {liveStudent?.gender || application?.studentDetails?.gender || 'Not provided'}
                      {(liveStudent?.bloodGroup || application?.studentDetails?.bloodGroup)
                        ? ` • ${liveStudent?.bloodGroup || application?.studentDetails?.bloodGroup}`
                        : ''}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Aadhaar Status: </Text>
                      {liveStudent?.aadhaarVerified || application?.studentDetails?.aadhaarNumber || application?.studentDetails?.idNumber
                        ? 'Verified'
                        : 'Not Provided'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Residential Address: </Text>
                      {liveStudent?.address || application?.studentDetails?.address?.street || 'Not provided'}
                    </Text>
                  </View>
                </View>
              )}

              {/* Card 4: Parent / Guardian Details */}
              {(activeTab === 'Dashboard' || activeTab === 'Profile') && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryCardTitle}>👨‍👩‍👦 Parent / Guardian Details</Text>
                  </View>
                  <View style={styles.summaryCardBody}>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Father / Guardian: </Text>
                      {liveStudent?.fatherName || application?.parentDetails?.fatherName || 'Not provided'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Mother Name: </Text>
                      {liveStudent?.motherName || application?.parentDetails?.motherName || 'Not provided'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Parent Mobile: </Text>
                      {(liveStudent?.parentMobile || application?.parentDetails?.mobile)
                        ? `+91 ${String(liveStudent?.parentMobile || application?.parentDetails?.mobile).replace(/\D/g, '').slice(-10)}`
                        : 'Not provided'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Parent Email: </Text>
                      {liveStudent?.parentEmail || application?.parentDetails?.email || 'Not provided'}
                    </Text>
                  </View>
                </View>
              )}

              {/* Card 5: Opted Campus Facilities */}
              {(activeTab === 'Dashboard') && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryCardTitle}>🏨 Opted Campus Facilities</Text>
                  </View>
                  <View style={styles.summaryCardBody}>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Hostel Accommodation: </Text>
                      {(liveStudent?.hostelOpted ?? application?.facilities?.hostel?.opted) ? 'Opted' : 'Not Opted'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>School Transport: </Text>
                      {(liveStudent?.transportOpted ?? application?.facilities?.transport?.opted) ? 'Opted' : 'Not Opted'}
                    </Text>
                    <Text style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Library Membership: </Text>
                      {application?.facilities?.library !== false ? 'Active' : 'Not Opted'}
                    </Text>
                  </View>
                </View>
              )}

              {/* Card 6: Uploaded Documents */}
              {(activeTab === 'Dashboard' || activeTab === 'Documents') && application?.documents && (
                <View style={styles.summaryCard}>
                  <View style={styles.summaryCardHeader}>
                    <Text style={styles.summaryCardTitle}>📑 Uploaded Documents</Text>
                  </View>
                  <View style={styles.summaryCardBody}>
                    {Object.entries(application.documents).map(([docKey, docVal]: any) => (
                      <Text key={docKey} style={styles.summaryRow}>
                        • {docKey}: {docVal ? '✓ Uploaded' : 'Pending'}
                      </Text>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* DEDICATED FULL-PAGE DOCUMENTS MODULE */}
            {activeTab === 'Documents' && (
              <DocumentsModule
                studentName={studentName}
                appNo={appNo}
                classOrCourse={displayClass}
                board={displayBoard}
                mode={displayMode}
                branchName={displayBranchName}
                application={application}
                user={user}
                portalData={portalData}
                libraryBooks={libraryBooks}
                myLibrary={myLibrary}
                myGatePasses={myGatePasses}
                onNavigateTab={handleSelectTab}
                onDownloadApplicationPdf={handleDownloadPdf}
              />
            )}

            {/* UNLOCKED ENROLLED PORTAL FULL-PAGE MODULE VIEWS */}
            {isEnrolled && !['Dashboard', 'Documents', 'Profile'].includes(activeTab) && (() => {
              const modProps = {
                studentName,
                appNo,
                classOrCourse: displayClass,
                board: displayBoard,
                mode: displayMode,
                branchName: displayBranchName,
                application,
                user,
                portalData,
                libraryBooks,
                myLibrary,
                myGatePasses,
                onNavigateTab: handleSelectTab,
                onDownloadApplicationPdf: handleDownloadPdf
              };
              switch (activeTab) {
                case 'Attendance':
                  return <AttendanceModule {...modProps} />;
                case 'Timetable':
                  return <TimetableModule {...modProps} />;
                case 'Homework':
                  return <HomeworkModule {...modProps} />;
                case 'Exams':
                  return <ExamsModule {...modProps} />;
                case 'Fees':
                  return <FeesModule {...modProps} />;
                case 'Study':
                  return <StudyMaterialModule {...modProps} />;
                case 'Notices':
                  return <NoticesModule {...modProps} />;
                case 'Leave':
                  return <LeaveStudentModule {...modProps} />;
                case 'Messages':
                  return <MessagesStudentModule {...modProps} />;
                case 'PTM':
                  return <PtmStudentModule {...modProps} />;
                case 'Library':
                  return <LibraryModule {...modProps} />;
                case 'Transport':
                  return <TransportModule {...modProps} />;
                case 'Hostel':
                  return <HostelModule {...modProps} />;
                case 'Labs':
                  return <LabsStudentModule {...modProps} />;
                case 'Activities':
                  return <ActivitiesStudentModule {...modProps} />;
                case 'Placements':
                  return <PlacementsStudentModule {...modProps} />;
                default:
                  return null;
              }
            })()}

            {/* ENROLLED DAILY OVERVIEW (replaces Upcoming Admissions Milestones when ENROLLED/ACCEPTED) */}
            {activeTab === 'Dashboard' && isEnrolled && (
              <EnrolledDashboardOverview
                studentName={studentName}
                appNo={appNo}
                classOrCourse={application?.classOrCourse || 'Grade 10'}
                board={application?.board || 'CBSE'}
                mode={application?.mode || 'Day Scholar'}
                branchName={portalUser?.branch?.name || 'Skanda International Main Campus'}
                application={application}
                user={user}
                portalData={portalData}
                libraryBooks={libraryBooks}
                myLibrary={myLibrary}
                myGatePasses={myGatePasses}
                onNavigateTab={handleSelectTab}
                onDownloadApplicationPdf={handleDownloadPdf}
              />
            )}

            {/* UPCOMING DEADLINES / NEXT STEPS (Pre-Enrollment Applicants Only) */}
            {activeTab === 'Dashboard' && !isEnrolled && (
              <View style={styles.deadlinesCard}>
                <Text style={styles.cardSectionTitle}>Upcoming Admissions Milestones</Text>
                <View style={styles.deadlinesGrid}>
                  <View style={styles.deadlineItem}>
                    <View style={styles.deadlineIconBox}>
                      <Text style={styles.deadlineIcon}>📅</Text>
                    </View>
                    <View>
                      <Text style={styles.deadlineTitle}>Document Verification</Text>
                      <Text style={styles.deadlineDate}>Scheduled: 15–20 Dec 2026</Text>
                    </View>
                  </View>

                  <View style={styles.deadlineItem}>
                    <View style={styles.deadlineIconBox}>
                      <Text style={styles.deadlineIcon}>💳</Text>
                    </View>
                    <View>
                      <Text style={styles.deadlineTitle}>Next Fee Payment</Text>
                      <Text style={styles.deadlineDate}>Term 1 Due: 10 Jan 2027</Text>
                    </View>
                  </View>

                  <View style={styles.deadlineItem}>
                    <View style={styles.deadlineIconBox}>
                      <Text style={styles.deadlineIcon}>🏫</Text>
                    </View>
                    <View>
                      <Text style={styles.deadlineTitle}>Student Orientation Day</Text>
                      <Text style={styles.deadlineDate}>Campus Welcome: 25 May 2027</Text>
                    </View>
                  </View>
                </View>
              </View>
            )}
    </View>
  );

  if (isEnrolled) {
    return (
      <PortalChrome
        portalTitle={portalUser?.role === 'PARENT' ? 'Parent Portal' : 'Student Portal'}
        sidebarItems={sidebarLinks}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        footer={<StudentFooter />}
      >
        {mainCanvas}
      </PortalChrome>
    );
  }

  return (
    <View style={styles.container}>
      <StudentHeader />
      <View style={styles.layoutBody}>
        <View style={styles.sidebar}>
          <View style={styles.sidebarBrand}>
            <Text style={styles.sidebarBrandTitle}>Portal Navigation</Text>
            <View style={[styles.statusBadgeSm, { backgroundColor: colors.brandLight }]}>
              <Text style={[styles.statusBadgeSmText, { color: colors.brandPrimary }]}>{status}</Text>
            </View>
          </View>
          {sidebarLinks.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                testID={`sidebar-${item.id.toLowerCase()}`}
                style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
                onPress={() => handleSelectTab(item.id)}
              >
                <Text style={styles.sidebarIcon}>{item.icon}</Text>
                <Text style={[styles.sidebarText, isActive && styles.sidebarTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
          <View style={styles.sidebarLockCard}>
            <Text style={styles.lockIcon}>🔒</Text>
            <Text style={styles.lockTitle}>Post-Enrollment Portal</Text>
            <Text style={styles.lockDesc}>
              Attendance, Timetable, Homework, and Exams modules will activate upon admission acceptance and fee clearance.
            </Text>
          </View>
        </View>
        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between' }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ flexShrink: 0 }}>{mainCanvas}</View>
          <StudentFooter />
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgPage
  },
  layoutBody: {
    flex: 1,
    flexDirection: 'row'
  },
  sidebar: {
    width: 250,
    backgroundColor: colors.bgSurface,
    borderRightWidth: 1,
    borderRightColor: colors.borderDefault,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    display: Platform.OS === 'web' ? ('flex' as any) : 'none'
  },
  sidebarBrand: {
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  sidebarBrandTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8
  },
  statusBadgeSm: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: borderRadius.sm
  },
  statusBadgeSmText: {
    fontSize: 10,
    fontWeight: '800'
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: borderRadius.md,
    marginBottom: 4,
    gap: 12
  },
  sidebarItemActive: {
    backgroundColor: colors.brandLight
  },
  sidebarIcon: {
    fontSize: 16
  },
  sidebarText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary
  },
  sidebarTextActive: {
    color: colors.brandPrimary,
    fontWeight: '800'
  },
  sidebarLockCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginTop: spacing.xl,
    borderWidth: 1,
    borderColor: colors.borderDefault
  },
  lockIcon: {
    fontSize: 16,
    marginBottom: 4
  },
  lockTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandDark,
    marginBottom: 4
  },
  lockDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16
  },
  mainScroll: {
    flex: 1
  },
  contentCanvas: {
    flex: 1,
    width: '100%',
    padding: Platform.OS === 'web' ? 24 : 14
  },
  statusBanner: {
    backgroundColor: colors.bgSurface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
    gap: 12,
    ...shadows.card
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  successDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center'
  },
  successDotText: {
    color: colors.statusSuccess,
    fontSize: 16,
    fontWeight: '900'
  },
  statusTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.brandDark
  },
  statusSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2
  },
  statusHighlight: {
    color: colors.statusSuccess,
    fontWeight: '800'
  },
  downloadPdfBtn: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: borderRadius.md,
    ...shadows.hover
  },
  downloadPdfText: {
    color: colors.textInverse,
    fontSize: 13,
    fontWeight: '700'
  },
  cardSection: {
    backgroundColor: colors.bgSurface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: spacing.lg,
    ...shadows.card
  },
  cardSectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.brandDark,
    marginBottom: spacing.md
  },
  trackerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8
  },
  trackerNode: {
    flex: 1,
    alignItems: 'center'
  },
  trackerCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6
  },
  trackerCircleDone: {
    backgroundColor: colors.brandPrimary
  },
  trackerCircleCurrent: {
    borderWidth: 3,
    borderColor: '#93C5FD'
  },
  trackerCircleText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary
  },
  trackerCircleTextDone: {
    color: colors.textInverse
  },
  trackerStepTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center'
  },
  trackerStepTitleDone: {
    color: colors.brandDark,
    fontWeight: '700'
  },
  trackerDate: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 2
  },
  profileHeroCard: {
    backgroundColor: colors.bgSurface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 20,
    marginBottom: spacing.lg,
    ...shadows.card
  },
  profileAvatarBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.brandLight,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#BFDBFE'
  },
  profileAvatarIcon: {
    fontSize: 40
  },
  profileDetailsCol: {
    flex: 1,
    minWidth: 260
  },
  profileBadgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6
  },
  verifiedBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.statusSuccess
  },
  classBadge: {
    backgroundColor: colors.brandLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: borderRadius.sm
  },
  classBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brandPrimary
  },
  profileName: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.textPrimary
  },
  profileMeta: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2
  },
  profileContact: {
    fontSize: 12,
    color: colors.brandPrimary,
    fontWeight: '600',
    marginTop: 4
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: spacing.lg
  },
  summaryCard: {
    flex: 1,
    minWidth: 300,
    backgroundColor: colors.bgSurface,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    overflow: 'hidden',
    ...shadows.card
  },
  summaryCardHeader: {
    backgroundColor: colors.bgPage,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault
  },
  summaryCardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.brandDark
  },
  summaryCardBody: {
    padding: spacing.md
  },
  summaryRow: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 4
  },
  summaryLabel: {
    fontWeight: '700',
    color: colors.textPrimary
  },
  deadlinesCard: {
    backgroundColor: colors.bgSurface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    ...shadows.card
  },
  deadlinesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16
  },
  deadlineItem: {
    flex: 1,
    minWidth: 200,
    backgroundColor: colors.bgPage,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.borderDefault
  },
  deadlineIconBox: {
    width: 38,
    height: 38,
    borderRadius: borderRadius.md,
    backgroundColor: colors.brandLight,
    alignItems: 'center',
    justifyContent: 'center'
  },
  deadlineIcon: {
    fontSize: 18
  },
  deadlineTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary
  },
  deadlineDate: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2
  },
  lockNoticeBanner: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
    borderWidth: 1.5,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: spacing.md
  },
  lockNoticeIcon: {
    fontSize: 22
  },
  lockNoticeTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1D4ED8'
  },
  lockNoticeText: {
    fontSize: 13,
    color: '#1E3A8A',
    marginTop: 2
  }
});
