import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import api from '../services/api';

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const CatalogueOfferingsPanel: React.FC<{ branchId?: string | null }> = ({ branchId }) => {
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [overview, setOverview] = useState<any>(null);

  const [selectedProgId, setSelectedProgId] = useState<string>('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');

  // Quick Add Forms
  const [newBoardName, setNewBoardName] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newStreamName, setNewStreamName] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectRole, setNewSubjectRole] = useState<'CORE' | 'SECOND_LANGUAGE' | 'ADDITIONAL'>('CORE');
  const [syllabusUrlInput, setSyllabusUrlInput] = useState('');
  const [textbookUrlInput, setTextbookUrlInput] = useState('');
  const [lateralYearsInput, setLateralYearsInput] = useState('Year 2 / Sem 3');
  const [lateralQualsInput, setLateralQualsInput] = useState('3-Year Polytechnic Diploma / B.Sc');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminCatalogueOverview(branchId || undefined);
      setOverview(res);
      if (!selectedProgId && res?.programmes?.length > 0) {
        setSelectedProgId(res.programmes[0].id);
      }
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to load academic catalogue.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [branchId]);

  const programmes: any[] = overview?.programmes || [];
  const boards: any[] = overview?.boards || [];
  const courses: any[] = overview?.courses || [];
  const streams: any[] = overview?.streams || [];
  const offerings: any[] = overview?.offerings || [];
  const mappings: any[] = overview?.mappings || [];

  const activeProg = useMemo(() => programmes.find((p) => p.id === selectedProgId) || programmes[0], [programmes, selectedProgId]);

  const progCourses = useMemo(
    () => courses.filter((c) => c.programmeId === activeProg?.id),
    [courses, activeProg?.id]
  );

  const activeCourse = useMemo(
    () => progCourses.find((c) => c.id === selectedCourseId) || progCourses[0] || null,
    [progCourses, selectedCourseId]
  );

  const progStreams = useMemo(
    () => streams.filter((s) => s.programmeId === activeProg?.id && (!s.courseClassId || s.courseClassId === activeCourse?.id)),
    [streams, activeProg?.id, activeCourse?.id]
  );

  const courseMappings = useMemo(() => {
    if (!activeProg) return [];
    const list = mappings.filter(
      (m) => m.programmeId === activeProg.id && (!m.courseClassId || m.courseClassId === activeCourse?.id)
    );
    const bySub = new Map<string, any>();
    list.filter((m) => !m.branchId).forEach((m) => bySub.set(`${m.roleType}:${m.subjectId}`, m));
    list.filter((m) => m.branchId).forEach((m) => bySub.set(`${m.roleType}:${m.subjectId}`, m));
    return Array.from(bySub.values());
  }, [mappings, activeProg, activeCourse]);

  const courseOffering = useMemo(() => {
    if (!activeProg || !activeCourse) return null;
    return offerings.find((o) => o.programmeId === activeProg.id && o.courseClassId === activeCourse.id) || null;
  }, [offerings, activeProg, activeCourse]);

  useEffect(() => {
    setSyllabusUrlInput(courseOffering?.syllabusPdfUrl || '');
    setTextbookUrlInput(courseOffering?.textbookListUrl || '');
  }, [courseOffering?.id]);

  const isProgEnabled = (progId: string) => {
    const off = offerings.find((o) => o.programmeId === progId && !o.courseClassId && !o.boardId);
    return off ? off.isEnabled : true;
  };

  const isCourseEnabled = (courseId: string) => {
    const off = offerings.find((o) => o.programmeId === activeProg?.id && o.courseClassId === courseId);
    return off ? off.isEnabled : true;
  };

  const handleToggleProg = async (progId: string) => {
    try {
      await api.toggleBranchOffering({ programmeId: progId, isEnabled: !isProgEnabled(progId) });
      await loadOverview();
      setNotice({ ok: true, text: 'Programme offering updated.' });
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to update programme.' });
    }
  };

  const handleToggleCourse = async (courseId: string) => {
    if (!activeProg) return;
    try {
      await api.toggleBranchOffering({
        programmeId: activeProg.id,
        courseClassId: courseId,
        isEnabled: !isCourseEnabled(courseId),
      });
      await loadOverview();
      setNotice({ ok: true, text: 'Course / Class offering updated.' });
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to update course.' });
    }
  };

  const handleToggleLateral = async () => {
    if (!activeProg || !activeCourse) return;
    try {
      await api.toggleBranchOffering({
        programmeId: activeProg.id,
        courseClassId: activeCourse.id,
        isEnabled: true,
        lateralEntryEnabled: !courseOffering?.lateralEntryEnabled,
        lateralEntryYearsJson: lateralYearsInput.split(',').map((s) => s.trim()).filter(Boolean),
        lateralEntryQualificationsJson: lateralQualsInput.split(',').map((s) => s.trim()).filter(Boolean),
      });
      await loadOverview();
      setNotice({ ok: true, text: `Lateral Entry ${!courseOffering?.lateralEntryEnabled ? 'enabled' : 'disabled'} for ${activeCourse.name}.` });
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to toggle Lateral Entry.' });
    }
  };

  const handleSaveDocsUrls = async () => {
    if (!activeProg || !activeCourse) return;
    try {
      await api.toggleBranchOffering({
        programmeId: activeProg.id,
        courseClassId: activeCourse.id,
        isEnabled: true,
        syllabusPdfUrl: syllabusUrlInput.trim() || null,
        textbookListUrl: textbookUrlInput.trim() || null,
      });
      await loadOverview();
      setNotice({ ok: true, text: `Syllabus & Textbook URLs saved for ${activeCourse.name}.` });
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to save document URLs.' });
    }
  };

  const handleAddSubject = async () => {
    if (!newSubjectName.trim() || !activeProg) return;
    try {
      await api.addCatalogueSubject({
        name: newSubjectName.trim(),
        category: newSubjectRole,
        isLanguage: newSubjectRole === 'SECOND_LANGUAGE',
        programmeId: activeProg.id,
        courseClassId: activeCourse?.id,
        roleType: newSubjectRole,
      });
      setNewSubjectName('');
      await loadOverview();
      setNotice({ ok: true, text: 'Custom subject added & mapped to branch curriculum.' });
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to add subject.' });
    }
  };

  const handleToggleSubjectMapping = async (m: any) => {
    try {
      await api.updateCurriculumMapping({
        programmeId: m.programmeId,
        courseClassId: m.courseClassId,
        subjectId: m.subjectId,
        roleType: m.roleType,
        isEnabled: !m.isEnabled,
      });
      await loadOverview();
    } catch (e: any) {
      setNotice({ ok: false, text: e?.message || 'Failed to toggle subject.' });
    }
  };

  if (loading && !overview) {
    return (
      <View style={s.card}>
        <ActivityIndicator color="#1D4ED8" />
      </View>
    );
  }

  return (
    <View style={s.card}>
      <Text style={s.title}>All-India Academic Catalogue & Offerings Manager</Text>
      <Text style={s.subtitle}>
        Configure enabled programmes, boards/universities, classes/degrees, Lateral Entry rules, subjects (Core / Second Language / Additional), and Syllabus PDFs for this branch.
      </Text>

      {notice && (
        <View style={[s.notice, notice.ok ? s.noticeOk : s.noticeErr]}>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: notice.ok ? '#047857' : '#B91C1C' }}>{notice.text}</Text>
        </View>
      )}

      {/* 1. Programmes */}
      <Text style={s.sectionLabel}>1. Select & Toggle Branch Programmes</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={s.row}>
          {programmes.map((p) => {
            const active = activeProg?.id === p.id;
            const enabled = isProgEnabled(p.id);
            return (
              <View key={p.id} style={[s.progPill, active && s.progPillActive]}>
                <TouchableOpacity onPress={() => { setSelectedProgId(p.id); setSelectedCourseId(''); }}>
                  <Text style={[s.progText, active && { color: '#FFFFFF' }]}>{p.name}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleToggleProg(p.id)} style={s.miniToggle}>
                  <Text style={s.miniToggleText}>{enabled ? 'ON' : 'OFF'}</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* 2. Courses / Classes */}
      {activeProg && (
        <View style={s.box}>
          <Text style={s.sectionLabel}>2. Classes / Degrees under {activeProg.name}</Text>
          <View style={s.chipWrap}>
            {progCourses.map((c) => {
              const selected = activeCourse?.id === c.id;
              const enabled = isCourseEnabled(c.id);
              return (
                <View key={c.id} style={[s.courseChip, selected && s.courseChipSelected, !enabled && { opacity: 0.45 }]}>
                  <TouchableOpacity onPress={() => setSelectedCourseId(c.id)}>
                    <Text style={[s.chipText, selected && { color: '#FFFFFF' }]}>{c.name}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleToggleCourse(c.id)}>
                    <Text style={[s.badgeText, selected && { color: '#DBEAFE' }]}>{enabled ? '✓' : '✕'}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
          <View style={[s.addRow, { alignItems: 'flex-end' }]}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>
                Custom {activeProg.code === 'UG' || activeProg.code === 'PG' ? 'Degree' : 'Class'} Name
              </Text>
              <TextInput
                style={[s.input, webNoOutline]}
                placeholder={activeProg.code === 'UG' || activeProg.code === 'PG' ? 'e.g. B.Sc Data Science' : 'e.g. Grade 11'}
                placeholderTextColor="#94A3B8"
                value={newCourseName}
                onChangeText={setNewCourseName}
              />
            </View>
            <TouchableOpacity
              style={s.addBtn}
              onPress={async () => {
                if (!newCourseName.trim()) return;
                await api.addCatalogueCourse({
                  programmeId: activeProg.id,
                  name: newCourseName.trim(),
                  levelType: activeProg.code === 'UG' || activeProg.code === 'PG' ? 'DEGREE' : 'CLASS',
                });
                setNewCourseName('');
                await loadOverview();
              }}
            >
              <Text style={s.addBtnText}>+ Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 3. Lateral Entry & Syllabus PDF for Selected Course */}
      {activeCourse && (
        <View style={s.box}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <Text style={s.sectionLabel}>3. Lateral Entry & Syllabus Configuration — {activeCourse.name}</Text>
            <TouchableOpacity
              style={[s.toggleBtn, courseOffering?.lateralEntryEnabled && s.toggleBtnOn]}
              onPress={handleToggleLateral}
            >
              <Text style={[s.toggleBtnText, courseOffering?.lateralEntryEnabled && { color: '#FFFFFF' }]}>
                Lateral Entry: {courseOffering?.lateralEntryEnabled ? 'ENABLED' : 'DISABLED'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={s.addRow}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Eligible Entry Years</Text>
              <TextInput style={[s.input, webNoOutline]} placeholder="e.g. Year 2 / Sem 3" placeholderTextColor="#94A3B8" value={lateralYearsInput} onChangeText={setLateralYearsInput} />
            </View>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Eligible Qualifications</Text>
              <TextInput style={[s.input, webNoOutline]} placeholder="e.g. Diploma" placeholderTextColor="#94A3B8" value={lateralQualsInput} onChangeText={setLateralQualsInput} />
            </View>
          </View>
          <View style={[s.addRow, { alignItems: 'flex-end' }]}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Custom Syllabus PDF URL (Optional)</Text>
              <TextInput style={[s.input, webNoOutline]} placeholder="e.g. https://skanda.edu.in/syllabus.pdf" placeholderTextColor="#94A3B8" value={syllabusUrlInput} onChangeText={setSyllabusUrlInput} />
            </View>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Custom Textbook List URL (Optional)</Text>
              <TextInput style={[s.input, webNoOutline]} placeholder="e.g. https://skanda.edu.in/books.pdf" placeholderTextColor="#94A3B8" value={textbookUrlInput} onChangeText={setTextbookUrlInput} />
            </View>
            <TouchableOpacity style={s.addBtn} onPress={handleSaveDocsUrls}>
              <Text style={s.addBtnText}>Save Links</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 4. Subjects Mapping */}
      {activeProg && (
        <View style={s.box}>
          <Text style={s.sectionLabel}>4. Curriculum Subjects ({activeCourse?.name || activeProg.name})</Text>
          <View style={s.chipWrap}>
            {courseMappings.slice(0, 40).map((m) => (
              <TouchableOpacity
                key={m.id}
                style={[s.subChip, !m.isEnabled && s.subChipOff]}
                onPress={() => handleToggleSubjectMapping(m)}
              >
                <Text style={s.subChipText}>
                  {m.isEnabled ? '✓' : '✕'} {m.subject?.name} ({m.roleType})
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={[s.addRow, { alignItems: 'flex-end' }]}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Custom Subject Name</Text>
              <TextInput
                style={[s.input, webNoOutline]}
                placeholder="e.g. Artificial Intelligence"
                placeholderTextColor="#94A3B8"
                value={newSubjectName}
                onChangeText={setNewSubjectName}
              />
            </View>
            {(['CORE', 'SECOND_LANGUAGE', 'ADDITIONAL'] as const).map((r) => (
              <TouchableOpacity
                key={r}
                style={[s.roleChip, newSubjectRole === r && s.roleChipOn]}
                onPress={() => setNewSubjectRole(r)}
              >
                <Text style={[s.roleChipText, newSubjectRole === r && { color: '#FFFFFF' }]}>{r}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={s.addBtn} onPress={handleAddSubject}>
              <Text style={s.addBtnText}>+ Add Subject</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 5. Custom Board / University & Streams */}
      <View style={[s.addRow, { alignItems: 'flex-end' }]}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Add State Board / University</Text>
          <TextInput
            style={[s.input, webNoOutline]}
            placeholder="e.g. Anna University"
            placeholderTextColor="#94A3B8"
            value={newBoardName}
            onChangeText={setNewBoardName}
          />
        </View>
        <TouchableOpacity
          style={s.addBtn}
          onPress={async () => {
            if (!newBoardName.trim()) return;
            await api.addCatalogueBoard({
              name: newBoardName.trim(),
              category: activeProg?.code === 'UG' || activeProg?.code === 'PG' ? 'UNIVERSITY' : 'SCHOOL_BOARD',
              programmeId: activeProg?.id,
            });
            setNewBoardName('');
            await loadOverview();
            setNotice({ ok: true, text: `Board/University added (${boards.length + 1} total).` });
          }}
        >
          <Text style={s.addBtnText}>+ Add Board/Univ</Text>
        </TouchableOpacity>

        {activeProg && (activeProg.supportsStreams || activeProg.supportsSpecializations) && (
          <>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Add Stream / Specialization</Text>
              <TextInput
                style={[s.input, webNoOutline]}
                placeholder="e.g. Data Science"
                placeholderTextColor="#94A3B8"
                value={newStreamName}
                onChangeText={setNewStreamName}
              />
            </View>
            <TouchableOpacity
              style={s.addBtn}
              onPress={async () => {
                if (!newStreamName.trim()) return;
                await api.addCatalogueStream({
                  programmeId: activeProg.id,
                  courseClassId: activeCourse?.id,
                  name: newStreamName.trim(),
                  kind: activeProg.code === 'SENIOR_SECONDARY_PU' ? 'COMBINATION' : 'SPECIALIZATION',
                });
                setNewStreamName('');
                await loadOverview();
                setNotice({ ok: true, text: `Specialization added (${progStreams.length + 1}).` });
              }}
            >
              <Text style={s.addBtnText}>+ Add Spec</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 18, gap: 12, marginTop: 14 },
  title: { fontSize: 17, fontWeight: '800', color: '#1D4ED8' },
  subtitle: { fontSize: 12.5, color: '#64748B' },
  notice: { borderRadius: 8, padding: 10, borderWidth: 1 },
  noticeOk: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  noticeErr: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  sectionLabel: { fontSize: 13, fontWeight: '800', color: '#1E293B' },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  progPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' },
  progPillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  progText: { fontSize: 12.5, fontWeight: '800', color: '#1E293B' },
  miniToggle: { backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  miniToggleText: { fontSize: 10, fontWeight: '900', color: '#1D4ED8' },
  box: { backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  courseChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  courseChipSelected: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  badgeText: { fontSize: 11, fontWeight: '900', color: '#047857' },
  subChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  subChipOff: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', opacity: 0.65 },
  subChipText: { fontSize: 11.5, fontWeight: '700', color: '#1E3A8A' },
  addRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  input: { flex: 1, minWidth: 180, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: '#0F172A' },
  addBtn: { backgroundColor: '#1D4ED8', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 9 },
  addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  toggleBtn: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  toggleBtnOn: { backgroundColor: '#047857', borderColor: '#047857' },
  toggleBtnText: { fontSize: 11.5, fontWeight: '800', color: '#334155' },
  roleChip: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 7, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  roleChipOn: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  roleChipText: { fontSize: 11, fontWeight: '800', color: '#334155' },
});
