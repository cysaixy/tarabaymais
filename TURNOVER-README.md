# TarabayMais - System Installation & Setup Guide

> **Provincial Government of Cagayan - Digital Innovation Challenge 2026**  
> **System Turnover Documentation**

## Table of Contents
1. [System Overview](#system-overview)
2. [Prerequisites](#prerequisites)
3. [Installation Steps](#installation-steps)
4. [Environment Configuration](#environment-configuration)
5. [Database Setup](#database-setup)
6. [Running the Application](#running-the-application)
7. [Testing & Verification](#testing--verification)
8. [Deployment Notes](#deployment-notes)
9. [Troubleshooting](#troubleshooting)

---

## System Overview

**TarabayMais** is an AI-powered agricultural assistant system designed for corn farmers in Cagayan Valley (Region II). The system provides:

- 📱 **Mobile-First Progressive Web App** (PWA) for farmers
- 🤖 **AI-Powered Plant Health Scanner** using Gemini Vision AI
- 💬 **RAG-Based Farming Assistant** grounded in DA Region II guidelines
- 📊 **Municipal Dashboard** for Agricultural Officers and Technicians
- 🔄 **Offline-First Architecture** with automatic sync
- 🌾 **Crop Cycle Management** and activity tracking
- 🚨 **Expert Case Escalation** and disaster reporting
- 📈 **Analytics & Reporting** with Excel/CSV exports

### Technology Stack

**Frontend:**
- React 19 + TypeScript
- Vite 7 (build tool)
- Tailwind CSS v4
- React Router v7
- Firebase Auth (client SDK)
- Leaflet (maps)
- Recharts (analytics)
- Axios (HTTP client)

**Backend:**
- Node.js 20+ with Express 5
- TypeScript
- PostgreSQL 15+ with pgvector extension
- Prisma ORM 7.x
- Firebase Admin SDK (auth verification)
- Google Gemini AI (vision & chat)
- Supabase Storage (photos)
- Redis (optional caching)

**Infrastructure:**
- Firebase Authentication
- Supabase (storage & database hosting)
- Vercel (optional deployment platform)

---

## Prerequisites

Before installation, ensure you have:

### Required Software
- **Node.js** v20.x or higher ([download](https://nodejs.org/))
- **npm** v10+ (comes with Node.js)
- **PostgreSQL** 15+ with **pgvector extension** ([install guide](https://github.com/pgvector/pgvector#installation))
- **Git** (for version control)

### Optional Software
- **Redis** 6+ (for caching, improves performance)
- **Docker** (alternative deployment option)

### Required Accounts & API Keys

1. **Firebase Project** ([console.firebase.google.com](https://console.firebase.google.com))
   - Enable Authentication (Phone Auth)
   - Create a service account (download JSON)
   - Get Web App config credentials

2. **Supabase Project** ([supabase.com](https://supabase.com))
   - PostgreSQL database with pgvector
   - Storage buckets: `observation-photos`, `knowledge-documents`
   - Service role key

3. **Google Cloud / Gemini AI** ([aistudio.google.com](https://aistudio.google.com))
   - Gemini API keys (minimum 2 recommended for redundancy)
   - API access to: Gemini 3.6/3.8 Flash, text-embedding-004

---

## Installation Steps

### 1. Clone the Repository

```bash
git clone <repository-url>
cd TarabayMais
```

### 2. Install Backend Dependencies

```bash
cd backend
npm install
```

### 3. Install Frontend Dependencies

```bash
cd ../frontend
npm install
```

---

## Environment Configuration

### Backend Configuration

1. **Copy the example environment file:**
   ```bash
   cd backend
   cp .env.example .env
   ```

2. **Edit `.env` with your credentials:**

```bash
# Server
PORT=3000
NODE_ENV=development

# PostgreSQL Database (Supabase or local)
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public"

# Firebase Admin SDK
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY\n-----END PRIVATE KEY-----\n"

# Supabase Storage
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=observation-photos
SUPABASE_KNOWLEDGE_BUCKET=knowledge-documents

# Google Gemini AI
GEMINI_API_KEY=your-gemini-api-key
GEMINI_API_KEY_RAG=your-gemini-rag-key
GEMINI_MODEL=gemini-3.8-flash

# Redis (optional but recommended)
CACHE_ENABLED=true
REDIS_URL="redis://localhost:6379"

# CORS (add your frontend URL)
CLIENT_ORIGINS=http://localhost:5173,https://your-domain.vercel.app

# Rate Limits
AI_DAILY_SCAN_LIMIT=30
AI_DAILY_CHAT_LIMIT=60
```

### Frontend Configuration

1. **Copy the example environment file:**
   ```bash
   cd frontend
   cp .env .env.local
   ```

2. **Edit `.env.local` with your Firebase config:**

```bash
# Firebase Web App Configuration
VITE_FIREBASE_API_KEY=your-firebase-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abcdef
VITE_FIREBASE_VAPID_KEY=your-vapid-key

# Backend API URL
VITE_API_BASE_URL=http://localhost:3000/api/v1
```

---

## Database Setup

### 1. Create PostgreSQL Database

If using local PostgreSQL:
```bash
createdb tarabay-mais-db
```

If using Supabase, the database is already created.

### 2. Install pgvector Extension

Connect to your database and run:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### 3. Run Database Migrations

From the `backend` directory:
```bash
npm run db:baseline        # Linux/Mac
npm run db:baseline:win    # Windows
npm run db:migrate:deploy
```

This creates all tables and sets up the schema.

### 4. Verify Database

Check that all tables exist:
```bash
npx prisma studio
```

This opens a visual database browser at `http://localhost:5555`.

---

## Running the Application

### Development Mode

**Start Backend Server:**
```bash
cd backend
npm run dev
```
Server runs at `http://localhost:3000`

**Start Frontend Dev Server:**
```bash
cd frontend
npm run dev
```
App runs at `http://localhost:5173`

### Production Build

**Build Backend:**
```bash
cd backend
npm run build
npm start
```

**Build Frontend:**
```bash
cd frontend
npm run build
npm run preview    # Test production build locally
```

---

## Testing & Verification

### Backend Health Check

Visit: `http://localhost:3000/api/health`

Expected response:
```json
{ "status": "ok", "timestamp": "..." }
```

### Frontend Login Test

1. Open `http://localhost:5173`
2. Sign up with phone number
3. Verify Firebase SMS OTP
4. Complete farmer profile registration

### AI Features Test

1. **Plant Health Scanner:**
   - Navigate to "Suriin ang Pananim"
   - Upload/capture a corn leaf photo
   - Verify AI diagnosis appears

2. **RAG Chat Assistant:**
   - Navigate to "Magtanong kay Maisy"
   - Ask a farming question (e.g., "Paano alagaan ang mais?")
   - Verify grounded response with citations

3. **Offline Sync:**
   - Turn off network
   - Create an observation
   - Turn on network
   - Verify automatic sync

---

## Deployment Notes

### Supabase Deployment

1. Database is already on Supabase
2. Enable Connection Pooling (port 6543 for transaction mode)
3. Update `DATABASE_URL` in production `.env`

### Vercel Deployment

**Backend (API):**
```bash
cd backend
vercel --prod
```

**Frontend:**
```bash
cd frontend
vercel --prod
```

**Environment Variables:**
- Add all `.env` variables in Vercel dashboard
- Set `NODE_ENV=production`
- Update `CLIENT_ORIGINS` and `VITE_API_BASE_URL`

### Firebase Setup

1. **Enable Phone Authentication:**
   - Firebase Console → Authentication → Sign-in method
   - Enable "Phone" provider

2. **Create Service Account:**
   - Firebase Console → Project Settings → Service Accounts
   - Generate new private key → Download JSON
   - Extract `project_id`, `client_email`, `private_key` for `.env`

3. **Configure Web App:**
   - Firebase Console → Project Settings → General
   - Add Web App → Copy config values to frontend `.env.local`

4. **Cloud Messaging (Push Notifications):**
   - Firebase Console → Project Settings → Cloud Messaging
   - Generate Web Push certificate (VAPID key)

---

## Troubleshooting

### Database Connection Issues

**Error:** `Can't reach database server`
- Verify `DATABASE_URL` is correct
- Check PostgreSQL is running: `pg_isready`
- For Supabase: ensure IP is whitelisted

**Error:** `Extension "vector" not found`
- Install pgvector: `CREATE EXTENSION vector;`
- Supabase: enable in Dashboard → Database → Extensions

### Firebase Authentication Issues

**Error:** `Invalid Firebase credentials`
- Verify `FIREBASE_PRIVATE_KEY` has literal `\n` (not actual newlines)
- Ensure service account has correct permissions
- Check `FIREBASE_PROJECT_ID` matches your project

### Gemini API Issues

**Error:** `429 Quota exceeded`
- Configure `GEMINI_API_KEY_FALLBACK` with backup key
- Increase rate limits or add more API keys

**Error:** `Model not found`
- Update `GEMINI_MODEL` to available model (check AI Studio)
- Try fallback: `gemini-3.5-flash-lite`

### Build Errors

**TypeScript errors:**
```bash
# Regenerate Prisma client
cd backend
npx prisma generate

# Clear build cache
rm -rf dist node_modules
npm install
npm run build
```

**Frontend build errors:**
```bash
cd frontend
rm -rf dist node_modules .vite
npm install
npm run build
```

---

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                     Farmer Mobile App                        │
│            (React PWA + Offline-First + PWA)                 │
└────────────┬───────────────────────────┬────────────────────┘
             │                           │
             ├───────────────────────────┤
             │   Firebase Auth (Phone)   │
             └───────────────────────────┘
                         │
                         ▼
            ┌────────────────────────────┐
            │   Express Backend API      │
            │   (Node.js + TypeScript)   │
            └─┬──────────┬───────────┬──┘
              │          │           │
    ┌─────────▼────┐  ┌─▼─────┐  ┌─▼────────────┐
    │ PostgreSQL + │  │ Redis │  │ Gemini AI    │
    │   pgvector   │  │ Cache │  │ Vision + RAG │
    └──────────────┘  └───────┘  └──────────────┘
              │
    ┌─────────▼─────────────┐
    │  Supabase Storage     │
    │  (Photo Uploads)      │
    └───────────────────────┘
```

---

## Support Contacts

**Technical Support:**
- Provincial Agriculture Office - Information Systems Division (PA-ISD)
- Email: [your-support-email]
- Phone: [your-support-phone]

**Documentation:**
- Technical Overview: `TECHNICAL-OVERVIEW.md`
- API Documentation: `backend/FRONTEND_INTEGRATION_GUIDE.md`
- Flowchart: `flowchart.md`

---

## License & Acknowledgments

This system was developed for the **Provincial Government of Cagayan** as part of the **Digital Innovation Challenge 2026**.

**Agricultural Guidelines Source:**
- Department of Agriculture (DA) Region II
- Regional Corn Production Center (RCPC)
- Office of Provincial Agriculturist (OPA) - Cagayan

---

**Last Updated:** February 2027  
**System Version:** 1.0.0  
**Turnover Date:** [TO BE FILLED]
