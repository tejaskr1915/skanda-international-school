# Skanda International School — Comprehensive Manual Testing Guide (QA Sign-Off)

**Application:** Skanda International School (School & College ERP + Online Admissions)  
**Theme:** Royal Blue (`#1D4ED8`) & Crisp White (`#FFFFFF`)  
**Frontend URL:** `http://localhost:8081` (or `http://localhost:5000` when served from `dist/`)  
**Backend API URL:** `http://localhost:5000/api`  

---

## 0. Pre-Test Environment Setup & Seeded Credentials

### 0.1 Startup & Database Seed
1. [ ] Ensure PostgreSQL is running and `.env` is configured in `server/`.
2. [ ] Run database seed to reset/populate deterministic test records:
   ```bash
   cd server && npx prisma db seed
   ```
3. [ ] Start the Backend Server (`http://localhost:5000`):
   ```bash
   node server/src/server.js
   ```
4. [ ] Start the Frontend Web Server (`http://localhost:8081`), or open `http://localhost:5000` if `dist/` is exported:
   ```bash
   npx expo start --web --port 8081
   ```

### 0.2 Pre-Test Seed Credentials
All seeded portal accounts use the password: **`Password@123`**

| # | Role | Email / Identifier | Password | Primary Route / Portal |
|---|---|---|---|---|
| 1 | **Super Admin** | `superadmin@skanda.edu.in` | `Password@123` | `/super-admin` |
| 2 | **Branch Admin (Principal)** | `principal.blr@skanda.edu.in` | `Password@123` | `/admin` |
| 3 | **Teacher (Math & CS)** | `teacher.blr@skanda.edu.in` | `Password@123` | `/portal/teacher` |
| 4 | **Teacher (Physics & STEM)** | `teacher2.blr@skanda.edu.in` | `Password@123` | `/portal/teacher` |
| 5 | **Student 1 (Aarav Sharma)** | `student1.blr@skanda.edu.in` | `Password@123` | `/student/dashboard` |
| 6 | **Student 2 (Diya Sharma)** | `student2.blr@skanda.edu.in` | `Password@123` | `/student/dashboard` |
| 7 | **Parent (Rajesh Sharma)** | `parent.blr@skanda.edu.in` | `Password@123` | `/portal/parent` |
| 8 | **Librarian** | `librarian.blr@skanda.edu.in` | `Password@123` | `/portal/librarian` |
| 9 | **Transport Manager** | `transport.blr@skanda.edu.in` | `Password@123` | `/portal/transport` |
| 10 | **Driver** | `driver.blr@skanda.edu.in` | `Password@123` | `/portal/driver` |
| 11 | **Hostel Warden** | `warden.blr@skanda.edu.in` | `Password@123` | `/portal/warden` |
| 12 | **Security Guard (Gate Kiosk)** | `guard.blr@skanda.edu.in` | `Password@123` | `/kiosk/gate` |
| 13 | **Accountant** | `accountant.blr@skanda.edu.in` | `Password@123` | `/portal/accountant` |
| 14 | **Lab Assistant** | `lab.blr@skanda.edu.in` | `Password@123` | `/portal/lab` |
| 15 | **Activity Coordinator** | `activity.blr@skanda.edu.in` | `Password@123` | `/portal/activity` |
| 16 | **Placement Officer** | `placement.blr@skanda.edu.in` | `Password@123` | `/portal/placement` |
| 17 | **Demo Applicant (Mobile OTP)** | Mobile `9876543210` / `applicant.demo@skandaschool.edu.in` | OTP `123456` (dev) | `/apply/step/*` |

> **Tip:** To log into any Staff/Role portal, click **Login** in the top-right header, switch to the **Staff / Portal Login** tab, and enter the Email + Password above.

---

## Flow 1: Public Visitor & Online Applicant Flow (Unauthenticated → 9-Step Admission Wizard)

