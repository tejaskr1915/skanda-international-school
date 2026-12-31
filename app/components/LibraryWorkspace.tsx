import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Platform
} from 'react-native';
import api from '../services/api';
import { borderRadius, spacing, shadows } from '../theme/theme';
import { AnimatedHoverCard, AnimatedButton } from './AnimatedUI';
import { DateInput } from './DateInput';
import { FloatingSelect } from './FloatingSelect';
import { printStructuredReport } from '../utils/printReport';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

interface LibraryWorkspaceProps {
  mode: 'admin' | 'member';
  studentId?: string;
}

type AdminSubTab = 'catalog' | 'circulation' | 'reservations' | 'overdue';

export const LibraryWorkspace: React.FC<LibraryWorkspaceProps> = ({ mode, studentId }) => {
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [subTab, setSubTab] = useState<AdminSubTab>('catalog');

  // Shared Catalog State
  const [books, setBooks] = useState<any[]>([]);
  const [branchLimits, setBranchLimits] = useState<any>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Admin State
  const [issues, setIssues] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('');
  const [totalCopies, setTotalCopies] = useState('');
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [borrowers, setBorrowers] = useState<Array<{ label: string; email: string }>>([]);

  // Quick Issue Form
  const [issueAccession, setIssueAccession] = useState('');
  const [issueEmail, setIssueEmail] = useState('');
  const mandatoryDueDate = React.useMemo(() => {
    const d = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  }, []);

  // Barcode / QR Print Modal
  const [labelBook, setLabelBook] = useState<any>(null);

  // Member State
  const [myIssues, setMyIssues] = useState<any[]>([]);
  const [myReservations, setMyReservations] = useState<any[]>([]);
  const [syncedFinesDue, setSyncedFinesDue] = useState<number>(0);

  const loadData = async (searchOverride?: string, catOverride?: string) => {
    setLoading(true);
    try {
      const q = searchOverride !== undefined ? searchOverride : search;
      const c = catOverride !== undefined ? catOverride : categoryFilter;
      const catRes = await api.getLibraryBooks(q, c);
      setBooks(catRes.books || []);
      if (catRes.branchLimits) setBranchLimits(catRes.branchLimits);

      if (mode === 'admin') {
        const [issRes, resvRes, stuRes, tchRes] = await Promise.allSettled([
          api.getLibraryIssues(),
          api.getLibraryReservations(),
          api.getBranchStudents(),
          api.getAdminTeachers()
        ]);
        if (issRes.status === 'fulfilled') setIssues(issRes.value.issues || []);
        if (resvRes.status === 'fulfilled') setReservations(resvRes.value.reservations || []);
        const nextBorrowers: Array<{ label: string; email: string }> = [];
        if (stuRes.status === 'fulfilled') {
          const sList = stuRes.value?.students || stuRes.value || [];
          for (const st of Array.isArray(sList) ? sList : []) {
            const em = st.user?.email || st.email;
            const nm = st.user?.fullName || st.fullName || 'Student';
            if (em) nextBorrowers.push({ label: `${nm} (Student • ${st.admissionNo || em})`, email: em });
          }
        }
        if (tchRes.status === 'fulfilled') {
          const tList = tchRes.value?.teachers || tchRes.value?.users || tchRes.value || [];
          for (const tc of Array.isArray(tList) ? tList : []) {
            if (tc.isArchived) continue;
            if (tc.email) nextBorrowers.push({ label: `${tc.fullName || 'Faculty'} (Faculty • ${tc.staffId || tc.email})`, email: tc.email });
          }
        }
        if (nextBorrowers.length > 0) setBorrowers(nextBorrowers);
      } else {
        const myRes = await api.getMyLibrary(studentId);
        setMyIssues(myRes.issues || []);
        setMyReservations(myRes.reservations || []);
        setSyncedFinesDue(myRes.syncedFinesDue || 0);
      }
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [mode, studentId, debouncedSearch]);

  const handleSaveBook = async () => {
    const copiesNum = parseInt(totalCopies, 10);
    if (!isbn.trim() || !title.trim() || !author.trim()) {
      setNotice('⚠️ Please provide ISBN, Book Title, and Author Name.');
      return;
    }
    if (!category.trim()) {
      setNotice('⚠️ Please select a Category.');
      return;
    }
    if (!Number.isInteger(copiesNum) || copiesNum < 1) {
      setNotice('⚠️ Total Copies must be a whole number of at least 1.');
      return;
    }
    try {
      if (editingBookId) {
        await api.updateLibraryBook(editingBookId, {
          title: title.trim(),
          author: author.trim(),
          category: category.trim(),
          totalCopies: copiesNum
        });
        setNotice('✅ Book updated successfully.');
      } else {
        await api.createLibraryBook({
          isbn: isbn.trim(),
          title: title.trim(),
          author: author.trim(),
          category: category.trim(),
          totalCopies: copiesNum
        });
        setNotice('✅ Book added to branch library catalog.');
      }
      setIsbn('');
      setTitle('');
      setAuthor('');
      setCategory('');
      setTotalCopies('');
      setEditingBookId(null);
      loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleEditBook = (b: any) => {
    setEditingBookId(b.id);
    setIsbn(b.isbn);
    setTitle(b.title);
    setAuthor(b.author);
    setCategory(b.category);
    setTotalCopies(String(b.totalCopies));
  };

  const handleDeleteBook = async (id: string) => {
    try {
      await api.deleteLibraryBook(id);
      setNotice('✅ Book removed from catalog.');
      loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleIssueBook = async () => {
    if (!issueAccession.trim() || !issueEmail.trim()) {
      setNotice('⚠️ Enter both Accession Code (or Book ID) and Borrower Email.');
      return;
    }
    try {
      const res = await api.issueLibraryBook({
        accessionCode: issueAccession.trim(),
        email: issueEmail.trim(),
        dueDate: mandatoryDueDate
      });
      setNotice(`✅ Issued "${res.issue?.book?.title || issueAccession}" to ${issueEmail.trim()} (Due: ${mandatoryDueDate}).`);
      setIssueAccession('');
      setIssueEmail('');
      loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleReturnBook = async (issueId: string) => {
    try {
      const res = await api.returnLibraryBook(issueId);
      const fineMsg =
        res.fineAmount > 0
          ? ` | Overdue (${res.daysLate}d): ₹${res.fineAmount} synced to Fee Ledger.`
          : ' | Returned on time.';
      setNotice(`✅ Book returned${fineMsg}`);
      loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleSyncOverdue = async () => {
    try {
      const res = await api.syncOverdueLibraryFines();
      setNotice(
        `✅ Daily Overdue Sync complete: ${res.overdueCount} overdue issue(s) processed, ₹${res.totalFineAdded} synced to Fee Ledger.`
      );
      loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleReserve = async (bookId: string) => {
    try {
      await api.reserveLibraryBook(bookId);
      setNotice('✅ Book reserved! Pick up from the library desk once notified.');
      loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const overdueIssues = issues.filter(
    (iss) => iss.status === 'OVERDUE' || iss.fineAmount > 0 || (iss.status === 'ISSUED' && new Date(iss.dueDate) < new Date())
  );

  return (
    <View style={styles.wrapper}>
      {notice ? (
        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{notice}</Text>
          <TouchableOpacity onPress={() => setNotice('')}>
            <Text style={styles.dismissText}>✕</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Header Banner */}
      <AnimatedHoverCard style={styles.heroBanner}>
        <View style={styles.heroLeft}>
          <Text style={styles.heroTitle}>📚 Central Branch Library</Text>
          <Text style={styles.heroSub}>
            {mode === 'admin'
              ? `Catalog, Circulation, Reservations & Automated Fee Ledger Sync (Limits: ${branchLimits?.maxStudentBookLimit || 3} Student / ${branchLimits?.maxFacultyBookLimit || 5} Faculty • Fine: ₹${branchLimits?.libraryFinePerDay || 10}/day)`
              : 'Search branch books, place instant reservations, track due dates & synced library fines.'}
          </Text>
        </View>
        {mode === 'member' && (
          <View style={[styles.finePill, syncedFinesDue > 0 ? styles.finePillWarn : styles.finePillOk]}>
            <Text style={[styles.finePillText, syncedFinesDue > 0 ? styles.finePillTextWarn : styles.finePillTextOk]}>
              {syncedFinesDue > 0 ? `Synced Fines Due: ₹${syncedFinesDue}` : 'No Pending Library Fines'}
            </Text>
          </View>
        )}
      </AnimatedHoverCard>

      {/* Admin Sub-tabs */}
      {mode === 'admin' && (
        <View style={styles.subTabRow}>
          {(
            [
              { id: 'catalog', label: `📖 Catalog (${books.length})` },
              { id: 'circulation', label: `🔄 Issue / Return (${issues.filter((i) => i.status !== 'RETURNED').length})` },
              { id: 'reservations', label: `🔖 Reservations (${reservations.length})` },
              { id: 'overdue', label: `⚠️ Overdue & Fines (${overdueIssues.length})` }
            ] as { id: AdminSubTab; label: string }[]
          ).map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[styles.subTabPill, subTab === t.id && styles.subTabPillActive]}
              onPress={() => setSubTab(t.id)}
            >
              <Text style={[styles.subTabText, subTab === t.id && styles.subTabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#1D4ED8" style={{ marginVertical: 30 }} />
      ) : null}

      {/* ADMIN: CATALOG */}
      {mode === 'admin' && subTab === 'catalog' && (
        <View style={styles.sectionStack}>
          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>{editingBookId ? 'Edit Library Book' : 'Add New Book to Catalog'}</Text>
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>ISBN <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 978-0134685991"
                    placeholderTextColor="#94A3B8"
                    value={isbn}
                    onChangeText={setIsbn}
                    editable={!editingBookId}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Book Title <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput style={styles.input} placeholder="e.g. Effective Java" placeholderTextColor="#94A3B8" value={title} onChangeText={setTitle} />
                </View>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Author Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput style={styles.input} placeholder="e.g. Joshua Bloch" placeholderTextColor="#94A3B8" value={author} onChangeText={setAuthor} />
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <FloatingSelect
                    label="Category *"
                    value={category}
                    placeholder="Select Category..."
                    options={['STEM', 'Literature', 'Languages', 'Social Sciences', 'Reference', 'Competitive Exams', 'Fiction', 'Journals', 'General']}
                    onSelect={setCategory}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 160 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Total Copies <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. 5"
                    placeholderTextColor="#94A3B8"
                    value={totalCopies}
                    onChangeText={(v) => setTotalCopies(v.replace(/\D/g, ''))}
                    keyboardType="numeric"
                  />
                </View>
                <View style={{ flex: 1, minWidth: 180, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <AnimatedButton style={[styles.primaryBtn, { flex: 1 }]} onPress={handleSaveBook}>
                    <Text style={styles.primaryBtnText}>{editingBookId ? 'Update Book' : 'Add Book'}</Text>
                  </AnimatedButton>
                  {editingBookId && (
                    <TouchableOpacity
                      style={styles.outlineBtn}
                      onPress={() => {
                        setEditingBookId(null);
                        setIsbn('');
                        setTitle('');
                        setAuthor('');
                        setCategory('');
                        setTotalCopies('');
                      }}
                    >
                      <Text style={styles.outlineBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          </AnimatedHoverCard>

          <AnimatedHoverCard style={styles.card}>
            <View style={[styles.searchRow, { alignItems: 'flex-end' }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Search Books</Text>
                <TextInput
                  style={[styles.input, { marginBottom: 0 }]}
                  placeholder="e.g. Physics, HC Verma, or LIB-BLR-0001"
                  placeholderTextColor="#94A3B8"
                  value={search}
                  onChangeText={setSearch}
                />
              </View>
              <AnimatedButton style={styles.primaryBtn} onPress={() => loadData(search, categoryFilter)}>
                <Text style={styles.primaryBtnText}>Search</Text>
              </AnimatedButton>
            </View>

            {books.map((b) => (
              <View key={b.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{b.title}</Text>
                  <Text style={styles.itemSub}>
                    {b.author} • ISBN: {b.isbn} • {b.category}
                  </Text>
                  <Text style={styles.accessionBadge}>Accession: {b.accessionCode}</Text>
                </View>
                <View style={styles.rightControls}>
                  <View style={[styles.availPill, b.availableCopies > 0 ? styles.availOk : styles.availEmpty]}>
                    <Text style={b.availableCopies > 0 ? styles.availOkText : styles.availEmptyText}>
                      {b.availableCopies} / {b.totalCopies} Avail
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => setLabelBook(b)}>
                    <Text style={styles.smallBtnText}>🏷️ Label</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => handleEditBook(b)}>
                    <Text style={styles.smallBtnText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.smallBtn, styles.dangerBtn]} onPress={() => handleDeleteBook(b.id)}>
                    <Text style={styles.dangerBtnText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </AnimatedHoverCard>
        </View>
      )}

      {/* ADMIN: CIRCULATION (ISSUE / RETURN) */}
      {mode === 'admin' && subTab === 'circulation' && (
        <View style={styles.sectionStack}>
          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>Quick Issue Book (15-Day Return Window)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 12 }}>
              <View style={{ flex: 1.2, minWidth: 220 }}>
                <FloatingSelect
                  label="Select Book *"
                  value={issueAccession}
                  placeholder="Select available book..."
                  options={(books || [])
                    .filter((b) => Number(b.availableCopies) > 0)
                    .map((b) => ({
                      label: `${b.title} (${b.accessionCode} • ${b.availableCopies} avail)`,
                      value: b.accessionCode
                    }))}
                  onSelect={setIssueAccession}
                />
              </View>
              <View style={{ flex: 1.2, minWidth: 220 }}>
                <FloatingSelect
                  label="Select Borrower (Student / Faculty) *"
                  value={issueEmail}
                  placeholder="Select borrower..."
                  options={borrowers.map((br) => ({ label: br.label, value: br.email }))}
                  onSelect={setIssueEmail}
                />
              </View>
              <View style={{ flex: 1, minWidth: 190 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Return Due Date (15 Days)</Text>
                <View style={{ borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#1D4ED8' }}>{mandatoryDueDate} (Locked +15d)</Text>
                </View>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginBottom: 12 }}>
              <View style={{ flex: 1, minWidth: 180 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Or Enter Accession Code</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. LIB-BLR-0001"
                  placeholderTextColor="#94A3B8"
                  value={issueAccession}
                  onChangeText={setIssueAccession}
                />
              </View>
              <View style={{ flex: 1, minWidth: 180 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Or Enter Borrower Email</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. student1.blr@skanda.edu.in"
                  placeholderTextColor="#94A3B8"
                  value={issueEmail}
                  onChangeText={setIssueEmail}
                />
              </View>
            </View>
            <AnimatedButton style={styles.primaryBtn} onPress={handleIssueBook}>
              <Text style={styles.primaryBtnText}>Issue Book (15-Day Due)</Text>
            </AnimatedButton>
          </AnimatedHoverCard>

          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>Active & Recent Issues</Text>
            {issues.map((iss) => (
              <View key={iss.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {iss.book?.title} ({iss.book?.accessionCode})
                  </Text>
                  <Text style={styles.itemSub}>
                    Borrower: {iss.user?.fullName} ({iss.user?.email} • {iss.user?.role})
                  </Text>
                  <Text style={styles.itemSub}>
                    Due: {new Date(iss.dueDate).toLocaleDateString()} • Status: {iss.status}
                    {iss.fineAmount > 0 ? ` • Fine: ₹${iss.fineAmount}` : ''}
                  </Text>
                </View>
                {iss.status !== 'RETURNED' ? (
                  <AnimatedButton style={styles.primaryBtn} onPress={() => handleReturnBook(iss.id)}>
                    <Text style={styles.primaryBtnText}>Return Book</Text>
                  </AnimatedButton>
                ) : (
                  <View style={styles.returnedBadge}>
                    <Text style={styles.returnedBadgeText}>Returned</Text>
                  </View>
                )}
              </View>
            ))}
          </AnimatedHoverCard>
        </View>
      )}

      {/* ADMIN: RESERVATIONS */}
      {mode === 'admin' && subTab === 'reservations' && (
        <AnimatedHoverCard style={styles.card}>
          <Text style={styles.cardTitle}>Branch Reservation Queue</Text>
          {reservations.length === 0 ? (
            <Text style={styles.emptyText}>No active reservations.</Text>
          ) : (
            reservations.map((r) => (
              <View key={r.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>
                    {r.book?.title} ({r.book?.accessionCode})
                  </Text>
                  <Text style={styles.itemSub}>
                    Requested by: {r.user?.fullName} ({r.user?.email}) • Status: {r.status}
                  </Text>
                </View>
                <AnimatedButton
                  style={styles.primaryBtn}
                  onPress={() => {
                    setIssueAccession(r.book?.accessionCode || '');
                    setIssueEmail(r.user?.email || '');
                    setSubTab('circulation');
                  }}
                >
                  <Text style={styles.primaryBtnText}>Load to Issue</Text>
                </AnimatedButton>
              </View>
            ))
          )}
        </AnimatedHoverCard>
      )}

      {/* ADMIN: OVERDUE & DAILY FEE SYNC */}
      {mode === 'admin' && subTab === 'overdue' && (
        <AnimatedHoverCard style={styles.card}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Overdue Books & Automated Fee Ledger Sync</Text>
              <Text style={styles.itemSub}>
                Calculates overdue fines (₹{branchLimits?.libraryFinePerDay || 10}/day) and posts directly to student FeeInvoice.finesDue.
              </Text>
            </View>
            <AnimatedButton style={styles.primaryBtn} onPress={handleSyncOverdue}>
              <Text style={styles.primaryBtnText}>Run Daily Overdue Sync</Text>
            </AnimatedButton>
          </View>
          {overdueIssues.length === 0 ? (
            <Text style={styles.emptyText}>All borrowed books are currently within due dates.</Text>
          ) : (
            overdueIssues.map((iss) => (
              <View key={iss.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{iss.book?.title}</Text>
                  <Text style={styles.itemSub}>
                    {iss.user?.fullName} ({iss.user?.email}) • Due: {new Date(iss.dueDate).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.fineBadge}>
                  <Text style={styles.fineBadgeText}>
                    ₹{iss.fineAmount} {iss.fineSyncedToInvoice ? '(Synced)' : '(Pending)'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </AnimatedHoverCard>
      )}

      {/* MEMBER VIEW (STUDENT / PARENT / TEACHER) */}
      {mode === 'member' && (
        <View style={styles.sectionStack}>
          {/* My Borrowed Books */}
          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>My Borrowed Books & Due-Date Countdowns</Text>
            {myIssues.length === 0 ? (
              <Text style={styles.emptyText}>No books currently borrowed.</Text>
            ) : (
              myIssues.map((iss) => (
                <View key={iss.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>
                      {iss.book?.title} ({iss.book?.accessionCode})
                    </Text>
                    <Text style={styles.itemSub}>
                      Author: {iss.book?.author} • Due: {new Date(iss.dueDate).toLocaleDateString()}
                    </Text>
                  </View>
                  {iss.status === 'RETURNED' ? (
                    <View style={styles.returnedBadge}>
                      <Text style={styles.returnedBadgeText}>
                        Returned {iss.fineAmount > 0 ? `(Fine ₹${iss.fineAmount})` : ''}
                      </Text>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.availPill,
                        iss.daysRemaining < 0 ? styles.availEmpty : styles.availOk
                      ]}
                    >
                      <Text style={iss.daysRemaining < 0 ? styles.availEmptyText : styles.availOkText}>
                        {iss.daysRemaining < 0
                          ? `Overdue by ${Math.abs(iss.daysRemaining)}d`
                          : `Due in ${iss.daysRemaining}d`}
                      </Text>
                    </View>
                  )}
                </View>
              ))
            )}
          </AnimatedHoverCard>

          {/* My Reservations */}
          {myReservations.length > 0 && (
            <AnimatedHoverCard style={styles.card}>
              <Text style={styles.cardTitle}>My Book Reservations</Text>
              {myReservations.map((r) => (
                <View key={r.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{r.book?.title}</Text>
                    <Text style={styles.itemSub}>
                      Accession: {r.book?.accessionCode} • Status: {r.status}
                    </Text>
                  </View>
                </View>
              ))}
            </AnimatedHoverCard>
          )}

          {/* Searchable Catalog */}
          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>Search Branch Library Catalog</Text>
            <View style={[styles.searchRow, { alignItems: 'flex-end' }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Search Catalog</Text>
                <TextInput
                  style={[styles.input, { marginBottom: 0 }]}
                  placeholder="e.g. Organic Chemistry or 978-..."
                  placeholderTextColor="#94A3B8"
                  value={search}
                  onChangeText={setSearch}
                />
              </View>
              <AnimatedButton style={styles.primaryBtn} onPress={() => loadData(search, categoryFilter)}>
                <Text style={styles.primaryBtnText}>Search</Text>
              </AnimatedButton>
            </View>
            {books.map((b) => (
              <View key={b.id} style={styles.listRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{b.title}</Text>
                  <Text style={styles.itemSub}>
                    {b.author} • {b.category} • Accession: {b.accessionCode}
                  </Text>
                </View>
                <View style={styles.rightControls}>
                  <View style={[styles.availPill, b.availableCopies > 0 ? styles.availOk : styles.availEmpty]}>
                    <Text style={b.availableCopies > 0 ? styles.availOkText : styles.availEmptyText}>
                      {b.availableCopies > 0 ? `${b.availableCopies} Available` : 'Checked Out'}
                    </Text>
                  </View>
                  <AnimatedButton style={styles.primaryBtn} onPress={() => handleReserve(b.id)}>
                    <Text style={styles.primaryBtnText}>Reserve</Text>
                  </AnimatedButton>
                </View>
              </View>
            ))}
          </AnimatedHoverCard>
        </View>
      )}

      {/* Printable Barcode / QR Accession Label Modal */}
      <Modal visible={Boolean(labelBook)} transparent animationType="fade" onRequestClose={() => setLabelBook(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Printable Accession Label</Text>
            {labelBook && (
              <View style={styles.labelSheet}>
                <Text style={styles.labelSchool}>SKANDA INTERNATIONAL SCHOOL LIBRARY</Text>
                <Text style={styles.labelBookTitle}>{labelBook.title}</Text>
                <Text style={styles.labelMeta}>
                  {labelBook.author} • ISBN {labelBook.isbn}
                </Text>
                {/* Simulated Barcode */}
                <View style={styles.barcodeRow}>
                  {Array.from({ length: 28 }).map((_, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.barcodeBar,
                        { width: idx % 3 === 0 ? 4 : idx % 2 === 0 ? 2 : 1, marginRight: idx % 4 === 0 ? 3 : 1 }
                      ]}
                    />
                  ))}
                </View>
                <Text style={styles.labelCode}>{labelBook.accessionCode}</Text>
                <View style={styles.qrBadge}>
                  <Text style={styles.qrBadgeText}>QR: {labelBook.accessionCode}</Text>
                </View>
              </View>
            )}
            <View style={styles.rowActions}>
              {labelBook && (
                <AnimatedButton
                  style={styles.primaryBtn}
                  onPress={() => {
                    printStructuredReport({
                      title: 'Library Accession Label',
                      subtitle: `Accession Series: ${labelBook.accessionCode}`,
                      columns: ['Field', 'Value'],
                      rows: [
                        ['Book Title', labelBook.title],
                        ['Author', labelBook.author],
                        ['ISBN', labelBook.isbn],
                        ['Category', labelBook.category],
                        ['Accession Code', labelBook.accessionCode]
                      ]
                    });
                  }}
                >
                  <Text style={styles.primaryBtnText}>🖨️ Print Label</Text>
                </AnimatedButton>
              )}
              <TouchableOpacity style={styles.outlineBtn} onPress={() => setLabelBook(null)}>
                <Text style={styles.outlineBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { gap: spacing.md },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: spacing.md,
    borderRadius: borderRadius.md
  },
  noticeText: { color: '#1E3A8A', fontWeight: '600', flex: 1 },
  dismissText: { color: '#1D4ED8', fontWeight: '800', fontSize: 16, paddingLeft: 12 },
  heroBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    ...shadows.sm
  },
  heroLeft: { flex: 1, minWidth: 260 },
  heroTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  heroSub: { fontSize: 13, color: '#64748B', marginTop: 4 },
  finePill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  finePillOk: { backgroundColor: '#DCFCE7' },
  finePillWarn: { backgroundColor: '#FEE2E2' },
  finePillText: { fontSize: 13, fontWeight: '700' },
  finePillTextOk: { color: '#166534' },
  finePillTextWarn: { color: '#991B1B' },
  subTabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  subTabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  subTabPillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  subTabText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  subTabTextActive: { color: '#FFFFFF' },
  sectionStack: { gap: spacing.md },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.sm
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: spacing.sm },
  headerRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: borderRadius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
    minWidth: 0,
    width: '100%',
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box', outlineStyle: 'none' } as any) : null)
  },
  searchRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginBottom: spacing.md },
  rowActions: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.xs },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: borderRadius.md
  },
  outlineBtnText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  listRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: spacing.sm
  },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  itemSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  accessionBadge: { fontSize: 11, fontWeight: '700', color: '#1D4ED8', marginTop: 4 },
  rightControls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  availPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  availOk: { backgroundColor: '#DBEAFE' },
  availEmpty: { backgroundColor: '#FEE2E2' },
  availOkText: { color: '#1E40AF', fontSize: 12, fontWeight: '700' },
  availEmptyText: { color: '#991B1B', fontSize: 12, fontWeight: '700' },
  smallBtn: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: borderRadius.sm
  },
  smallBtnText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  dangerBtn: { backgroundColor: '#FEE2E2' },
  dangerBtnText: { fontSize: 12, fontWeight: '600', color: '#B91C1C' },
  returnedBadge: { backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  returnedBadgeText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  fineBadge: { backgroundColor: '#FEF2F2', paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.md, borderWidth: 1, borderColor: '#FECACA' },
  fineBadgeText: { color: '#991B1B', fontWeight: '700', fontSize: 12 },
  emptyText: { color: '#64748B', fontSize: 13, fontStyle: 'italic', paddingVertical: spacing.sm },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 420,
    ...shadows.md
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: spacing.md },
  labelSheet: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#1D4ED8',
    borderRadius: borderRadius.md,
    padding: spacing.lg,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    marginBottom: spacing.md
  },
  labelSchool: { fontSize: 10, fontWeight: '800', color: '#1D4ED8', letterSpacing: 0.8 },
  labelBookTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginTop: 6, textAlign: 'center' },
  labelMeta: { fontSize: 11, color: '#64748B', marginTop: 2, marginBottom: 12 },
  barcodeRow: { flexDirection: 'row', alignItems: 'center', height: 42, marginBottom: 6 },
  barcodeBar: { height: 42, backgroundColor: '#0F172A' },
  labelCode: { fontSize: 14, fontWeight: '800', letterSpacing: 1.5, color: '#0F172A' },
  qrBadge: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: '#BFDBFE'
  },
  qrBadgeText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' }
});
