# MOM Direct — Professional Minutes of Meeting Web App

**MOM Direct** is a zero-backend, local-first web application for authoring, managing, translating, and exporting executive-grade **Minutes of Meeting (MOM)** documents to vector PDF — built with React, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), and `pdfmake`.

## Key Features
- **Zero Database Server Required (Local-First + Portable `.JSON`)**:
  - Automatically persists MOMs, Attendees, Matters (with embedded photos), Contacts, CC Lists, and Company Branding in browser IndexedDB.
  - **1-Click `.JSON` Backup & Import**: Save full workspace backups or export individual MOM `.json` files to share or inspect directly on any browser.
- **Executive Vector PDF Export (`pdfmake` + Be Vietnam Pro)**:
  - Full Vietnamese & English Unicode support, crisp repeating table headers, no mid-row splits, proportional photo attachments, optional KPI summary bar, and 3-party approval sign-off block.
  - Supports **A4 Portrait & Landscape**, **EN / VI PDF templates**, custom Company Logo, and 4 corporate accent themes.
- **1-Click Full Content Translation (`VI ↔ EN`)**:
  - Side-by-side editable translation preview for Title, Location, Objective, Attendee Positions, Discussed Matters, and Photo Captions.
  - Works immediately with Free Instant Translate (no API key required) or optional Gemini / OpenAI API keys, with **Save as New EN Copy** or **Overwrite + 1-Click Undo**.
- **Audio Recording → Raw Transcript → AI MOM Studio**:
  - Upload meeting recordings (`.mp3`, `.m4a`, `.wav`, `.ogg`, `.webm`, `.mp4`, with automatic in-browser chunking for long meetings) or record directly via microphone.
  - Choose between **Google Gemini**, **Groq AI (Whisper v3 Turbo + Llama 3.3)**, or **OpenAI (Whisper + GPT-4o-mini)** with local BYOK API Key management.
  - Dockable split-view **Raw Transcript** saved inside each MOM and `.json` backup, highlight-to-add Matter, and 1-click AI extraction of Objective, Attendees, and Discussed Matters.
- **Smart Engineering Workflow**:
  - Linked `Scope` (Attendee Companies) → `PIC` (Company Attendees) quick-pickers.
  - `Ctrl+V` direct screenshot paste into Matter photo attachments + lightbox viewer.
  - **Carry-Over / Follow-Up MOM**: Carry over `SINGLE`, `OPEN`, `PENDING`, or `OPEN & PENDING` matters (including photos) into a new or existing MOM.
  - **Cross-Meeting Action Tracker**: Live KPIs for Open, Pending, Overdue, High Severity, and completion rate across all MOMs.
  - **Contact Directory & Internal/External CC Lists** + Email Distribution composer.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

Deploy directly to **Vercel** (zero configuration needed via `vercel.json`).