### 1.1 Public Website (`/`)
1. [ ] **Top Header Navigation:** Open `http://localhost:8081`. Verify `Campuses`, `News`, `Gallery`, `About`, `Contact`, and `Login` appear in the header (no `Admissions` link in the top header).
   - **Expected:** Clicking each header link highlights it and scrolls smoothly to the corresponding section (or opens `/gallery`).
2. [ ] **Hero Slider:** Observe the Hero banner for 5–6 seconds and click the slide pagination dots/arrows.
   - **Expected:** Slides auto-rotate smoothly and container height stays uniform without layout shift.
3. [ ] **Interactive Campus Geo-Locator:** Scroll to **Campuses**, toggle city/mode filters (`All`, `School`, `College`), and click map pins or campus cards.
   - **Expected:** Selected campus details update cleanly with address, facilities, and **Apply Online** CTA.
4. [ ] **News & Events Cards & Modal:** Scroll to **News and events**. Hover over a card and click it.
   - **Expected:** Card lifts (`translateY(-4px)`) with a Royal Blue border; clicking opens the **Article / Event Detail Modal** with internal scrolling (`maxHeight: 85vh`) and a sticky footer containing **Add to Calendar** and **Close**.
5. [ ] **Gallery & Lightbox:** Click **Gallery** in the header (or scroll to the Gallery section), test category filter chips, and click any photo.
   - **Expected:** All gallery photos render and open in a Lightbox modal with next/previous/close controls.
6. [ ] **Info Modals (`Explore Life ->`, `View Honors ->`, `Openings ->`):** Click each quick-action card link on the home page.
   - **Expected:** Each opens its respective Royal Blue & Crisp White modal without top-border clipping on hover.
7. [ ] **Mobile Responsiveness (`390x844`):** Resize browser DevTools to `390x844` (iPhone). Open and close the mobile hamburger drawer.
   - **Expected:** Drawer opens/closes cleanly and zero horizontal page overflow occurs.

### 1.2 9-Step Online Admission Funnel (`/apply`)
1. [ ] **Start Application:** Click **Apply Online ->** on the Hero banner (clears any active header tab) and click **Start New Application**.
2. [ ] **Step 1 — Account & OTP Verification (`/apply/step/1`):**
   - Enter `Applicant Full Name`, unique `10-Digit Mobile Number` (e.g. `9811223344`), `Email Address`, `Create Password`, and `Confirm Password`.
   - Click the eye icon on `Create Password` and `Confirm Password` separately.
   - **Expected:** Each eye icon toggles visibility independently for its own field only.
   - Click **Create Account & Verify OTP ->**. Note the dev OTP logged in the server console or auto-filled preview, enter it, and verify.
   - **Expected:** Application number `SIS-2026-XXXX` is generated and displayed in the top-right user badge; wizard advances to Step 2.
   - *(Optional Check)* Log out, open **Login -> Mobile OTP**, enter the same mobile number, and verify OTP.
   - **Expected:** Returning applicant resumes at their saved step.
3. [ ] **Step 2 — Programme & Attendance Mode:**
   - Verify Step 2 shows **Institution Type** (`School Education` vs. `College & University`), **Academic Year** (`2026-2027`), and **Mode of Attendance** (`Day Scholar`, `Day Boarding`, `Regular Full-Time`) with **no** Class/Course chip selector here.
   - Test both paths: select `College & University` -> click **Next -> Department Selection** (or select `School Education` -> click **Next -> Board & Class Selection**).
4. [ ] **Step 3 — Board / College Department & Degree Course:**
   - **If School:** Select Board (`CBSE`, `ICSE`, `State`) and Class (`Nursery` to `Grade 12`).
   - **If College:** Select Department and Degree Course (`BCA`, `B.Tech`, `BBA`, `B.Com`, `B.Sc`, `BA`, `MCA`, `MBA`).
   - **Expected:** Live seat availability and annual fee indicator update dynamically. Click **Next**.
