# College Material Study Hub

**Bansal Institute of Science & Technology, Bhopal**  
Department of Computer Science & Engineering • Session July–Dec 2026

**Team Members:**
1. Manas Pandey
2. Kanishq Meena
3. Palak Singh
4. Madhuri Pawar

## Overview
**College Material Study Hub** is a centralized web-based platform to organize, search, preview, and download college study resources in one place — replacing scattered WhatsApp groups, Google Drives, and websites.

## Implemented Features
1. **Student Login / Registration & Admin Login** (`POST /api/auth/register`, `POST /api/auth/login`)
2. **Student Dashboard** (personalized department & semester overview, KPI stats, quick categories, recent uploads)
3. **Department &rarr; Semester &rarr; Subject Selection** (structured academic explorer across CSE, AIML, IT, ECE, ME, CE and Semesters 1–8)
4. **Study Material Listing with Search & Filter** (filter by department, semester, subject, category: Notes, Assignment, PYQ, Important Questions, Lab Manual, and keyword search)
5. **PDF Preview & Download** (in-app PDF viewer modal + direct download with download counter)
6. **Admin Upload & Material Management** (file upload via Multer, add subjects, edit metadata, delete materials)
7. **Bookmarks / Favorites** (save key study resources per student account)

## Technology Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express.js, Multer
- **Database:** Zero-config SQLite (`node:sqlite`, auto-seeded with sample PDFs) + MySQL schema provided in `database/mysql_schema.sql`

## Quick Start
```bash
npm install
npm start
```
Then open `http://localhost:3000` in your browser.

### Demo Accounts
- **Student:** `manas@bist.edu.in` / `student123`
- **Admin:** `admin@bist.edu.in` / `admin123`

### Run Automated Tests
```bash
npm test
```
