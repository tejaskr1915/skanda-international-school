# Skanda International School — Multi-Branch School & College Management Platform

A full-stack, multi-branch **School (Nursery–Grade 12)** and **College (PU / UG / PG)** ERP platform featuring a Public Website, 8-Step Online Admissions Portal with WhatsApp OTP verification, Role-Based Portals (**Super Admin**, **Branch Admin & Scoped Sub-Admins**, **Teacher**, **Student**, **Parent**), **Gate Kiosk**, and an automated **Green API WhatsApp Parent Bot**.

---

## 1. Project Overview & Tech Stack

| Layer | Technology | Default Local URL |
| :--- | :--- | :--- |
| **Frontend** | Expo (React Native Web) + TypeScript | `http://localhost:8081` |
| **Backend** | Node.js + Express.js (`server/src/server.js`) | `http://localhost:5000` |
| **Database** | MySQL 8.0+ with Prisma ORM (`server/prisma/schema.prisma`) | `localhost:3306` |
| **WhatsApp / OTP Gateway** | Green API (`GREEN_API_BASE_URL`) | — |
| **Auth & Multi-Tenancy** | Centralized JWT (`Authorization: Bearer <token>`) with frontend-managed 30-minute auto-refresh and strict per-branch isolation (`x-branch-id`) | — |

---

## 2. Prerequisites

- **Node.js** (v18 or v20 LTS) & **npm**
- **MySQL Server** (v8.0+) running locally or remotely
- **Git**

---

## 3. Fresh Installation Steps

### 3.1 Clone the Repository

```bash
git clone <repo-url>
cd <project-folder>
```

### 3.2 Install Frontend Dependencies (Root Folder)

```bash
npm install
```

### 3.3 Install Backend Dependencies (`server/` Folder)

```bash
cd server && npm install && cd ..
```

*(Windows PowerShell alternative if chaining fails: `cd server; npm install; cd ..`)*

---

## 4. Environment (`.env`) & MySQL Database Configuration

### 4.1 Create `.env` Files from Examples

**Bash / macOS / Linux / Git Bash:**
```bash
cp .env.example .env
cp server/.env.example server/.env
```

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
Copy-Item server\.env.example server\.env
```

### 4.2 Root `.env` Variables

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `EXPO_PUBLIC_API_URL` | `"http://localhost:5000/api"` | Backend REST API base URL used by `app/services/apiClient.ts` |

### 4.3 Backend `server/.env` Variables

1. **Server & Security**
   - `PORT=5000` — Express server port
   - `NODE_ENV=development` — Environment mode
   - `JWT_SECRET="skanda_super_secret_jwt_key_change_me"` — Secret key for signing portal & setup JWTs
   - `JWT_EXPIRES_IN="35m"` — Token lifetime (paired with the frontend 30-minute auto-refresh scheduler)

2. **MySQL Database Credentials** *(Edit these to match your local/remote MySQL server)*
   - `DB_HOST="localhost"`
   - `DB_PORT="3306"`
   - `DB_USER="root"`
   - `DB_PASSWORD="your_mysql_password"`
   - `DB_NAME="skanda_erp"`
   - `DATABASE_URL="mysql://root:your_mysql_password@localhost:3306/skanda_erp"`
   > **Note:** URL-encode special characters in `DATABASE_URL` passwords (for example, encode `@` as `%40`, `#` as `%23`). `server/src/index.js` also safely constructs `DATABASE_URL` from `DB_HOST` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` if needed.

3. **Green API WhatsApp Gateway**
   - `GREEN_API_BASE_URL="https://7107.api.greenapi.com"`
   - `GREEN_API_INSTANCE_ID="your_instance_id"`
   - `GREEN_API_TOKEN="your_green_api_token"`
   - `GREEN_API_GROUP_ID="120363431161462801@g.us"`

### 4.4 Create the MySQL Database

Open MySQL CLI or MySQL Workbench and run:

```sql
CREATE DATABASE skanda_erp CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 4.5 Generate Prisma Client & Push Schema to MySQL

```bash
cd server
npx prisma generate
npx prisma db push
cd ..
```

---

## 5. Create System Console Credentials in Terminal (Required Before First Login)

System Console credentials are stored **hashed in MySQL** (`SystemSetupCredential` / `system_setup_credentials`). **No hardcoded fallback passwords are used.**

Run the interactive CLI inside `server/`:

```bash
cd server
npm run setup:credentials
```

*(Alias: `npm run setup:super-admin` — both run `node scripts/createSetupCredentials.js`.)*

The CLI prompts interactively for:
1. **Setup Username** (minimum 3 characters)
2. **Setup Password** (masked input, minimum 8 characters)
3. **Confirm Setup Password**

These credentials unlock `/setup-super-admin` (`http://localhost:8081/setup-super-admin`).