5. [ ] **Step 4 — Subjects & Syllabus:**
   - Review compulsory subjects, choose Second Language / Electives, and click **Download Syllabus** if available. Click **Next**.
6. [ ] **Step 5 — Student Personal Details:**
   - Enter `First Name *`, optional `Middle Name`, and `Last Name *` (test a 1-character Last Name like `H` — must be accepted).
   - Pick **Date of Birth** via the calendar picker, select **Gender**, **Blood Group**, **Category** (`GEN`, `OBC`, `SC`, `ST`), and enter a **12-digit Aadhaar Number**. Click **Next**.
7. [ ] **Step 6 — Parent / Guardian Details:**
   - Enter Father/Mother/Guardian details and a valid **10-digit Emergency Contact**. Click **Next**.
8. [ ] **Step 7 — Previous Education & TC Number:**
   - **Label Check:** Verify labels show `Last School Name *` / `Affiliated Board` for School, OR `Last College / PU Institution Name *` / `Affiliated Board / University` for College.
   - **TC Sanitization Check:** Type lowercase/symbols into `Transfer Certificate (TC) Number` (e.g., `tc-2026@99!`).
   - **Expected:** Auto-formats to uppercase alphanumeric + hyphens (`TC-202699`), max 20 characters, with inline 6–20 char format hint.
   - *(Optional Nursery Check)* If Nursery is selected in Step 3, verify **Skip for Nursery Admissions** advances directly to Step 8.
9. [ ] **Step 8 & Step 9 — Facilities, Documents, Review & Submission:**
   - Toggle **Hostel**, **Transport**, and **Library** opt-ins in Step 8; upload/attach required documents.
   - On Step 9 (**Review & Submit**), confirm Student Full Name (including Middle Name), Programme, Parent, and Facilities match. Click **Submit Application**.
   - **Expected:** Redirects to `/student/dashboard` with status `SUBMITTED`. Click **Download Application PDF** and verify PDF downloads.
   - **Post-Submission Lock Check:** Click the browser **Back** button or navigate directly to `/apply/step/1`.
   - **Expected:** Wizard is locked; user is redirected to `/student/dashboard` with the **"Application Locked for Review"** banner.

---

## Flow 2: Super Admin Login Flow (`SUPER_ADMIN` — Global Multi-Branch Control)

1. [ ] **Login:** Click **Login** -> **Staff / Portal Login** -> enter `superadmin@skanda.edu.in` / `Password@123`.
   - **Expected:** Lands on `/super-admin` (**Skanda Global Super Admin**).
2. [ ] **Branch Switcher & Create New Branch:**
   - Click **+ Create New Branch** in the top bar.
   - **Duplicate Validation Check:** Try creating a branch with an existing Name or Code (case-insensitive, e.g., `BLR-MAIN`).
   - **Expected:** Modal stays open and shows an inline red error banner (`409 Conflict` — *"A branch with this name or code already exists."*).
   - Now enter a unique Code (e.g., `BLR-WF2`), Name (`Skanda Whitefield Annex`), City (`Bengaluru`), and Institution Mode (`SCHOOL`, `COLLEGE`, or `BOTH`). Click **Create Branch**.
   - **Expected:** New branch appears in the Top-Bar Branch Switcher; clicking it scopes the configuration studio to that branch.
3. [ ] **Dynamic Academic & Fee Configuration:**
   - Under **Enabled Syllabi / Departments**, add a board (`CBSE`, `ICSE`) or College Department (`Computer Science & Engineering`).
   - Under **Grades / Courses**, add classes/courses.
   - Under **Compulsory & Elective Subjects**, add subjects for a selected class/course.
   - Under **Fee Structures**, configure tuition/facility fee amounts and click **Save**.
   - **Expected:** Changes persist on page reload and dynamically appear in the Branch Admin & Admission Wizard catalogs.
