import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  Platform,
  ActivityIndicator
} from 'react-native';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { DateInput } from './DateInput';
import { PasswordInput } from './PasswordInput';
import { sortGradeNames, sortGradeRows } from '../constants/branchRules';

const DEFAULT_CLASSES = ['Nursery', 'LKG', 'UKG', 'Grade 1', 'Grade 5', 'Grade 8', 'Grade 10', 'Grade 12', 'B.Tech CSE'];
const DEFAULT_SUBJECTS = ['Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'English', 'Social Science'];

function getClassChoices(branchConfig: any, students: any[]) {
  const fromCfg = sortGradeRows(branchConfig?.gradesOrCourses || []).map((g: any) => g.name);
  const fromStu = (students || []).map((s: any) => s.classOrCourse).filter(Boolean);
  const merged = sortGradeNames(Array.from(new Set([...fromCfg, ...fromStu])));
  return merged.length > 0 ? merged : DEFAULT_CLASSES;
}

function getSubjectChoices(branchConfig: any, className?: string) {
  const subs = (branchConfig?.subjects || [])
    .filter((s: any) => !className || s.gradeOrCourse === className)
    .map((s: any) => s.name);
  const merged = Array.from(new Set(subs));
  return merged.length > 0 ? merged : DEFAULT_SUBJECTS;
}

/* ============================================================================
 * 12. STUDY MATERIAL CRUD
 * ========================================================================== */
export const TeacherStudyMaterialTab: React.FC<{
  branchConfig: any;
  students: any[];
  initialMaterials: any[];
  onNotify: (msg: string) => void;
}> = ({ branchConfig, students, initialMaterials, onNotify }) => {
  const classes = getClassChoices(branchConfig, students);
  const [materials, setMaterials] = useState<any[]>(initialMaterials || []);
  const [title, setTitle] = useState('');
  const [cls, setCls] = useState(classes[0] || 'Grade 10');
  const [section, setSection] = useState('All');
  const [subject, setSubject] = useState(getSubjectChoices(branchConfig, classes[0])[0] || 'Mathematics');
  const [chapter, setChapter] = useState('');
  const [materialType, setMaterialType] = useState<'PDF' | 'Video Link' | 'Notes' | 'Slides'>('PDF');
  const [urlOrFile, setUrlOrFile] = useState('');
  const [description, setDescription] = useState('');
  const [filterCls, setFilterCls] = useState('All');
  const [filterSub, setFilterSub] = useState('All');
  const [editing, setEditing] = useState<any | null>(null);
  const [deleting, setDeleting] = useState<any | null>(null);

  useEffect(() => {
    api.getTeacherStudyMaterials().then((r) => {
      if (Array.isArray(r?.materials)) setMaterials(r.materials);
    }).catch(() => {});
  }, []);

  const handleCreate = async () => {
    if (!title.trim() || !cls || !subject.trim()) {
      onNotify('⚠️ Title, Class / Grade, and Subject are required.');
      return;
    }
    try {
      const res = await api.createTeacherStudyMaterial({
        title: title.trim(),
        classOrCourse: cls,
        section,
        subject: subject.trim(),
        chapter: chapter.trim(),
        materialType,
        urlOrFile: urlOrFile.trim() || 'https://skanda.edu.in/resources/notes.pdf',
        description: description.trim()
      });
      if (res?.material) setMaterials((prev) => [res.material, ...prev]);
      setTitle('');
      setChapter('');
      setUrlOrFile('');
      setDescription('');
      onNotify('✅ Study material uploaded and scoped to ' + cls + '.');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to upload study material.'}`);
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    try {
      const res = await api.updateTeacherStudyMaterial(editing.id, editing);
      if (res?.material) {
        setMaterials((prev) => prev.map((m) => (m.id === editing.id ? res.material : m)));
      }
      setEditing(null);
      onNotify('✅ Study material updated.');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to update material.'}`);
    }
  };

  const visible = materials.filter(
    (m) => (filterCls === 'All' || m.classOrCourse === filterCls) && (filterSub === 'All' || m.subject === filterSub)
  );

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <Text style={s.title}>📖 Upload / Create Study Material</Text>
        <Text style={s.sub}>Materials are strictly scoped to the selected Class / Grade so students only see resources meant for their grade.</Text>

        <View style={s.row2}>
          <View style={{ flex: 2, minWidth: 220 }}>
            <Text style={s.label}>Title *</Text>
            <TextInput style={s.input} value={title} onChangeText={setTitle} placeholder="e.g. Chapter 4 Quadratic Equations Notes" />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Chapter / Topic</Text>
            <TextInput style={s.input} value={chapter} onChangeText={setChapter} placeholder="e.g. Unit 4: Algebra" />
          </View>
        </View>

        <Text style={s.label}>Class / Grade *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {classes.map((c) => (
            <TouchableOpacity key={c} style={[s.chip, cls === c && s.chipActive]} onPress={() => setCls(c)}>
              <Text style={[s.chipText, cls === c && s.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={s.label}>Section</Text>
            <View style={s.chipRow}>
              {['All', 'A', 'B', 'C'].map((sec) => (
                <TouchableOpacity key={sec} style={[s.chip, section === sec && s.chipActive]} onPress={() => setSection(sec)}>
                  <Text style={[s.chipText, section === sec && s.chipTextActive]}>{sec}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={s.label}>Material Type</Text>
            <View style={s.chipRow}>
              {(['PDF', 'Video Link', 'Notes', 'Slides'] as const).map((t) => (
                <TouchableOpacity key={t} style={[s.chip, materialType === t && s.chipActive]} onPress={() => setMaterialType(t)}>
                  <Text style={[s.chipText, materialType === t && s.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        <Text style={s.label}>Subject *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {getSubjectChoices(branchConfig, cls).map((sub) => (
            <TouchableOpacity key={sub} style={[s.chip, subject === sub && s.chipActive]} onPress={() => setSubject(sub)}>
              <Text style={[s.chipText, subject === sub && s.chipTextActive]}>{sub}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>File URL / Link *</Text>
            <TextInput style={s.input} value={urlOrFile} onChangeText={setUrlOrFile} placeholder="https://... or notes.pdf" autoCapitalize="none" />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Description</Text>
            <TextInput style={s.input} value={description} onChangeText={setDescription} placeholder="Key points or instructions..." />
          </View>
        </View>

        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handleCreate}>
          <Text style={s.primaryBtnText}>+ Publish Study Material</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <View style={s.headerRow}>
          <Text style={s.title}>📚 Published Study Materials ({visible.length})</Text>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {['All', ...classes.slice(0, 5)].map((c) => (
              <TouchableOpacity key={c} style={[s.chip, filterCls === c && s.chipActive]} onPress={() => setFilterCls(c)}>
                <Text style={[s.chipText, filterCls === c && s.chipTextActive]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        {visible.length === 0 ? (
          <Text style={s.sub}>No study materials uploaded for this filter yet.</Text>
        ) : (
          visible.map((m) => (
            <View key={m.id} style={s.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{m.title}</Text>
                <Text style={s.rowMeta}>
                  {m.classOrCourse} ({m.section || 'All'}) • {m.subject} • {m.materialType} {m.chapter ? `• ${m.chapter}` : ''}
                </Text>
                {!!m.description && <Text style={s.rowMeta}>{m.description}</Text>}
              </View>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  style={s.secondaryBtn}
                  onPress={() => {
                    if (Platform.OS === 'web' && typeof window !== 'undefined' && m.urlOrFile) {
                      window.open(m.urlOrFile, '_blank');
                    } else {
                      onNotify(`📄 Opening ${m.title}`);
                    }
                  }}
                >
                  <Text style={s.secondaryBtnText}>View / Download</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.secondaryBtn} onPress={() => setEditing({ ...m })}>
                  <Text style={s.secondaryBtnText}>✏️ Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.secondaryBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                  onPress={() => setDeleting(m)}
                >
                  <Text style={[s.secondaryBtnText, { color: '#DC2626' }]}>🗑️</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      <Modal visible={Boolean(editing)} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.title}>✏️ Edit Study Material</Text>
            <View>
              <Text style={s.label}>Title <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={s.input} value={editing?.title || ''} onChangeText={(v) => setEditing({ ...editing, title: v })} placeholder="e.g. Chapter 4 Notes" placeholderTextColor="#94A3B8" />
            </View>
            <View>
              <Text style={s.label}>Chapter / Topic</Text>
              <TextInput style={s.input} value={editing?.chapter || ''} onChangeText={(v) => setEditing({ ...editing, chapter: v })} placeholder="e.g. Unit 4: Algebra" placeholderTextColor="#94A3B8" />
            </View>
            <View>
              <Text style={s.label}>File URL / Link <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={s.input} value={editing?.urlOrFile || ''} onChangeText={(v) => setEditing({ ...editing, urlOrFile: v })} placeholder="e.g. https://.../notes.pdf" placeholderTextColor="#94A3B8" />
            </View>
            <View>
              <Text style={s.label}>Description</Text>
              <TextInput style={s.input} value={editing?.description || ''} onChangeText={(v) => setEditing({ ...editing, description: v })} placeholder="e.g. Key formulas and practice problems" placeholderTextColor="#94A3B8" />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={s.primaryBtn} onPress={handleSaveEdit}>
                <Text style={s.primaryBtnText}>Save Changes</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setEditing(null)}>
                <Text style={s.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDeleteModal
        visible={Boolean(deleting)}
        itemName={deleting?.title || ''}
        onConfirm={async () => {
          try {
            await api.deleteTeacherStudyMaterial(deleting.id);
            setMaterials((prev) => prev.filter((x) => x.id !== deleting.id));
            onNotify('✅ Study material deleted.');
          } catch (e: any) {
            onNotify(`⚠️ ${e.message || 'Failed to delete.'}`);
          } finally {
            setDeleting(null);
          }
        }}
        onCancel={() => setDeleting(null)}
      />
    </View>
  );
};

/* ============================================================================
 * 13. AI QUESTION PAPER & BLOOM'S RUBRIC GENERATOR
 * ========================================================================== */
export const TeacherAiPaperTab: React.FC<{
  branchConfig: any;
  students: any[];
  onNotify: (msg: string) => void;
}> = ({ branchConfig, students, onNotify }) => {
  const classes = getClassChoices(branchConfig, students);
  const [cls, setCls] = useState(classes[0] || 'Grade 10');
  const [subject, setSubject] = useState(getSubjectChoices(branchConfig, classes[0])[0] || 'Mathematics');
  const [topics, setTopics] = useState('Quadratic Equations, Trigonometry');
  const [examTitle, setExamTitle] = useState('Term 1 Model Assessment');
  const [totalMarks, setTotalMarks] = useState('80');
  const [durationMins, setDurationMins] = useState('120');
  const [rememberPct, setRememberPct] = useState('20');
  const [understandPct, setUnderstandPct] = useState('30');
  const [applyPct, setApplyPct] = useState('30');
  const [analyzePct, setAnalyzePct] = useState('20');
  const [loading, setLoading] = useState(false);
  const [paperText, setPaperText] = useState('');
  const [rubricText, setRubricText] = useState('');
  const [outputTab, setOutputTab] = useState<'paper' | 'rubric'>('paper');

  const bloomSum =
    (Number(rememberPct) || 0) +
    (Number(understandPct) || 0) +
    (Number(applyPct) || 0) +
    (Number(analyzePct) || 0);

  const handleGenerate = async () => {
    if (!topics.trim()) {
      onNotify('⚠️ Please enter Chapter / Syllabus Topics.');
      return;
    }
    if (bloomSum !== 100) {
      onNotify(`⚠️ Bloom's Taxonomy percentages must sum to 100% (currently ${bloomSum}%).`);
      return;
    }
    setLoading(true);
    try {
      const res = await api.generateAiQuestionPaper({
        classOrCourse: cls,
        subject,
        topics: topics.trim(),
        examTitle: examTitle.trim() || 'Model Assessment',
        totalMarks: Number(totalMarks) || 80,
        durationMins: Number(durationMins) || 120,
        rememberPct: Number(rememberPct) || 0,
        understandPct: Number(understandPct) || 0,
        applyPct: Number(applyPct) || 0,
        analyzePct: Number(analyzePct) || 0
      });
      setPaperText(res?.paperText || '');
      setRubricText(res?.rubricText || '');
      onNotify('✅ Question Paper & Marking Rubric generated!');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to generate paper.'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.title}>🤖 AI Question Paper & Bloom's Rubric Generator</Text>
      <Text style={s.sub}>Configure class, syllabus topics, marks, and Bloom's Taxonomy weightage (must sum to 100%).</Text>

      <Text style={s.label}>Class / Grade *</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
        {classes.map((c) => (
          <TouchableOpacity key={c} style={[s.chip, cls === c && s.chipActive]} onPress={() => setCls(c)}>
            <Text style={[s.chipText, cls === c && s.chipTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={s.label}>Subject *</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
        {getSubjectChoices(branchConfig, cls).map((sub) => (
          <TouchableOpacity key={sub} style={[s.chip, subject === sub && s.chipActive]} onPress={() => setSubject(sub)}>
            <Text style={[s.chipText, subject === sub && s.chipTextActive]}>{sub}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={s.row2}>
        <View style={{ flex: 2, minWidth: 220 }}>
          <Text style={s.label}>Chapter / Syllabus Topics *</Text>
          <TextInput style={s.input} value={topics} onChangeText={setTopics} placeholder="e.g. Kinematics, Laws of Motion" />
        </View>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Text style={s.label}>Exam Title</Text>
          <TextInput style={s.input} value={examTitle} onChangeText={setExamTitle} placeholder="Term 1 Exam" />
        </View>
      </View>

      <View style={s.row2}>
        <View style={{ flex: 1, minWidth: 130 }}>
          <Text style={s.label}>Total Marks *</Text>
          <TextInput style={s.input} value={totalMarks} onChangeText={setTotalMarks} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1, minWidth: 130 }}>
          <Text style={s.label}>Duration (mins)</Text>
          <TextInput style={s.input} value={durationMins} onChangeText={setDurationMins} keyboardType="numeric" />
        </View>
      </View>

      <Text style={s.label}>
        Bloom's Taxonomy Weightage (Sum: <Text style={{ color: bloomSum === 100 ? '#15803D' : '#DC2626', fontWeight: '900' }}>{bloomSum}%</Text>)
      </Text>
      <View style={s.row2}>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={s.miniLabel}>Remember %</Text>
          <TextInput style={s.input} value={rememberPct} onChangeText={setRememberPct} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={s.miniLabel}>Understand %</Text>
          <TextInput style={s.input} value={understandPct} onChangeText={setUnderstandPct} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={s.miniLabel}>Apply %</Text>
          <TextInput style={s.input} value={applyPct} onChangeText={setApplyPct} keyboardType="numeric" />
        </View>
        <View style={{ flex: 1, minWidth: 120 }}>
          <Text style={s.miniLabel}>Analyze %</Text>
          <TextInput style={s.input} value={analyzePct} onChangeText={setAnalyzePct} keyboardType="numeric" />
        </View>
      </View>

      <TouchableOpacity
        style={[s.primaryBtn, { alignSelf: 'flex-start', opacity: bloomSum === 100 ? 1 : 0.65 }]}
        onPress={handleGenerate}
        disabled={loading}
      >
        <Text style={s.primaryBtnText}>{loading ? 'Generating...' : 'Generate Question Paper & Rubric'}</Text>
      </TouchableOpacity>

      {!!paperText && (
        <View style={{ marginTop: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={[s.chip, outputTab === 'paper' && s.chipActive]} onPress={() => setOutputTab('paper')}>
                <Text style={[s.chipText, outputTab === 'paper' && s.chipTextActive]}>📄 Question Paper</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.chip, outputTab === 'rubric' && s.chipActive]} onPress={() => setOutputTab('rubric')}>
                <Text style={[s.chipText, outputTab === 'rubric' && s.chipTextActive]}>✅ Answer Key & Rubric</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={s.secondaryBtn}
                onPress={() => {
                  const text = outputTab === 'paper' ? paperText : rubricText;
                  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(text);
                  }
                  onNotify('✅ Copied to clipboard!');
                }}
              >
                <Text style={s.secondaryBtnText}>📋 Copy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.secondaryBtn}
                onPress={() => {
                  if (Platform.OS === 'web' && typeof window !== 'undefined') window.print();
                  else onNotify('🖨️ Print / Export PDF triggered.');
                }}
              >
                <Text style={s.secondaryBtnText}>🖨️ Print / Export PDF</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={s.formBox}>
            <Text style={{ fontSize: 12.5, lineHeight: 20, fontFamily: Platform.OS === 'web' ? 'monospace' : undefined, color: '#0F172A' }}>
              {outputTab === 'paper' ? paperText : rubricText}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
};

/* ============================================================================
 * 14. MARKS ENTRY — GRADE DROPDOWN, AUTO PASS/FAIL & SUBMITTED RESULTS TABLE
 * ========================================================================== */
export const TeacherMarksTab: React.FC<{
  branchConfig: any;
  students: any[];
  exams: any[];
  initialMarks: any[];
  onNotify: (msg: string) => void;
}> = ({ branchConfig, students, exams, initialMarks, onNotify }) => {
  const classes = getClassChoices(branchConfig, students);
  const [cls, setCls] = useState(classes[0] || 'Grade 10');
  const [sec, setSec] = useState('All');
  const [examId, setExamId] = useState(exams[0]?.id || '');
  const [subject, setSubject] = useState(getSubjectChoices(branchConfig, classes[0])[0] || 'Mathematics');
  const [maxMarks, setMaxMarks] = useState('100');
  const [scores, setScores] = useState<Record<string, string>>({});
  const [submittedMarks, setSubmittedMarks] = useState<any[]>(initialMarks || []);

  const classStudents = students.filter(
    (st) => st.classOrCourse === cls && (sec === 'All' || (st.section || 'A') === sec)
  );

  const loadSubmitted = async () => {
    try {
      const r = await api.getTeacherMarks({ classOrCourse: cls, subject });
      if (Array.isArray(r?.marks)) setSubmittedMarks(r.marks);
    } catch {}
  };

  useEffect(() => {
    loadSubmitted();
  }, [cls, subject]);

  const calcResult = (valStr: string) => {
    const score = Number(valStr);
    const max = Number(maxMarks) || 100;
    if (valStr === '' || isNaN(score)) return { pct: 0, grade: '-', pass: null as boolean | null };
    const pct = Math.round((score / max) * 100);
    const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 55 ? 'C' : pct >= 35 ? 'D' : 'F';
    return { pct, grade, pass: pct >= 35 };
  };

  const handleSaveMarks = async (status: 'DRAFT' | 'SUBMITTED') => {
    const entries = classStudents.map((st) => ({
      studentId: st.id,
      marksObtained: scores[st.id] ?? ''
    })).filter((e) => e.marksObtained !== '');

    if (entries.length === 0) {
      onNotify('⚠️ Enter marks for at least one student.');
      return;
    }
    try {
      await api.enterExamMarks({
        examId: examId || undefined,
        classOrCourse: cls,
        subject,
        maxMarks: Number(maxMarks) || 100,
        status,
        entries
      });
      await loadSubmitted();
      onNotify(status === 'DRAFT' ? '✅ Marks saved as draft.' : '✅ Marks submitted for Admin approval & published below!');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to save marks.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <Text style={s.title}>📊 Marks Entry & Auto Pass/Fail Computation</Text>
        <Text style={s.label}>Class / Grade *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {classes.map((c) => (
            <TouchableOpacity key={c} style={[s.chip, cls === c && s.chipActive]} onPress={() => setCls(c)}>
              <Text style={[s.chipText, cls === c && s.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Section</Text>
            <View style={s.chipRow}>
              {['All', 'A', 'B', 'C'].map((sc) => (
                <TouchableOpacity key={sc} style={[s.chip, sec === sc && s.chipActive]} onPress={() => setSec(sc)}>
                  <Text style={[s.chipText, sec === sc && s.chipTextActive]}>{sc}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <Text style={s.label}>Max Marks *</Text>
            <TextInput style={s.input} value={maxMarks} onChangeText={setMaxMarks} keyboardType="numeric" />
          </View>
        </View>

        <Text style={s.label}>Exam *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {(exams.length > 0 ? exams : [{ id: '', name: 'Term 1 Assessment' }]).map((ex) => (
            <TouchableOpacity key={ex.id || 'def'} style={[s.chip, examId === ex.id && s.chipActive]} onPress={() => setExamId(ex.id)}>
              <Text style={[s.chipText, examId === ex.id && s.chipTextActive]}>{ex.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={s.label}>Subject *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {getSubjectChoices(branchConfig, cls).map((sub) => (
            <TouchableOpacity key={sub} style={[s.chip, subject === sub && s.chipActive]} onPress={() => setSubject(sub)}>
              <Text style={[s.chipText, subject === sub && s.chipTextActive]}>{sub}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {classStudents.length === 0 ? (
          <Text style={s.sub}>No students enrolled in {cls} ({sec}).</Text>
        ) : (
          classStudents.map((st) => {
            const val = scores[st.id] ?? '';
            const res = calcResult(val);
            return (
              <View key={st.id} style={s.listRow}>
                <View style={{ flex: 1, minWidth: 160 }}>
                  <Text style={s.rowTitle}>{st.fullName}</Text>
                  <Text style={s.rowMeta}>Roll: {st.rollNumber} • Max: {maxMarks}</Text>
                </View>
                <View style={{ width: 92 }}>
                  <Text style={s.miniLabel}>Marks</Text>
                  <TextInput
                    style={[s.input, { marginBottom: 0, textAlign: 'center' }]}
                    value={val}
                    onChangeText={(v) => setScores((p) => ({ ...p, [st.id]: v }))}
                    keyboardType="numeric"
                    placeholder="e.g. 85"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={{ minWidth: 130, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                    {res.pass !== null ? `${res.pct}% (${res.grade})` : '—'}
                  </Text>
                  {res.pass !== null && (
                    <View style={[s.badge, { backgroundColor: res.pass ? '#DCFCE7' : '#FEE2E2' }]}>
                      <Text style={[s.badgeText, { color: res.pass ? '#15803D' : '#DC2626' }]}>
                        {res.pass ? 'PASS' : 'FAIL'}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })
        )}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <TouchableOpacity style={s.secondaryBtn} onPress={() => handleSaveMarks('DRAFT')}>
            <Text style={s.secondaryBtnText}>Save Draft</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.primaryBtn} onPress={() => handleSaveMarks('SUBMITTED')}>
            <Text style={s.primaryBtnText}>Submit for Approval</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.title}>📋 Submitted Marks Summary ({submittedMarks.length})</Text>
        {submittedMarks.length === 0 ? (
          <Text style={s.sub}>No submitted marks recorded for {cls} • {subject} yet.</Text>
        ) : (
          submittedMarks.map((m) => {
            const pct = m.percentage ?? (m.maxMarks > 0 ? Math.round((m.marksObtained / m.maxMarks) * 100) : 0);
            const pass = pct >= 35;
            return (
              <View key={m.id} style={s.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{m.studentName} ({m.rollNumber || 'Student'})</Text>
                  <Text style={s.rowMeta}>{m.subject} • {m.marksObtained}/{m.maxMarks} ({pct}%) • Grade: {m.grade}</Text>
                </View>
                <View style={[s.badge, { backgroundColor: pass ? '#DCFCE7' : '#FEE2E2' }]}>
                  <Text style={[s.badgeText, { color: pass ? '#15803D' : '#DC2626' }]}>{pass ? 'PASS' : 'FAIL'}</Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
};

/* ============================================================================
 * 15. STUDENT DIRECTORY — CLASS-WISE SEGREGATION & COMPLETE PROFILE MODAL
 * ========================================================================== */
export const TeacherStudentsTab: React.FC<{ students: any[] }> = ({ students }) => {
  const classGroups = Array.from(new Set(students.map((st) => st.classOrCourse).filter(Boolean)));
  const [selectedCls, setSelectedCls] = useState(classGroups[0] || 'ALL');
  const [profileStudent, setProfileStudent] = useState<any | null>(null);

  const visible = selectedCls === 'ALL' ? students : students.filter((st) => st.classOrCourse === selectedCls);

  return (
    <View style={s.card}>
      <Text style={s.title}>🎓 Students Directory (Class-Wise Segregation)</Text>
      <Text style={s.sub}>Select a class/section card to view students in that class, or open a full profile.</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
        <TouchableOpacity style={[s.chip, selectedCls === 'ALL' && s.chipActive]} onPress={() => setSelectedCls('ALL')}>
          <Text style={[s.chipText, selectedCls === 'ALL' && s.chipTextActive]}>All Classes ({students.length})</Text>
        </TouchableOpacity>
        {classGroups.map((cg) => {
          const count = students.filter((st) => st.classOrCourse === cg).length;
          return (
            <TouchableOpacity key={cg} style={[s.chip, selectedCls === cg && s.chipActive]} onPress={() => setSelectedCls(cg)}>
              <Text style={[s.chipText, selectedCls === cg && s.chipTextActive]}>{cg} ({count})</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {visible.length === 0 ? (
        <Text style={s.sub}>No students found in this class.</Text>
      ) : (
        visible.map((st) => (
          <View key={st.id} style={s.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{st.fullName}</Text>
              <Text style={s.rowMeta}>
                {st.classOrCourse} - {st.section || 'A'} • Adm: {st.admissionNo || st.rollNumber} • Attendance: {st.attendancePct ?? 96}%
              </Text>
            </View>
            <TouchableOpacity style={s.primaryBtn} onPress={() => setProfileStudent(st)}>
              <Text style={s.primaryBtnText}>View Profile ➜</Text>
            </TouchableOpacity>
          </View>
        ))
      )}

      <Modal visible={Boolean(profileStudent)} transparent animationType="fade" onRequestClose={() => setProfileStudent(null)}>
        <View style={s.modalOverlay}>
          <View style={[s.modalCard, { maxWidth: 540, maxHeight: '85%' }]}>
            <Text style={s.title}>🎓 Complete Student Profile</Text>
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10, paddingVertical: 6 }}>
              <View style={s.formBox}>
                <Text style={s.sectionTag}>Personal Details</Text>
                <Text style={s.rowMeta}>Full Name: {profileStudent?.fullName}</Text>
                <Text style={s.rowMeta}>Email: {profileStudent?.email || 'N/A'}</Text>
                <Text style={s.rowMeta}>Mobile: {profileStudent?.mobile || 'N/A'}</Text>
              </View>
              <View style={s.formBox}>
                <Text style={s.sectionTag}>Academic Details</Text>
                <Text style={s.rowMeta}>Admission No: {profileStudent?.admissionNo || 'N/A'} • Roll: {profileStudent?.rollNumber}</Text>
                <Text style={s.rowMeta}>Class & Section: {profileStudent?.classOrCourse} ({profileStudent?.section || 'A'})</Text>
                <Text style={s.rowMeta}>Board / Dept: {profileStudent?.boardOrDept || 'CBSE'} • Attendance: {profileStudent?.attendancePct ?? 96}%</Text>
              </View>
              <View style={s.formBox}>
                <Text style={s.sectionTag}>Parent / Guardian Contact</Text>
                <Text style={s.rowMeta}>Guardian: {profileStudent?.parentName || 'Parent / Guardian'}</Text>
                <Text style={s.rowMeta}>Phone: {profileStudent?.parentMobile || 'N/A'}</Text>
                <Text style={s.rowMeta}>Email: {profileStudent?.parentEmail || 'N/A'}</Text>
              </View>
              <View style={s.formBox}>
                <Text style={s.sectionTag}>Campus Facilities</Text>
                <Text style={s.rowMeta}>
                  Transport: {profileStudent?.transportOpted ? 'Opted' : 'No'} • Hostel: {profileStudent?.hostelOpted ? 'Opted' : 'No'} • Library: {profileStudent?.libraryOpted ? 'Active' : 'No'}
                </Text>
              </View>
            </ScrollView>
            <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 10 }]} onPress={() => setProfileStudent(null)}>
              <Text style={s.primaryBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

/* ============================================================================
 * 16. MESSAGES PAGE — GROUP (CLASS) & INDIVIDUAL STUDENT MESSAGING
 * ========================================================================== */
export const TeacherMessagesTab: React.FC<{
  branchConfig: any;
  students: any[];
  initialMessages: any[];
  onNotify: (msg: string) => void;
}> = ({ branchConfig, students, initialMessages, onNotify }) => {
  const classes = getClassChoices(branchConfig, students);
  const [mode, setMode] = useState<'GROUP' | 'INDIVIDUAL'>('GROUP');
  const [cls, setCls] = useState(classes[0] || 'Grade 10');
  const [sec, setSec] = useState('A');
  const [studentId, setStudentId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [history, setHistory] = useState<any[]>(initialMessages || []);

  useEffect(() => {
    api.getTeacherMessages().then((r) => {
      if (Array.isArray(r?.messages)) setHistory(r.messages);
    }).catch(() => {});
  }, []);

  const classStudents = students.filter((st) => st.classOrCourse === cls);

  const handleSend = async () => {
    if (!subject.trim() || !body.trim()) {
      onNotify('⚠️ Subject and message body are required.');
      return;
    }
    if (mode === 'INDIVIDUAL' && !studentId) {
      onNotify('⚠️ Please select a recipient student.');
      return;
    }
    try {
      const res = await api.sendTeacherMessage({
        mode,
        classOrCourse: cls,
        section: sec,
        recipientStudentId: mode === 'INDIVIDUAL' ? studentId : undefined,
        subject: subject.trim(),
        body: body.trim()
      });
      if (res?.thread) setHistory((prev) => [res.thread, ...prev]);
      setSubject('');
      setBody('');
      onNotify(`✅ Message sent (${res?.deliveredCount || 1} recipient(s) notified).`);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to send message.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <Text style={s.title}>💬 Class Group & Individual Student Messaging</Text>
        <View style={s.chipRow}>
          <TouchableOpacity style={[s.chip, mode === 'GROUP' && s.chipActive]} onPress={() => setMode('GROUP')}>
            <Text style={[s.chipText, mode === 'GROUP' && s.chipTextActive]}>👥 Group Message (Class)</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.chip, mode === 'INDIVIDUAL' && s.chipActive]} onPress={() => setMode('INDIVIDUAL')}>
            <Text style={[s.chipText, mode === 'INDIVIDUAL' && s.chipTextActive]}>👤 Individual Student</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.label}>Class / Grade *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {classes.map((c) => (
            <TouchableOpacity key={c} style={[s.chip, cls === c && s.chipActive]} onPress={() => { setCls(c); setStudentId(''); }}>
              <Text style={[s.chipText, cls === c && s.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {mode === 'GROUP' ? (
          <View style={s.chipRow}>
            {['All', 'A', 'B', 'C'].map((sc) => (
              <TouchableOpacity key={sc} style={[s.chip, sec === sc && s.chipActive]} onPress={() => setSec(sc)}>
                <Text style={[s.chipText, sec === sc && s.chipTextActive]}>Sec {sc}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={{ marginBottom: 8 }}>
            <Text style={s.label}>Select Student *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 6 }}>
              {classStudents.map((st) => (
                <TouchableOpacity key={st.id} style={[s.chip, studentId === st.id && s.chipActive]} onPress={() => setStudentId(st.id)}>
                  <Text style={[s.chipText, studentId === st.id && s.chipTextActive]}>{st.fullName} ({st.rollNumber})</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        <View>
          <Text style={s.label}>Message Subject <Text style={{ color: '#DC2626' }}>*</Text></Text>
          <TextInput style={s.input} value={subject} onChangeText={setSubject} placeholder="e.g. Homework Reminder" placeholderTextColor="#94A3B8" />
        </View>
        <View>
          <Text style={s.label}>Message Body <Text style={{ color: '#DC2626' }}>*</Text></Text>
          <TextInput
            style={[s.input, { height: 80, textAlignVertical: 'top' }]}
            multiline
            value={body}
            onChangeText={setBody}
            placeholder="e.g. Please ensure students complete Chapter 4 exercises..."
            placeholderTextColor="#94A3B8"
          />
        </View>
        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handleSend}>
          <Text style={s.primaryBtnText}>Send Message</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.title}>📨 Sent Message History ({history.length})</Text>
        {history.length === 0 ? (
          <Text style={s.sub}>No messages sent yet.</Text>
        ) : (
          history.map((m) => (
            <View key={m.id} style={s.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{m.subject}</Text>
                <Text style={s.rowMeta}>{m.body}</Text>
                <Text style={s.rowMeta}>{new Date(m.createdAt).toLocaleString()}</Text>
              </View>
              <View style={s.badge}>
                <Text style={s.badgeText}>{m.recipientName}</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  );
};

/* ============================================================================
 * 17. PTM PAGE — TARGET CLASS GROUP OR SPECIFIC STUDENT + LIVE SENT LIST
 * ========================================================================== */
import { FloatingSelect } from './FloatingSelect';
import { PtmAttendanceModal } from './PtmAttendanceModal';
import { PTM_IST_TIME_OPTIONS, formatHHMMTo12h, parseTimeToMinutes, getTodayIstDate } from '../utils/ptmHelpers';

export const TeacherPtmTab: React.FC<{
  branchConfig: any;
  students: any[];
  initialPtms: any[];
  onNotify: (msg: string) => void;
}> = ({ branchConfig, students, initialPtms, onNotify }) => {
  const classes = getClassChoices(branchConfig, students);
  const [audience, setAudience] = useState<'CLASS' | 'STUDENT'>('CLASS');
  const [cls, setCls] = useState(classes[0] || 'Grade 10');
  const [sec, setSec] = useState('A');
  const [studentId, setStudentId] = useState('');
  const [ptmDate, setPtmDate] = useState(getTodayIstDate());
  const [ptmStart, setPtmStart] = useState('10:00');
  const [ptmEnd, setPtmEnd] = useState('11:00');
  const [mode, setMode] = useState<'IN_PERSON' | 'ONLINE'>('IN_PERSON');
  const [agenda, setAgenda] = useState('Term 1 Academic Progress Review');
  const [events, setEvents] = useState<any[]>(initialPtms || []);
  const [attendanceEvent, setAttendanceEvent] = useState<any | null>(null);

  const loadTeacherPtms = () => {
    api.getTeacherPtms().then((r) => {
      if (Array.isArray(r?.events)) {
        setEvents(r.events);
        if (attendanceEvent?.id) {
          const refreshed = r.events.find((x: any) => x.id === attendanceEvent.id);
          if (refreshed) setAttendanceEvent(refreshed);
        }
      }
    }).catch(() => {});
  };

  useEffect(() => {
    loadTeacherPtms();
  }, []);

  const classStudents = students.filter((st) => st.classOrCourse === cls);

  const handlePublishPtm = async () => {
    if (audience === 'STUDENT' && !studentId) {
      onNotify('⚠️ Please select a particular student.');
      return;
    }
    const sMins = parseTimeToMinutes(ptmStart);
    const eMins = parseTimeToMinutes(ptmEnd);
    if (Number.isNaN(sMins) || Number.isNaN(eMins) || eMins <= sMins) {
      onNotify('⚠️ End Time (IST) must be strictly after Start Time (IST).');
      return;
    }
    try {
      const res = await api.scheduleTeacherPtm({
        targetAudience: audience,
        classOrCourse: cls,
        section: sec,
        studentId: audience === 'STUDENT' ? studentId : undefined,
        eventDate: ptmDate,
        startTime: ptmStart,
        endTime: ptmEnd,
        meetingMode: mode,
        agenda
      });
      if (res?.event) setEvents((prev) => [res.event, ...prev]);
      onNotify(`✅ PTM scheduled & ${res?.notifiedCount || 0} slot(s) published.`);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to schedule PTM.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <Text style={s.title}>🤝 Schedule & Publish PTM Invites</Text>
        <View style={s.chipRow}>
          <TouchableOpacity style={[s.chip, audience === 'CLASS' && s.chipActive]} onPress={() => setAudience('CLASS')}>
            <Text style={[s.chipText, audience === 'CLASS' && s.chipTextActive]}>👥 Entire Class / Group</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.chip, audience === 'STUDENT' && s.chipActive]} onPress={() => setAudience('STUDENT')}>
            <Text style={[s.chipText, audience === 'STUDENT' && s.chipTextActive]}>👤 Particular Student</Text>
          </TouchableOpacity>
        </View>

        <Text style={s.label}>Class / Grade *</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {classes.map((c) => (
            <TouchableOpacity key={c} style={[s.chip, cls === c && s.chipActive]} onPress={() => { setCls(c); setStudentId(''); }}>
              <Text style={[s.chipText, cls === c && s.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {audience === 'CLASS' ? (
          <View style={s.chipRow}>
            {['All', 'A', 'B', 'C'].map((sc) => (
              <TouchableOpacity key={sc} style={[s.chip, sec === sc && s.chipActive]} onPress={() => setSec(sc)}>
                <Text style={[s.chipText, sec === sc && s.chipTextActive]}>Sec {sc}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
            {classStudents.map((st) => (
              <TouchableOpacity key={st.id} style={[s.chip, studentId === st.id && s.chipActive]} onPress={() => setStudentId(st.id)}>
                <Text style={[s.chipText, studentId === st.id && s.chipTextActive]}>{st.fullName} ({st.rollNumber})</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <View style={[s.row2, { alignItems: 'flex-end', flexWrap: 'wrap' }]}>
          <DateInput label="PTM Date" required value={ptmDate} onChangeText={setPtmDate} containerStyle={{ flex: 1, minWidth: 165 }} />
          <View style={{ minWidth: 145, flex: 1 }}>
            <FloatingSelect label="Start Time (IST) *" value={ptmStart} options={PTM_IST_TIME_OPTIONS} onSelect={setPtmStart} />
          </View>
          <View style={{ minWidth: 145, flex: 1 }}>
            <FloatingSelect label="End Time (IST) *" value={ptmEnd} options={PTM_IST_TIME_OPTIONS} onSelect={setPtmEnd} />
          </View>
        </View>

        <View style={s.chipRow}>
          {(['IN_PERSON', 'ONLINE'] as const).map((m) => (
            <TouchableOpacity key={m} style={[s.chip, mode === m && s.chipActive]} onPress={() => setMode(m)}>
              <Text style={[s.chipText, mode === m && s.chipTextActive]}>{m}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View>
          <Text style={s.label}>Agenda / Remarks</Text>
          <TextInput style={s.input} value={agenda} onChangeText={setAgenda} placeholder="e.g. Term 1 progress discussion" placeholderTextColor="#94A3B8" />
        </View>
        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handlePublishPtm}>
          <Text style={s.primaryBtnText}>Publish & Notify PTM</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.title}>📅 Scheduled PTMs & Booking Status ({events.length})</Text>
        {events.length === 0 ? (
          <Text style={s.sub}>No PTM schedules published yet.</Text>
        ) : (
          events.map((ev) => {
            const bookedCount = (ev.slots || []).filter((sl: any) => sl.status === 'BOOKED').length;
            const missedCount = (ev.slots || []).filter((sl: any) => sl.attendanceStatus === 'MISSED').length;
            return (
              <View key={ev.id} style={[s.listRow, { flexWrap: 'wrap', gap: 8 }]}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={s.rowTitle}>{ev.title}</Text>
                  <Text style={s.rowMeta}>
                    {ev.eventDate} • {formatHHMMTo12h(ev.startTime)} – {formatHHMMTo12h(ev.endTime)} IST • Mode: {ev.meetingMode} • {bookedCount} Booked, {missedCount} Missed
                  </Text>
                </View>
                <TouchableOpacity
                  style={[s.chip, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}
                  onPress={() => setAttendanceEvent(ev)}
                >
                  <Text style={[s.chipText, { color: '#92400E' }]}>📋 Attendance & Missed PTM</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      <PtmAttendanceModal
        visible={Boolean(attendanceEvent)}
        event={attendanceEvent}
        students={students}
        onClose={() => setAttendanceEvent(null)}
        onUpdated={loadTeacherPtms}
        onNotify={onNotify}
      />
    </View>
  );
};

/* ============================================================================
 * 18. TEACHER LABS & PRACTICALS MANAGEMENT TAB
 * ========================================================================== */
export const TeacherLabsTab: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [labs, setLabs] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [addExpOpen, setAddExpOpen] = useState(false);
  const [expLabId, setExpLabId] = useState('');
  const [expTitle, setExpTitle] = useState('');
  const [expAim, setExpAim] = useState('');
  const [expMaxMarks, setExpMaxMarks] = useState('25');
  const [obsMap, setObsMap] = useState<Record<string, string>>({});
  const [recMap, setRecMap] = useState<Record<string, string>>({});
  const [vivaMap, setVivaMap] = useState<Record<string, string>>({});

  const loadLabs = async () => {
    try {
      const [lRes, jRes, bRes] = await Promise.all([api.getLabs(), api.getLabJournals(), api.getLabBookings()]);
      const labList = lRes?.labs || [];
      setLabs(labList);
      if (labList.length > 0 && !expLabId) setExpLabId(labList[0].id);
      if (Array.isArray(jRes?.journals)) setJournals(jRes.journals);
      if (Array.isArray(bRes?.bookings)) setBookings(bRes.bookings);
    } catch {}
  };

  useEffect(() => {
    loadLabs();
  }, []);

  const handleAddExperiment = async () => {
    if (!expLabId || !expTitle.trim() || !expAim.trim()) {
      onNotify('⚠️ Please select a Lab and enter Experiment Title & Aim.');
      return;
    }
    try {
      await api.addLabExperiment(expLabId, { title: expTitle.trim(), aim: expAim.trim(), maxMarks: Number(expMaxMarks) || 25 });
      setAddExpOpen(false);
      setExpTitle('');
      setExpAim('');
      await loadLabs();
      onNotify('✅ Experiment & Lab Manual added.');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to add experiment.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>🔬 Campus Labs, Manuals & Practicals</Text>
            <Text style={s.sub}>Manage lab experiments, weekly schedules, slot requests & student practical journals.</Text>
          </View>
          <TouchableOpacity style={s.primaryBtn} onPress={() => setAddExpOpen(true)}>
            <Text style={s.primaryBtnText}>+ Add Experiment / Lab Manual</Text>
          </TouchableOpacity>
        </View>
        {labs.map((lab) => (
          <View key={lab.id} style={s.formBox}>
            <Text style={s.rowTitle}>{lab.name} ({lab.labType}) • Room: {lab.roomNo} • Cap: {lab.capacity}</Text>
            <Text style={s.rowMeta}>
              Schedule: {(lab.batches || []).map((b: any) => `${b.batchName} (${b.scheduleSlot})`).join(', ') || 'Open Practice'}
            </Text>
            <Text style={s.rowMeta}>
              Experiments: {(lab.experiments || []).map((e: any) => e.title).join(' | ') || 'None'}
            </Text>
            <Text style={s.rowMeta}>
              Equipment: {(lab.equipment || []).map((eq: any) => `${eq.name} (Qty: ${eq.quantity}, ${eq.calibrationStatus})`).join(' | ')}
            </Text>
          </View>
        ))}
      </View>

      <View style={s.card}>
        <Text style={s.title}>📅 Lab Slot Requests ({bookings.length})</Text>
        {bookings.length === 0 ? (
          <Text style={s.sub}>No student lab practice slot requests yet.</Text>
        ) : (
          bookings.map((b) => (
            <View key={b.id} style={s.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{b.title}</Text>
                <Text style={s.rowMeta}>{b.message}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    await api.decideLabBooking(b.id, 'APPROVED');
                    await loadLabs();
                    onNotify('✅ Lab slot request approved.');
                  }}
                >
                  <Text style={s.primaryBtnText}>Approve</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.secondaryBtn}
                  onPress={async () => {
                    await api.decideLabBooking(b.id, 'DECLINED');
                    await loadLabs();
                    onNotify('Lab slot request declined.');
                  }}
                >
                  <Text style={s.secondaryBtnText}>Decline</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={s.card}>
        <Text style={s.title}>📒 Student Practical Journals ({journals.length})</Text>
        {journals.length === 0 ? (
          <Text style={s.sub}>No student practical journals submitted yet.</Text>
        ) : (
          journals.map((j) => (
            <View key={j.id} style={s.formBox}>
              <Text style={s.rowTitle}>{j.experiment?.title || 'Lab Experiment'}</Text>
              <Text style={s.rowMeta}>{j.submissionNotes}</Text>
              <Text style={s.rowMeta}>Status: {j.status} • Marks: {j.totalMarks || 0}/25</Text>
              {j.status !== 'GRADED_SIGNED' && (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 8 }}>
                  <View style={{ width: 82 }}>
                    <Text style={s.miniLabel}>Obs</Text>
                    <TextInput
                      style={[s.input, { marginBottom: 0 }]}
                      value={obsMap[j.id] ?? '9'}
                      onChangeText={(v) => setObsMap((p) => ({ ...p, [j.id]: v }))}
                      keyboardType="numeric"
                      placeholder="e.g. 9"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={{ width: 82 }}>
                    <Text style={s.miniLabel}>Rec</Text>
                    <TextInput
                      style={[s.input, { marginBottom: 0 }]}
                      value={recMap[j.id] ?? '8'}
                      onChangeText={(v) => setRecMap((p) => ({ ...p, [j.id]: v }))}
                      keyboardType="numeric"
                      placeholder="e.g. 8"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={{ width: 82 }}>
                    <Text style={s.miniLabel}>Viva</Text>
                    <TextInput
                      style={[s.input, { marginBottom: 0 }]}
                      value={vivaMap[j.id] ?? '6'}
                      onChangeText={(v) => setVivaMap((p) => ({ ...p, [j.id]: v }))}
                      keyboardType="numeric"
                      placeholder="e.g. 6"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <TouchableOpacity
                    style={s.primaryBtn}
                    onPress={async () => {
                      try {
                        await api.gradeLabJournal(j.id, {
                          observationMarks: Number(obsMap[j.id] ?? 9),
                          recordMarks: Number(recMap[j.id] ?? 8),
                          vivaMarks: Number(vivaMap[j.id] ?? 6)
                        });
                        await loadLabs();
                        onNotify('✅ Lab journal graded & signed off!');
                      } catch {}
                    }}
                  >
                    <Text style={s.primaryBtnText}>Grade & Sign Off</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}
      </View>

      <Modal visible={addExpOpen} transparent animationType="fade" onRequestClose={() => setAddExpOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.title}>🔬 + Add Experiment / Lab Manual</Text>
            <Text style={s.label}>Select Lab *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
              {labs.map((l) => (
                <TouchableOpacity key={l.id} style={[s.chip, expLabId === l.id && s.chipActive]} onPress={() => setExpLabId(l.id)}>
                  <Text style={[s.chipText, expLabId === l.id && s.chipTextActive]}>{l.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View>
              <Text style={s.label}>Experiment Title <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={s.input} value={expTitle} onChangeText={setExpTitle} placeholder="e.g. Ohm's Law Verification" placeholderTextColor="#94A3B8" />
            </View>
            <View>
              <Text style={s.label}>Aim, Apparatus & Safety Guidelines <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput
                style={[s.input, { height: 74, textAlignVertical: 'top' }]}
                multiline
                value={expAim}
                onChangeText={setExpAim}
                placeholder="e.g. Verify V=IR using ammeter and voltmeter..."
                placeholderTextColor="#94A3B8"
              />
            </View>
            <View>
              <Text style={s.label}>Max Marks</Text>
              <TextInput style={s.input} value={expMaxMarks} onChangeText={setExpMaxMarks} keyboardType="numeric" placeholder="e.g. 25" placeholderTextColor="#94A3B8" />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={s.primaryBtn} onPress={handleAddExperiment}>
                <Text style={s.primaryBtnText}>Save Experiment</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setAddExpOpen(false)}>
                <Text style={s.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

/* ============================================================================
 * 19. TEACHER LIBRARY TAB
 * ========================================================================== */
export const TeacherLibraryTab: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [search, setSearch] = useState('');
  const [books, setBooks] = useState<any[]>([]);
  const [myIssues, setMyIssues] = useState<any[]>([]);
  const [myReservations, setMyReservations] = useState<any[]>([]);

  const loadLibrary = async (q = search) => {
    try {
      const [bRes, mRes] = await Promise.all([api.getLibraryBooks(q), api.getMyLibrary()]);
      if (Array.isArray(bRes?.books)) setBooks(bRes.books);
      if (Array.isArray(mRes?.issues)) setMyIssues(mRes.issues);
      if (Array.isArray(mRes?.reservations)) setMyReservations(mRes.reservations);
    } catch {}
  };

  useEffect(() => {
    loadLibrary('');
  }, []);

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <Text style={s.title}>📚 Campus Library Catalog</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Search Books</Text>
            <TextInput
              style={[s.input, { marginBottom: 0 }]}
              value={search}
              onChangeText={setSearch}
              placeholder="e.g. Physics, HC Verma, or ISBN"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <TouchableOpacity style={s.primaryBtn} onPress={() => loadLibrary(search)}>
            <Text style={s.primaryBtnText}>Search</Text>
          </TouchableOpacity>
        </View>
        {books.length === 0 ? (
          <Text style={s.sub}>No books found in catalog.</Text>
        ) : (
          books.map((bk) => (
            <View key={bk.id} style={s.listRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{bk.title}</Text>
                <Text style={s.rowMeta}>
                  {bk.author} • ISBN: {bk.isbn} • Available: {bk.availableCopies}/{bk.totalCopies}
                </Text>
              </View>
              <TouchableOpacity
                style={s.primaryBtn}
                onPress={async () => {
                  try {
                    await api.reserveLibraryBook(bk.id);
                    await loadLibrary(search);
                    onNotify(`✅ Reserved "${bk.title}".`);
                  } catch (e: any) {
                    onNotify(`⚠️ ${e.message || 'Could not reserve book.'}`);
                  }
                }}
              >
                <Text style={s.primaryBtnText}>Request / Reserve</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      <View style={s.card}>
        <Text style={s.title}>📖 My Issued Books & Reservations ({myIssues.length + myReservations.length})</Text>
        {myIssues.length === 0 && myReservations.length === 0 ? (
          <Text style={s.sub}>No books currently issued or reserved.</Text>
        ) : (
          <>
            {myIssues.map((iss) => (
              <View key={iss.id} style={s.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{iss.book?.title || 'Issued Book'}</Text>
                  <Text style={s.rowMeta}>Due: {new Date(iss.dueDate).toLocaleDateString()} • Status: {iss.status}</Text>
                </View>
              </View>
            ))}
            {myReservations.map((res) => (
              <View key={res.id} style={s.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{res.book?.title || 'Reserved Book'}</Text>
                  <Text style={s.rowMeta}>Reservation Status: {res.status}</Text>
                </View>
              </View>
            ))}
          </>
        )}
      </View>
    </View>
  );
};

/* ============================================================================
 * 20. TEACHER REPORTS TAB
 * ========================================================================== */
export const TeacherReportsTab: React.FC<{
  branchConfig: any;
  students: any[];
  onNotify: (msg: string) => void;
}> = ({ branchConfig, students, onNotify }) => {
  const classes = ['ALL', ...getClassChoices(branchConfig, students)];
  const [cls, setCls] = useState('ALL');
  const [sec, setSec] = useState('All');
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [report, setReport] = useState<any>({
    summary: { studentCount: 0, attendancePct: 100, assignmentCompletionPct: 0, passCount: 0, failCount: 0 },
    atRiskStudents: []
  });

  const loadReports = async () => {
    try {
      const r = await api.getTeacherReports({ classOrCourse: cls, section: sec, fromDate, toDate });
      if (r?.summary) setReport(r);
    } catch {}
  };

  useEffect(() => {
    loadReports();
  }, [cls, sec]);

  const handleExportCsv = () => {
    const rows = ['Student,RollNo,Class,Section,AttendancePct,FailingMarks']
      .concat(
        (report.atRiskStudents || []).map(
          (st: any) => `"${st.fullName}",${st.rollNumber},"${st.classOrCourse}",${st.section},${st.attendancePct}%,${st.hasFail ? 'YES' : 'NO'}`
        )
      )
      .join('\n');
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([rows], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `teacher_report_${cls}.csv`;
      a.click();
    }
    onNotify('✅ Exported Class Report CSV.');
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <View style={s.headerRow}>
          <Text style={s.title}>📈 Academic & Attendance Reports</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={s.secondaryBtn} onPress={handleExportCsv}>
              <Text style={s.secondaryBtnText}>📥 Export CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.primaryBtn} onPress={loadReports}>
              <Text style={s.primaryBtnText}>Refresh Report</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {classes.map((c) => (
            <TouchableOpacity key={c} style={[s.chip, cls === c && s.chipActive]} onPress={() => setCls(c)}>
              <Text style={[s.chipText, cls === c && s.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.row2}>
          <View style={s.chipRow}>
            {['All', 'A', 'B', 'C'].map((sc) => (
              <TouchableOpacity key={sc} style={[s.chip, sec === sc && s.chipActive]} onPress={() => setSec(sc)}>
                <Text style={[s.chipText, sec === sc && s.chipTextActive]}>Sec {sc}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <DateInput label="From Date" value={fromDate} onChangeText={setFromDate} containerStyle={{ width: 165 }} />
          <DateInput label="To Date" value={toDate} onChangeText={setToDate} containerStyle={{ width: 165 }} />
        </View>

        <View style={s.row2}>
          <View style={[s.formBox, { flex: 1, minWidth: 160 }]}>
            <Text style={s.miniLabel}>Class Attendance %</Text>
            <Text style={{ fontSize: 22, fontWeight: '900', color: '#1D4ED8' }}>{report.summary.attendancePct}%</Text>
          </View>
          <View style={[s.formBox, { flex: 1, minWidth: 160 }]}>
            <Text style={s.miniLabel}>Assignment Completion</Text>
            <Text style={{ fontSize: 22, fontWeight: '900', color: '#0F172A' }}>{report.summary.assignmentCompletionPct}%</Text>
          </View>
          <View style={[s.formBox, { flex: 1, minWidth: 160 }]}>
            <Text style={s.miniLabel}>Exam Pass / Fail</Text>
            <Text style={{ fontSize: 22, fontWeight: '900', color: '#15803D' }}>
              {report.summary.passCount} / <Text style={{ color: '#DC2626' }}>{report.summary.failCount}</Text>
            </Text>
          </View>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.title}>⚠️ At-Risk Students (&lt;75% Attendance or Failing Marks)</Text>
        {(report.atRiskStudents || []).length === 0 ? (
          <Text style={s.sub}>No at-risk students flagged in the selected scope.</Text>
        ) : (
          report.atRiskStudents.map((st: any) => (
            <View key={st.id} style={s.listRow}>
              <Text style={s.rowTitle}>{st.fullName} ({st.rollNumber}) • {st.classOrCourse} - {st.section}</Text>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#DC2626' }}>
                Attendance: {st.attendancePct}% {st.hasFail ? '• Failing Marks' : ''}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
};

/* ============================================================================
 * 21. TEACHER PROFILE TAB
 * ========================================================================== */
export const TeacherProfileTab: React.FC<{
  teacher: any;
  portalUser: any;
  onNotify: (msg: string) => void;
}> = ({ teacher, portalUser, onNotify }) => {
  const [fullName, setFullName] = useState(teacher?.fullName || portalUser?.fullName || '');
  const [mobile, setMobile] = useState(portalUser?.mobile || '');
  const [department, setDepartment] = useState(teacher?.department || 'Academics');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleSaveProfile = async () => {
    try {
      await api.updateTeacherProfile({ fullName, mobile, department });
      onNotify('✅ Teacher profile updated.');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to update profile.'}`);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      onNotify('⚠️ Current password and new password (min 6 chars) are required.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('⚠️ New passwords do not match.');
      return;
    }
    try {
      await api.changeTeacherPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify('✅ Password changed successfully.');
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to change password.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={s.card}>
        <Text style={s.title}>👤 Teacher Profile & Contact Details</Text>
        <Text style={s.sub}>
          Branch: {teacher?.branch?.name || 'Skanda International School'} • Class Teacher: {teacher?.assignedClass || 'Grade 10'} ({teacher?.assignedSection || 'A'})
        </Text>
        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Full Name</Text>
            <TextInput style={s.input} value={fullName} onChangeText={setFullName} />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Official Email</Text>
            <TextInput style={[s.input, { backgroundColor: '#F1F5F9' }]} value={teacher?.email || portalUser?.email || ''} editable={false} />
          </View>
        </View>
        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Phone Number</Text>
            <TextInput style={s.input} value={mobile} onChangeText={setMobile} keyboardType="phone-pad" maxLength={10} />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Qualification / Department</Text>
            <TextInput style={s.input} value={department} onChangeText={setDepartment} />
          </View>
        </View>
        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handleSaveProfile}>
          <Text style={s.primaryBtnText}>Save Contact Details</Text>
        </TouchableOpacity>
      </View>

      <View style={s.card}>
        <Text style={s.title}>🔐 Change Password</Text>
        <View style={s.row2}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Current Password *</Text>
            <PasswordInput value={currentPassword} onChangeText={setCurrentPassword} placeholder="Enter current password" />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>New Password *</Text>
            <PasswordInput value={newPassword} onChangeText={setNewPassword} placeholder="Min 6 characters" autoComplete="new-password" />
          </View>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={s.label}>Confirm New Password *</Text>
            <PasswordInput value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter new password" autoComplete="new-password" />
          </View>
        </View>
        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 10 }]} onPress={handleChangePassword}>
          <Text style={s.primaryBtnText}>Update Password</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: spacing.md,
    ...shadows.card
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  title: { fontSize: 17, fontWeight: '900', color: colors.brandDark, marginBottom: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  miniLabel: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 },
  sectionTag: { fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginBottom: 4 },
  row2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  input: {
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 10
  },
  primaryBtn: { backgroundColor: colors.brandPrimary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  secondaryBtn: { borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md },
  secondaryBtnText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' },
  formBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.borderDefault, marginBottom: 8 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: 8
  },
  rowTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  rowMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
  badge: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF', borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.modal }
});
