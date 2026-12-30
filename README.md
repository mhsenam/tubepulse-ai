# TubePulse AI

![TubePulse AI Command Center (Sample Data)](docs/screenshot-dashboard.png)

**TubePulse AI** is a production-ready Windows 10/11 desktop application for **YouTube Channel Intelligence, Schedule Auditing, and Growth Strategy**. It combines an **embedded persistent YouTube Studio browser** (`WebContentsView`), **automated multi-page screenshot + DOM capture**, **local Google Antigravity multimodal AI analysis** (with Persian/Farsi RTL reporting), and a **local SQLite + Drizzle ORM database**.

---

## Core Features
- **Embedded Persistent YouTube Studio Browser:** Sign in once inside `persist:yt-studio` (with clean Chrome UA spoofing and `AutomationControlled` disabled) or fast-login via **JSON / Netscape `.txt` Cookie Import** backed up with Windows DPAPI encryption (`safeStorage`).
- **One-Click Full Channel Auto-Scan & Manual Snap:** Automatically navigates Dashboard, Content → Videos & Scheduled, Shorts, Analytics Overview, Analytics Content (CTR% & AVD), and Audience Heatmap, saving high-DPI PNG screenshots + DOM metrics to local SQLite.
- **Multi-Provider Local AI Engine (Antigravity, Claude Code & Codex):** Automatically detects locally installed **Antigravity CLI (`agy`)**, **Claude Code CLI (`claude`)**, **OpenAI Codex CLI (`codex`)**, and **Gemini API / OAuth / ADC** fallbacks. Pick your default engine and choose any available model across all detected providers from the **Diagnostics & Settings** dropdown (or leave on **Auto**).
- **5 Intelligence Modules (with Persian RTL & Rendered Markdown Preview):**
  1. **Capture Vault & SQLite History** — Offline scan timeline, cross-date metric deltas, TanStack Table video index, and Lightbox screenshot Q&A.
  2. **Schedule & Release Timing Auditor** — Cross-references upcoming scheduled uploads against the purple Audience Heatmap with New York (ET) + converted Tehran time slots.
  3. **Deep Channel Diagnostic** — Overall Health Score (0–100), 5-axis Radar Chart, Strengths/Weaknesses, and interactive 30-Day Action Plan checklist.
  4. **2026/2027 Algorithm Radar** — Maps current YouTube recommendation signals directly to gaps spotted in your Studio captures.
  5. **High-Growth Video Blueprints** — Kanban Idea Vault with 3 high-CTR title variants, thumbnail concepts, 30s hook scripts, and subscriber conversion levers.
- **Executive Full Report Export (Markdown & Styled A4 PDF):** Export a single unified dossier combining all 5 modules + embedded Studio capture thumbnails from the Command Center.
- **2027 Spatial Windows UI:** Frameless custom title bar, Dark / Light / System themes, adjustable font sizes (`S` / `M` / `L` / `XL`), collapsible glass sidebar, and global `Ctrl+K` Command Palette.

---

## 1. First-Time YouTube Studio Login (or Cookie Import)
1. Launch TubePulse AI and open the **Studio Browser** workspace from the left sidebar.
2. **Option A — Login Once:** Sign in directly to `https://studio.youtube.com` inside the embedded browser. Your session persists automatically in `persist:yt-studio`.
3. **Option B — Fast Cookie Import:** Click **Import Cookies** in the floating Studio HUD bar and paste Chrome cookies in **JSON** or **Netscape `.txt`** format.
4. Click **Full Auto-Scan** to capture all 6 Studio views, or browse to any specific video's retention chart and click **Snap Screen**.

---

## 2. Verifying Local AI CLIs (`agy`, `claude`, `codex`) on Windows
TubePulse AI automatically detects your local AI CLIs on Windows:
- **Antigravity CLI (`agy`)**: `%LOCALAPPDATA%\agy\bin\agy.exe` or `PATH` (loads live models via `agy models`)
- **Claude Code CLI (`claude`)**: WinGet / npm global / `PATH` (`claude.exe` or `claude.cmd`)
- **OpenAI Codex CLI (`codex`)**: npm global / `PATH` (attaches Studio PNG screenshots natively via `codex exec --image`)
- **Gemini Fallback**: Encrypted `GEMINI_API_KEY` (Windows DPAPI), `~/.gemini/oauth_creds.json`, or Google Cloud ADC

```powershell
where.exe agy claude codex
agy models
```
Open **Diagnostics & Settings** from the top title bar to inspect all detected providers and choose your **Default AI Engine** and **Default Model** (including **Auto**).

---

## 3. Running in Development Mode
```powershell
npm install --ignore-scripts
node node_modules/electron/install.js
npx electron-builder install-app-deps
npm run dev
```

## 4. Downloads & Packaging (Windows, macOS & Linux)
Pre-built installers for **Windows (`.exe`)**, **macOS Apple Silicon & Intel (`.dmg` / `.zip`)**, and **Linux (`.AppImage` / `.deb`)** are published on the [GitHub Releases](https://github.com/mhsenam/tubepulse-ai/releases) page.

Build locally for your platform:
```powershell
# Windows (NSIS .exe)
npm run build:win

# macOS (.dmg & .zip for arm64 + x64)
npm run build:mac

# Linux (.AppImage & .deb for x64)
npm run build:linux
```

---

## Tech Stack
- **Desktop:** Electron, `WebContentsView`, `safeStorage` (Windows DPAPI), `electron-builder`
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons, Recharts, TanStack Table, TanStack Query
- **Database:** `better-sqlite3` + Drizzle ORM (`%APPDATA%\TubePulseAI\tubepulse.db`)