4. [ ] **Admin & Sub-Admin Provisioning:**
   - Switch to the **Admin & Sub-Admin RBAC Provisioning** tab.
   - Create a Branch Admin (`ADMIN`) or scoped Sub-Admin (`ACCOUNTANT`, `ADMISSION_OFFICER`, `EXAM_CONTROLLER`, `LIBRARIAN`, `TRANSPORT_MANAGER`, `HOSTEL_WARDEN`, `LAB_ASSISTANT`, `SECURITY_GUARD`, `DRIVER`) and toggle granular permissions.
   - **Expected:** New user appears in the staff list and can log in with their assigned role permissions.
5. [ ] **Global Governance & Audit Logs:**
   - Locate the Academic Year Governance / Audit Logs section, test reopening a closed academic year with a logged reason, and inspect cross-branch audit logs.
   - **Expected:** Action is recorded with timestamp, actor, and reason in the audit trail.

---

## Flow 3: Branch Admin / Principal Login Flow (`ADMIN` — Campus Operations Control)

1. [ ] **Login:** Log in as `principal.blr@skanda.edu.in` / `Password@123` -> lands on `/admin` (strictly scoped to `BLR-MAIN`).
2. [ ] **Admissions CRM & One-Click 'Convert to Student':**
   - Open the **Admissions CRM** tab.
   - Filter/find a `SUBMITTED` application (e.g., from Flow 1). Schedule an interview, update status to `ACCEPTED`, and verify admission fee clearance.
   - Click **Convert to Student** (choose Section e.g. `A`).
   - **Expected:** Application transitions to `ENROLLED`; system auto-provisions separate **Student** and **Parent** portal credentials and forwards any opted **Hostel** / **Transport** requests.
3. [ ] **Class, Teacher & Timetable Management:**
   - Open **Academics / Teachers / Timetable**: create a class/section, add/view teachers, assign Class Teacher & Subject Teachers, build a conflict-free timetable slot.
   - Open **Leaves**, select a pending teacher leave, view **Auto-Substitution** recommendations, and click **Approve with Substitute**.
   - **Expected:** Leave is approved and substitute teacher is assigned without timetable clashes.
4. [ ] **Attendance, Exams & Results:**
   - Open **Attendance**: inspect daily records and override an attendance entry (`PRESENT` / `ABSENT`).
   - Open **Exams**: schedule an exam, approve teacher-entered marks, and click **Publish Results** + **Issue QR Hall Tickets**.
   - **Expected:** Results and QR Hall Tickets become immediately visible in Student & Parent portals.
5. [ ] **Fees & Ledger Setup:**
   - Open **Fees & Finance**: create an installment fee plan, apply a **Scholarship / Concession** discount to an invoice, record an offline Cash/Cheque payment, and trigger a **WhatsApp/SMS Payment Link**.
   - **Expected:** Invoice balance updates immediately and payment log is recorded.
6. [ ] **Ask Your Campus (AI Copilot) & Bulk DLT Messaging:**
   - Open **Ask Your Campus**: enter `"Show students with attendance under 75% and pending fees"` and submit.
   - **Expected:** Copilot returns matching student rows with quick action to preview/send **Bulk DLT Reminder**.
7. [ ] **5-Step Academic Year Promotion Wizard:**
   - Open **Students -> Promote** (Academic Rollover Wizard).
   - Select `From-Year` -> `To-Year`, map classes (`Grade 10 -> Grade 11` / `Passed Out / Alumni`), mark any held-back exceptions, verify unpaid fee & library carry-forward, and execute.
   - **Expected:** Students are promoted/graduated and the closed academic year locks as read-only.

---

## Flow 4: Teacher Login Flow (`TEACHER`)

1. [ ] **Login:** Log in as `teacher.blr@skanda.edu.in` / `Password@123` -> lands on `/portal/teacher`.
2. [ ] **Daily Attendance & Offline Mode Sync:**
   - Open **Attendance**, toggle **Offline Mode** (or disable network in DevTools), mark students `PRESENT` / `ABSENT`, and click **Save Offline**.
   - Re-enable online mode and click **Sync Pending Attendance**.
   - **Expected:** Cached attendance entries sync to the backend with zero data loss.
