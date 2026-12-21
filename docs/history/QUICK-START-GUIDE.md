# TarabayMais - Quick Start Guide for PA-ISD

> **Get the system running in 30 minutes**  
> **Provincial Government of Cagayan - Digital Innovation Challenge 2026**

---

## 🎯 Goal

This guide will help you quickly set up and test TarabayMais on your local machine. For detailed information, refer to `TURNOVER-README.md` and `TECHNICAL-OVERVIEW.md`.

---

## ⏱️ Quick Setup (30 minutes)

### Step 1: Verify Prerequisites (5 minutes)

**Check installed software:**

```bash
# Check Node.js (must be 20 or higher)
node --version
# Expected: v20.x.x or v22.x.x

# Check npm
npm --version
# Expected: v10.x.x or higher

# Check PostgreSQL (optional for Supabase users)
psql --version
# Expected: psql (PostgreSQL) 15.x or higher

# Check Git
git --version
```

**If anything is missing:**
- **Node.js:** Download from [nodejs.org](https://nodejs.org/) (use LTS version)
- **PostgreSQL:** Download from [postgresql.org](https://www.postgresql.org/download/) OR use Supabase (cloud-hosted)
- **Git:** Download from [git-scm.com](https://git-scm.com/)

---

### Step 2: Extract and Setup Project (5 minutes)

**Extract the source code:**
```bash
# If you received a ZIP file
unzip TarabayMais-Source.zip
cd TarabayMais

# If you received a Git repository
cd TarabayMais
```

**Install dependencies:**
```bash
# Backend
cd backend
npm install
# Wait for packages to download (2-3 minutes)

# Frontend (open new terminal)
cd frontend
npm install
# Wait for packages to download (2-3 minutes)
```

---

### Step 3: Configure Environment Variables (10 minutes)

#### Backend Configuration

```bash
cd backend
cp .env.example .env
```

**Edit `backend/.env` with your text editor:**

```bash
# REQUIRED: Database connection
DATABASE_URL="postgresql://postgres:your-password@localhost:5432/tarabay-mais-db?schema=public"
# Replace 'your-password' with your PostgreSQL password
# OR use Supabase URL provided by the team

# REQUIRED: Firebase credentials (get from team)
FIREBASE_PROJECT_ID=tarabay-mais-project
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@tarabay-mais-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY_HERE\n-----END PRIVATE KEY-----\n"
# Note: Keep the private key on one line with \n for newlines

# REQUIRED: Supabase storage
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# REQUIRED: Gemini AI
GEMINI_API_KEY=your-gemini-api-key
GEMINI_API_KEY_RAG=your-gemini-rag-key

# OPTIONAL: Redis (for better performance)
CACHE_ENABLED=false
# REDIS_URL="redis://localhost:6379"

# OPTIONAL: CORS (add your frontend URL)
CLIENT_ORIGINS=http://localhost:5173
```

**Where to get credentials:**
- Firebase, Supabase, Gemini credentials should be in the encrypted package from the team
- Contact team lead if credentials are missing

#### Frontend Configuration

```bash
cd frontend
cp .env .env.local  # or create .env.local if .env doesn't exist
```

**Edit `frontend/.env.local`:**

```bash
# Firebase Web App Configuration (get from team)
VITE_FIREBASE_API_KEY=AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
VITE_FIREBASE_AUTH_DOMAIN=tarabay-mais-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=tarabay-mais-project
VITE_FIREBASE_STORAGE_BUCKET=tarabay-mais-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789012
VITE_FIREBASE_APP_ID=1:123456789012:web:abcdef123456
VITE_FIREBASE_VAPID_KEY=BPM7XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX

# Backend API URL
VITE_API_BASE_URL=http://localhost:3000/api/v1
```

---

### Step 4: Setup Database (5 minutes)

**Option A: If using local PostgreSQL**

```bash
# Create database
psql -U postgres -c "CREATE DATABASE \"tarabay-mais-db\";"

# Enable pgvector extension
psql -U postgres -d tarabay-mais-db -c "CREATE EXTENSION vector;"

# Verify extension
psql -U postgres -d tarabay-mais-db -c "SELECT * FROM pg_extension WHERE extname = 'vector';"
```

**Option B: If using Supabase**

1. The database should already be created
2. Enable pgvector: Supabase Dashboard → Database → Extensions → Search "vector" → Enable
3. Update `DATABASE_URL` in `backend/.env` with Supabase connection string

**Run database migrations:**

```bash
cd backend

# Windows PowerShell
npm run db:baseline:win
npm run db:migrate:deploy

# Linux/Mac
npm run db:baseline
npm run db:migrate:deploy
```

**Expected output:**
```
✔ Database migrations applied successfully
✔ All migrations are up to date
```

---

### Step 5: Start the Application (3 minutes)

**Terminal 1 - Start Backend:**
```bash
cd backend
npm run dev
```

**Expected output:**
```
[server] Server listening on port 3000
[server] Database connected
```

**Terminal 2 - Start Frontend:**
```bash
cd frontend
npm run dev
```

**Expected output:**
```
  VITE v7.x.x  ready in 500 ms

  ➜  Local:   http://localhost:5173/
  ➜  press h + enter to show help
```

---

### Step 6: Verify Installation (2 minutes)

**Test 1: Backend Health Check**

Open browser or use curl:
```bash
curl http://localhost:3000/api/health
```

**Expected response:**
```json
{"status":"ok","timestamp":"2027-02-17T10:30:00.000Z"}
```

✅ If you see this, backend is working!

**Test 2: Frontend Loading**

1. Open browser: `http://localhost:5173`
2. You should see the TarabayMais login page
3. Interface should be in Filipino language

✅ If you see the login page, frontend is working!

**Test 3: Database Connection**

```bash
cd backend
npx prisma studio
```

A browser window should open at `http://localhost:5555` showing your database tables.

✅ If Prisma Studio opens with tables visible, database is working!

---

## 🧪 Quick Feature Test (10 minutes)

### Test 1: User Authentication

1. Open `http://localhost:5173`
2. Click **"Mag-sign Up"** (Sign Up)
3. Enter a test phone number (use Philippine format: `+639171234567`)
4. **Note:** Firebase SMS will only work if properly configured. Contact team if OTP doesn't arrive.
5. Enter OTP code from SMS
6. Complete farmer profile:
   - First Name: Juan
   - Last Name: Dela Cruz
   - RSBSA Number: 02-04-01-001 (optional)
7. Create farm:
   - Farm Name: Test Farm
   - Municipality: Tuguegarao
   - Barangay: Caggay
   - Area: 2.5 hectares
   - Use map to set GPS coordinates

✅ **Success:** You reach the farmer dashboard

### Test 2: Plant Health Scanner

1. From dashboard, click **"Suriin ang Pananim"** (Check Plant)
2. Upload a corn leaf photo (use test images if available)
   - Test images should be in `/picture-test` directory
   - Try: `picture-test/accuracy/Common Rust/Common Rust.avif`
3. Wait for AI analysis (5-10 seconds)
4. You should see:
   - Disease/pest identification
   - Confidence score
   - Severity level
   - Recommended actions

✅ **Success:** AI diagnosis appears with Filipino text

### Test 3: AI Chat Assistant

1. From dashboard, click **"Magtanong kay Maisy"** (Ask Maisy)
2. Type a question (Filipino or English):
   - Example: "Paano alagaan ang mais sa tag-ulan?" (How to care for corn in rainy season?)
3. Wait for response (5-10 seconds)
4. You should see:
   - AI response in Filipino
   - Citations with source documents
   - "Personalized to your farm" badge (if farm context used)

✅ **Success:** Chat responds with grounded answer and citations

### Test 4: Offline Sync (Optional)

1. From dashboard, go to **"Mga Obserbasyon"** (Observations)
2. Turn off your internet connection (WiFi or disable network)
3. Create new observation:
   - Title: Test offline observation
   - Description: Testing offline functionality
   - Severity: Low
   - Click Save
4. You should see: "Saved locally. Will sync when online."
5. Turn internet back on
6. Observation should automatically sync to server

✅ **Success:** Observation syncs and gets a server ID

---

## ❌ Troubleshooting Common Issues

### Backend won't start

**Error:** `Cannot find module '@prisma/client'`
```bash
cd backend
npx prisma generate
npm run dev
```

**Error:** `Connection refused` (database)
- Check PostgreSQL is running: `pg_isready`
- Verify `DATABASE_URL` in `.env` is correct
- For Supabase: Check project is not paused

**Error:** `Firebase Admin SDK initialization failed`
- Verify `FIREBASE_PRIVATE_KEY` has literal `\n` (not actual newlines)
- Check `FIREBASE_PROJECT_ID` matches your Firebase project
- Ensure Firebase service account has correct permissions

### Frontend won't build/start

**Error:** `Module not found`
```bash
cd frontend
rm -rf node_modules .vite
npm install
npm run dev
```

**Error:** `Firebase configuration invalid`
- Check all `VITE_FIREBASE_*` variables in `.env.local`
- Ensure no missing values
- Verify Firebase project settings match

### AI features not working

**Error:** `API key invalid` (Gemini)
- Test API key: `curl https://generativelanguage.googleapis.com/v1/models?key=YOUR_KEY`
- Check key is correctly copied (no extra spaces)
- Verify project has Gemini API enabled in Google Cloud Console

**Error:** `Quota exceeded` (Gemini)
- Use fallback API key: Set `GEMINI_API_KEY_FALLBACK` in `.env`
- Wait for quota reset (daily limits)
- Contact team for additional API keys

### Database migration fails

**Error:** `Extension "vector" not found`
```sql
-- Connect to database
psql -U postgres -d tarabay-mais-db

-- Enable extension
CREATE EXTENSION vector;

-- Verify
SELECT * FROM pg_extension WHERE extname = 'vector';
```

**Error:** `Migration already applied`
```bash
cd backend
npm run db:baseline  # or db:baseline:win on Windows
npm run db:migrate:deploy
```

---

## 📞 Get Help

### Documentation

- **Installation Details:** `TURNOVER-README.md`
- **System Architecture:** `TECHNICAL-OVERVIEW.md`
- **Database Setup:** `DATABASE-SETUP.md`
- **API Reference:** `FRONTEND_INTEGRATION_GUIDE.md`

### Team Contacts

**If you encounter issues during setup:**

- **Team Lead:** [Name] - [Email] - [Phone]
- **Backend Developer:** [Name] - [Email]
- **Available:** [Specify hours/timezone]

**Before contacting:**
1. Check error messages carefully
2. Try troubleshooting steps above
3. Have error logs ready to share

---

## ✅ Setup Complete!

If all tests passed, you're ready to explore the full system.

**Next Steps:**

1. **Review Documentation:**
   - Read `TECHNICAL-OVERVIEW.md` for architecture details
   - Review `FRONTEND_INTEGRATION_GUIDE.md` for API usage
   - Check `DATABASE-SETUP.md` for database management

2. **Schedule Knowledge Transfer:**
   - Contact team to schedule training sessions
   - Recommended: 4 sessions × 2 hours each
   - See `TURNOVER-CHECKLIST.md` for session outlines

3. **Plan Deployment:**
   - Review deployment section in `TURNOVER-README.md`
   - Set up production Firebase, Supabase, Gemini accounts
   - Configure Vercel or preferred hosting platform

4. **Test Thoroughly:**
   - Create multiple test farmer accounts
   - Test all features with real data
   - Try edge cases and error scenarios

---

## 🎉 Congratulations!

You've successfully set up TarabayMais locally. The system is now ready for continued development and deployment.

**System Capabilities:**
- ✅ Farmer registration and authentication
- ✅ Farm and crop cycle management
- ✅ AI-powered plant health scanning
- ✅ RAG-based farming chat assistant
- ✅ Offline-first observation logging
- ✅ Expert case escalation
- ✅ Disaster reporting
- ✅ Municipal dashboard and analytics

**Happy farming! 🌾**

---

**Guide Version:** 1.0  
**Last Updated:** February 2027  
**Estimated Setup Time:** 30 minutes  
**Difficulty Level:** Intermediate