> **Note:** `npm run setup:credentials` is a one-time setup guard. If credentials already exist in MySQL, re-running it will block with a warning instead of overwriting. To replace existing credentials, delete them first:
> ```bash
> cd server
> npm run setup:credentials:delete
> npm run setup:credentials
> ```

---

## 6. Running the Application (Development)

Open two terminals in the project root:

**Terminal 1 — Backend Server (`http://localhost:5000`):**
```bash
cd server
npm run dev
```

**Terminal 2 — Frontend Web App (`http://localhost:8081`):**
```bash
npm run web
```
*(Uses `--offline` to bypass Expo's remote dependency version check on restricted/IPv6 networks. Use `npm run web:clear` to reset the Metro cache, or `npm run dev` from the project root to run both backend and frontend together.)*

- **Backend Health Check**: `http://localhost:5000/api/health`
- **Frontend Portal & Public Website**: `http://localhost:8081`

---

## 7. Steps to Rerun After Pulling a New Build (`git pull`)

Follow this checklist every time you pull new code:

1. **Stop Running Backend & Frontend Servers First** (`Ctrl + C` in both terminals).
   - **Windows PowerShell tip** (prevents `EPERM: operation not permitted` file-lock errors on `query_engine-windows.dll.node` when regenerating Prisma):
     ```powershell
     taskkill /F /IM node.exe
     ```
2. **Pull Latest Code:**
   ```bash
   git pull origin <branch-name>
   ```
3. **Sync New Dependencies (Root & Server):**
   ```bash
   npm install
   cd server && npm install && cd ..
   ```
4. **Check `.env` Updates:** Compare `.env.example` and `server/.env.example` against your local `.env` and `server/.env` files and add any newly introduced keys.
5. **Sync Prisma Schema & Regenerate Client:**
   ```bash
   cd server
   npx prisma generate
   npx prisma db push
   cd ..
   ```
   - **Windows recovery** if `EPERM` still occurs during `npx prisma generate`:
     ```powershell
     Remove-Item -Recurse -Force .\node_modules\.prisma -ErrorAction SilentlyContinue
     npx prisma generate
     ```
6. **Re-run Terminal Setup** *(only if the database was reset or `SystemSetupCredential` has not been initialized yet)*:
   ```bash
   cd server && npm run setup:credentials
   ```
7. **Restart Servers with Clean Frontend Cache:**
   - **Backend:** `cd server && npm run dev`
   - **Frontend** *(clears Metro cache after major pulls or API export changes)*:
     ```bash
     npx expo start --web -c
     ```

---

## 8. Complete End-to-End Application Flow (Step-by-Step User Journey)

### Step 1 — Terminal Setup Credentials
Run `cd server && npm run setup:credentials` to store the System Console username and bcrypt-hashed password in MySQL (`system_setup_credentials`).

### Step 2 — Create Super Admin Account (`/setup-super-admin`)
1. Open `http://localhost:8081/setup-super-admin` and unlock the **Skanda System Console** using the terminal credentials created in Step 1.
2. Fill out **1. Create Super Admin Account** (`Full Name *`, `Official Email *`, `10-Digit Phone *`, `Password *`, `Confirm Password *`).
3. Once created, the status pill changes to **Active** and the profile displays in read-only mode (click **Edit** to update details or reset password).

### Step 3 — Super Admin Login (`/login?tab=admin`)
Click **Go to Portal Login →** (which opens `/login?tab=admin` with the **Admin** tab pre-selected) and sign in with your Super Admin credentials.

### Step 4 — Create the Main Branch and Its Sub Branches (`/super-admin/branches`)
1. Create the single **MAIN** branch first. It uses the same 3-step campus setup wizard as any other branch, so configure its institution type (`School (K-12)`, `PU College`, `Degree College`, or `Multi-Level Campus`), location, boards, grades/programmes, fees, operations, and optional Branch Admin.
2. The Branches page shows the MAIN branch first, with its sub-branch count and names visible on the card. Open the MAIN branch to see its SUB branches.
3. Use **+ Create Sub Branch** from the MAIN branch page to add a campus under it. The SUB branch uses the same wizard and is assigned to that MAIN branch as its parent.
4. **Step 1 of 3 — Basic Details, Boards & Classes:** Enter Campus Identity, Institution Type, Location & Contact (`Branch Email *`, 10-digit Phone, 6-digit Pincode), 12-Hour IST Campus Timings, Academic Year, Admission Status (`Open` / `Closed`), select predefined Boards (`CBSE`, `KSE`, `ICSE`, `IB`, `IGCSE`, `PU Board`, `VTU`, `Autonomous`, `UGC`) with individual mandatory **Licence / Affiliation Numbers** per board, and select Classes / Grades / Programmes (filtered dynamically by Institution Type) → click **Save & Next →**.
5. **Step 2 of 3 — Grades, Fees & Bell Schedule:** Configure Grade-by-Grade Sections, Max Intake, Medium & Fee Structure (with Bulk Defaults), Working Days / Terms, and 12-Hour IST Bell Schedule Periods → click **Save & Next →**.
6. **Step 3 of 3 — Operational & Portal Setup:** Configure Operational & Billing Defaults (receipt prefix, late-fee rule, installment schedule, attendance mode, grading scale, WhatsApp tag) and optionally provision a Branch Admin → click **Save & Complete Setup**.
7. Clicking a SUB branch opens its **Read-Only Branch Overview** (showing boards/licences, grades/fees, IST bell schedule, and assigned Branch Admin/staff accounts); all edits happen inside **Edit Branch**.

### Step 5 — Provision Branch Admin & Scoped Sub-Admins (`/super-admin/admins`)
1. Select the target **Assigned Campus Branch**, assign a role (`ADMIN`, `ACCOUNTANT`, `ADMISSION_OFFICER`, `EXAM_CONTROLLER`, `LIBRARIAN`, `TRANSPORT_MANAGER`, `HOSTEL_WARDEN`, `LAB_ASSISTANT`, `SECURITY_GUARD`, `DRIVER`, `PLACEMENT_OFFICER`), review or customize **Granular Module CRUD Permissions**, and click **Provision Account**.
2. Every branch staff account is strictly scoped to its assigned `branchId` on the backend.

### Step 6 — Branch Admin Portal Setup & Daily Operations (`/branch-admin` / `/admin/*`)
1. Branch Admin logs in via `/login` or the Public Website **Login** popup; on first login, they can set a permanent password or click **Skip for Now** to enter their dashboard immediately.
2. **Configure Campus Foundations:** Save **Branch Settings**, configure **Academic Setup** (sessions, subjects, grading scale, holidays), add **Teachers & Staff** (designating Class Teachers), and build conflict-checked **Timetables**.
3. **Enroll Students (Two Paths):**
   - **Online Admissions Path:** Applicants visit the Public Website (`/`) → **Apply Now** → verify mobile via WhatsApp OTP (`/apply/verify`) → complete the **8-Step Online Admission Form** → Branch Admin reviews/shortlists/accepts under **Admissions** and clicks **Convert to Student** (provisioning linked `STUDENT` and `PARENT` portal logins).
   - **Direct Enrollment Path:** Branch Admin clicks **+ Enroll Student** under **Students** to enroll and provision Student/Parent portal credentials directly.
4. **Run Daily Campus Modules:** **Attendance** (with audited overrides), **Fees & Invoices** (UPI links), **Exams & Marks** (`DRAFT`/`PUBLISHED`), **Notices** (with WhatsApp Group Broadcast), **Leave Approvals** (with substitute tracking), **Library**, **Transport**, **Hostel**, **Gate & Visitors** + **Gate Kiosk** (`/kiosk/gate`), **PTM**, **Alumni & Placements**, **Reports** (CSV/Excel exports), and **Digital No-Dues Clearance & TC Issuance**.

### Step 7 — Teacher Portal Flow (`/teacher/*`)
Teachers log in via the **Teacher** tab to view their timetable, mark daily/period attendance, create & grade homework/assignments, publish grade-scoped study materials, generate question papers, enter exam marks, manage labs, and message students/parents.

### Step 8 — Student & Parent Portals + WhatsApp Parent Bot (`/student/*` & `/parent/*`)
Students and Parents log in via the **Student / Parent** tab (from `/login` or the Public Website **Login** popup). Parents with multiple enrolled children can switch profiles from the top bar. Users can view **Dashboard**, **Attendance**, **Timetable**, **Homework**, **Exams & Results**, **Fees**, **Study Material**, **Notices**, **Leave**, **Messages**, **PTM**, **Library**, **Transport**, **Hostel**, **Labs**, **Activities**, **Documents**, **Placements**, and **Profile** — or interact with the automated Green API WhatsApp Parent Bot (`HI` menu).

---

## 9. Quick Troubleshooting

- **Windows Prisma `EPERM` lock error during `npx prisma generate`:**
  Stop all Node processes (`taskkill /F /IM node.exe`), delete `server/node_modules/.prisma`, and re-run `npx prisma generate`.
- **System Console locked / credentials not initialized (`503`):**
  Run `cd server && npm run setup:credentials` to create your Setup Username and Password in MySQL.
- **Stale frontend bundle, offline `TypeError: fetch failed`, or missing API export error:**
  `npm run web` passes `--offline` to skip Expo's remote dependency-version fetch (`validateDependenciesVersionsAsync`). To clear a stale Metro cache, run `npm run web:clear` (`expo start --web --offline -c`).
- **`.env` separation & changes not taking effect:**
  Keep only `EXPO_PUBLIC_*` variables in the root `.env` file, and keep `PORT`, `DATABASE_URL`, `JWT_SECRET`, and `GREEN_API_*` strictly inside `server/.env` so Expo does not export backend secrets or conflict on port `5000`. Restart the Express backend (`Ctrl + C`, then `cd server && npm run dev`) after editing `server/.env`.