3. [ ] **Homework & AI-Assisted Subjective Grading:**
   - Open **Homework**, create a new assignment with title, subject, instructions, and due date.
   - Open student submissions and click **AI-Assisted Grade** (or enter marks + feedback) and save.
   - **Expected:** Student's homework status updates to `Graded` with marks and feedback.
4. [ ] **AI Question Paper & Rubric Generator:**
   - Open **AI Paper Generator**, choose subject/class, set Bloom's Taxonomy weightage (Remember/Understand/Apply/Analyze), and click **Generate Paper & Rubric**.
   - **Expected:** Structured question paper and marking rubric render cleanly.
5. [ ] **Exam Marks, Lab Journals, Syllabus Tracker, Leaves & PTM Slots:**
   - Enter exam marks in **Marks Entry** and save.
   - Sign off a submitted student **Lab Journal** with observation/record/viva marks.
   - Toggle completed chapters in **Board Syllabus Completion Tracker** and verify `% covered` updates.
   - Approve a pending student leave request.
   - Open **PTM Availability** and publish a date/time window (e.g., `10:00`–`11:00`, `10 min` slots).
   - **Expected:** Non-overlapping 10-minute PTM slots auto-generate for parents to book.

---

## Flow 5: Student Login Flow (`STUDENT`)

