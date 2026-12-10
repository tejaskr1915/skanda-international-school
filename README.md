# Skanda International School — Multi-Branch School & College ERP Platform

Full-stack multi-branch School (Nursery–Grade 12) & College (UG/PG) management platform built with **Expo / React Native Web**, **Node.js / Express**, **MySQL 8.0**, **Prisma ORM**, and **Green API WhatsApp Gateway**.

---

## Prerequisites

- **Node.js**: v18 LTS or v20 LTS (`node -v`)
- **MySQL Server**: v8.0+ (`mysql --version`)
- **Git**: (`git --version`)

---

## Step 1 — Clone & Install Dependencies

```bash
git clone <your-repository-url>
cd "skanda international school"

# Install root frontend dependencies
npm install

# Install backend server dependencies
cd server
npm install
cd ..
```

---

## Step 2 — Configure `.env` Files

Copy the example environment files for both the root frontend and the `server/` backend:

```bash
# Root frontend .env
cp .env.example .env

# Backend server .env
cp server/.env.example server/.env
```

*(On Windows PowerShell, use `copy .env.example .env` and `copy server\.env.example server\.env`.)*

### Edit `server/.env`

Open `server/.env` and update **Section 2 (MySQL Database Credentials)** and **Section 3 (Green API WhatsApp Gateway)**:

- **MySQL Database Credentials**:
  - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
  - `DATABASE_URL="mysql://USER:PASSWORD@HOST:PORT/DB_NAME"` *(URL-encode `@` as `%40` if your password contains `@`)*
- **Green API WhatsApp Gateway**:
  - `GREEN_API_BASE_URL` (e.g. `https://7107.api.greenapi.com`)
  - `GREEN_API_INSTANCE_ID`
  - `GREEN_API_TOKEN`
  - `GREEN_API_GROUP_ID`
- **System Bootstrap Console**:
  - `SETUP_MASTER_USER` and `SETUP_MASTER_PASS`

### Edit Root `.env`

Ensure `EXPO_PUBLIC_API_URL` points to your running backend API:

```env
EXPO_PUBLIC_API_URL="http://localhost:5000/api"
```

---

## Step 3 — Create MySQL Database & Sync Prisma

Create the database in MySQL:

```sql
CREATE DATABASE skanda_erp;
```

Then generate the Prisma client and push the schema to MySQL:

```bash
cd server
npx prisma generate
npx prisma db push
cd ..
```

---

## Step 4 — Run the Application

Start the **Backend Server** (port `5000`):

```bash
cd server
npm run dev
```

In a second terminal, start the **Frontend Web App** (port `8081`):

```bash
npx expo start --web
```

- **Backend Health Check**: `http://localhost:5000/api/health`
- **Frontend Portal**: `http://localhost:8081`

---

## Step 5 — Initial Super Admin & Demo Data Setup

1. Create your **System Console** master credentials in MySQL by running the interactive CLI inside `server/`:

```bash
cd server
npm run setup:credentials
```

*(Alias: `npm run setup:super-admin` — prompts for a Setup Username and masked Setup Password + confirmation, hashes with bcrypt, and saves to `system_setup_credentials`.)*

2. Open **`http://localhost:8081/setup-super-admin`** in your browser and unlock the System Console with the credentials you just created.
3. Create your primary **Super Admin** account.
4. *(Optional)* Use the **Dependency-Safe Dummy Data Seeder** on the same console to populate sample branches, students, and records, or click **Go to Portal Login ->** (`/login?tab=admin`) to sign in.