1. [ ] **Login:** Log in as `student1.blr@skanda.edu.in` / `Password@123` (or with newly converted student credentials from Flow 3) -> lands on `/student/dashboard`.
2. [ ] **Enrolled Dashboard Overview:**
   - **Expected:** **Application Lifecycle Tracker** and **Upcoming Admissions Milestones** are hidden; **Enrolled Student Daily Overview Cards** (Today's Classes, Pending Homework, Attendance %, Next Fee Due, Bus ETA, Recent Notices) are displayed.
3. [ ] **Verify Every Unlocked Sidebar Module & URL Route:**
   - [ ] **Attendance (`/student/attendance`):** Interactive monthly calendar grid (Present/Absent/Leave/Holiday), subject-wise `%` bars, `75%` shortage status badge, and **+ Apply for Leave** modal submission.
   - [ ] **Timetable (`/student/timetable`):** Mon–Sat period grid with subject, teacher, room/lab, and **Download Timetable PDF**.
   - [ ] **Homework (`/student/homework`):** Filter chips (`All`, `Pending`, `Submitted`, `Graded`), teacher feedback/marks, and **Upload & Submit** modal.
   - [ ] **Exams & Results (`/student/exams`):** Tabs for **Exam Schedule**, **Marks & Report Card**, and **QR Hall Ticket** download.
   - [ ] **Fees (`/student/fees`):** Total/Paid/Pending KPIs, **Pay Now (UPI / Card)** modal, and **Receipt PDF** download.
   - [ ] **Study Material (`/student/study-material`):** Subject filter chips and **Download PDF**.
   - [ ] **Notices (`/student/notices`):** Category filter chips (`All`, `Academic`, `Events`, `Admin`) and **View Circular** modal.
   - [ ] **Library (`/student/library`):** Search book catalog, view issued books/fines, and click **Reserve Book**.
   - [ ] **Transport (`/student/transport`):** View Bus Route, driver details, and live Stop ETA timeline.
   - [ ] **Hostel (`/student/hostel`):** View room/bed info and submit a **QR Gate Out-Pass** request.
   - [ ] **Documents (`/student/documents`):** Preview & download **Student ID Card**, **Bonafide Certificate**, and **Application PDF**.
   - [ ] **My Profile (`/student/profile`):** Verify full student, personal, demographic, and parent/guardian details.
   - *(Note: For Labs journal upload & Extracurricular Activities, also verify via the Student/Role portal endpoints or `/portal/lab` & `/portal/activity` if enrolled in College/Activities.)*

---

## Flow 6: Parent Login Flow (`PARENT` — Multi-Child Switcher & WhatsApp Bot)

1. [ ] **Login:** Log in as `parent.blr@skanda.edu.in` / `Password@123` -> lands on `/portal/parent`.
2. [ ] **Multi-Child Switcher:** Use the top-bar child selector to switch between **Aarav Sharma** (`student1`) and **Diya Sharma** (`student2`).
   - **Expected:** Attendance, marks, fees, and bus ETA refresh to reflect the selected child.
3. [ ] **Fees & One-Click UPI:** Open the **Fees** tab, select a pending installment, and click **Pay via UPI / Card**.
   - **Expected:** Payment succeeds and receipt updates.
4. [ ] **Smart PTM Slot Booker:** Open **PTM Booker**, view available 10-minute slots published by teachers (from Flow 4), and click **Book Slot**.
   - **Expected:** Slot locks atomically to this parent (preventing double-booking by any other parent).
5. [ ] **Hostel Out-Pass & Early Pickup Approval:** Open **Gate Passes**, review pending Hostel Out-Pass or Early Pickup requests, and click **Approve**.
   - **Expected:** Status updates to `PARENT_APPROVED` and forwards to Hostel Warden / Gate Kiosk.
6. [ ] **Live Bus Stop ETA & WhatsApp Parent Bot Simulator:**
   - View **Transport** for live bus stop ETA.
   - Open the **WhatsApp Parent Bot Simulator**, enter registered mobile `9876543210`, and test commands: `1` (Attendance Summary), `2` (Fee Balance & UPI Link), `3` (Last Fee Receipt), `4` (Apply Leave).
   - **Expected:** Bot responds with live child data for each command.

---

## Flow 7: Librarian Login Flow (`LIBRARIAN`)

1. [ ] **Login:** Log in as `librarian.blr@skanda.edu.in` / `Password@123` -> lands on `/portal/librarian`.
2. [ ] **Catalog & Barcodes:** Add a new book with ISBN/barcode and copy count; search the catalog.
3. [ ] **Issue & Return Book:** Issue a book to `SKD-ADM-2026-001` (`student1`), then process a return (including an overdue return test).
4. [ ] **Overdue Fine Auto-Sync:** Click **Sync Overdue Fines** and verify the fine amount appears as a pending fee in the student's main **Fee Ledger** (and blocks **No-Dues Clearance** until paid).

---

## Flow 8: Transport Manager & Driver Login Flows (`TRANSPORT_MANAGER` / `DRIVER`)

1. [ ] **Transport Manager (`transport.blr@skanda.edu.in` / `Password@123` -> `/portal/transport`):**
   - View fleet vehicles, routes, and **Compliance Alerts** (insurance/fitness/permit expiry).
   - Add or inspect a route/stop and broadcast a **Bus Delay Alert** (`BUS_DELAY`).
   - **Expected:** Delay notification logs and triggers DLT SMS/WhatsApp dispatch.
2. [ ] **Driver (`driver.blr@skanda.edu.in` / `Password@123` -> `/portal/driver`):**
   - Select assigned route and click **Start Trip**.
   - Send/simulate smartphone GPS telemetry coordinates (`lat`, `lng`, `speed`).
   - **Expected:** Live bus ETA updates in Parent and Student Transport views; click **End Trip** when done.

---

## Flow 9: Hostel Warden Login Flow (`HOSTEL_WARDEN`)

1. [ ] **Login:** Log in as `warden.blr@skanda.edu.in` / `Password@123` -> lands on `/portal/warden`.
2. [ ] **Block / Room / Bed Grid:** View occupancy grid and allocate an available bed to a student.
3. [ ] **Mess Menu Publisher:** Update Breakfast / Lunch / Snacks / Dinner for a day of the week and save.
4. [ ] **Maintenance Tickets:** Create or resolve a room maintenance ticket (with optional repair cost).
5. [ ] **QR Out-Pass Final Approval:** Open the **Out-Pass Queue**, locate a `PARENT_APPROVED` pass (from Flow 6), and click **Warden Approve**.
   - **Expected:** Cryptographic QR payload is generated and ready for Gate Kiosk scanning.

---

## Flow 10: Security Guard Kiosk Flow (`SECURITY_GUARD` → `/kiosk/gate`)

1. [ ] **Login / Open Kiosk:** Log in as `guard.blr@skanda.edu.in` / `Password@123` (auto-routes to `/kiosk/gate`).
2. [ ] **OTP Visitor Check-In:**
   - Enter Visitor Name, 10-digit Mobile, Purpose, and Host Student Admission No. Click **Send Visitor OTP**.
   - Retrieve dev OTP from server log/preview, enter it, and click **Verify & Check In**.
   - **Expected:** Visitor appears in the active **Checked-In Visitors** list with timestamp; click **Check Out** upon departure.
3. [ ] **Early Pickup & Hostel Out-Pass QR Scan:**
   - Paste/scan the approved Gate Pass QR token (from Flow 9) into the **QR Gate Scanner** and click **Verify & Scan**.
   - **Expected:** First scan records `exitScannedAt` (**Exit Approved**); second scan on return records `entryScannedAt` (**Entry Logged**).

---

## Flow 11: Accountant, Exam Controller, Lab Assistant & Placement Officer Flows

1. [ ] **Accountant (`accountant.blr@skanda.edu.in` / `Password@123` -> `/portal/accountant`):**
   - Review Fee Ledger, Cheque clearing status, Bank Reconciliation, and **Digital No-Dues Clearance** (`GET /api/no-dues/:studentId`).
2. [ ] **Lab Assistant (`lab.blr@skanda.edu.in` / `Password@123` -> `/portal/lab`):**
   - Inspect QR-tagged lab equipment, low-stock/expiry alerts, issue/return equipment (testing damage fine sync to Fee Ledger), and toggle Lab No-Dues clearance.
3. [ ] **Digital No-Dues Clearance Gate (Accounts + Library + Hostel + Labs):**
   - With a pending fee, unreturned library book, active hostel due, or uncleared lab item, attempt to generate a **Transfer Certificate (TC)** or final **Hall Ticket**.
   - **Expected:** Blocked until all **4 departments** (Accounts, Library, Hostel, Labs) show `CLEARED`. Clear all 4 and re-test -> TC / Hall Ticket generates successfully.
4. [ ] **Placement Officer (`placement.blr@skanda.edu.in` / `Password@123` -> `/portal/placement`):**
   - Create a College **Placement Drive** (company, role, CTC, CGPA/eligibility criteria), verify student applications, and verify **Alumni Directory** records.

---

## QA Sign-Off

| Flow | Tester Name | Date | Status (Pass / Fail) | Notes |
|---|---|---|---|---|
| 1. Public & 9-Step Admissions | | | [ ] Pass / [ ] Fail | |
| 2. Super Admin (`SUPER_ADMIN`) | | | [ ] Pass / [ ] Fail | |
| 3. Branch Admin (`ADMIN`) | | | [ ] Pass / [ ] Fail | |
| 4. Teacher (`TEACHER`) | | | [ ] Pass / [ ] Fail | |
| 5. Student (`STUDENT`) | | | [ ] Pass / [ ] Fail | |
| 6. Parent (`PARENT`) & Bot | | | [ ] Pass / [ ] Fail | |
| 7. Librarian (`LIBRARIAN`) | | | [ ] Pass / [ ] Fail | |
| 8. Transport & Driver | | | [ ] Pass / [ ] Fail | |
| 9. Hostel Warden | | | [ ] Pass / [ ] Fail | |
| 10. Security Guard (`/kiosk/gate`) | | | [ ] Pass / [ ] Fail | |
| 11. Accountant, Lab, No-Dues & Placement | | | [ ] Pass / [ ] Fail | |
