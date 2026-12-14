# 📄 AI Resume Analyzer & Career Assistant

A Web Technologies semester project built with **HTML, CSS and JavaScript**, powered by
**Groq AI (GPT-OSS 120B)**. Upload a resume PDF and get an ATS score, feedback, job role
suggestions, interview questions, a cover letter and a job description match analysis.

## 🔑 Step 1 — Add your API key

1. Get a Groq API key from https://console.groq.com
2. Open `js/config.js` (if it does not exist, copy `js/config.example.js` and rename it to `config.js`).
3. Set your key:
   ```js
   GROQ_API_KEY: "gsk_your_key_here"
   ```
4. Save the file.

⚠️ Do not upload `js/config.js` to GitHub — it is listed in `.gitignore`.

## ▶️ Step 2 — Run the project

1. Open the folder in VS Code → right-click `index.html` → **Open with Live Server**
   (or simply double-click `index.html`).
2. Upload a resume PDF → (optional) paste a job description → click **Analyze Resume**.
3. After the analysis, pick any section in the sidebar (or the tabs on mobile) to view it on its own.
4. Click **New Analysis** to start again.

> An internet connection is required (Groq AI is an online API).

## 🌐 Deploy on Vercel (live website)

On the live site the API key is **not** placed in `js/config.js`. Instead, the browser calls
`/api/groq` (a Vercel serverless function in `api/groq.js`), which adds the key on the server.
This way the key is never visible to visitors.

1. Push the project to GitHub (`js/config.js` is ignored by `.gitignore`).
2. Go to https://vercel.com → **Add New → Project** → import the GitHub repository.
3. Framework preset: **Other** (no build command needed).
4. Under **Environment Variables**, add `GROQ_API_KEY` with your Groq key.
5. Click **Deploy**.

When you run the project locally, it still uses the key from `js/config.js`.

## ✨ Features

- 📊 **Overview dashboard** — ATS score ring plus quick stats (missing skills, suggestions, top role, job match)
- 📝 Resume Summary
- 🔍 Missing Skills (shown as tags)
- 💡 Improvement Suggestions
- 💼 Suitable Job Roles
- 🎤 Interview Prep (questions with answer tips)
- ✉️ Cover Letter (with copy button)
- 🎯 Job Match (match %, matching skills, missing keywords, strengths, weaknesses, recommendations)
- 📄 Full Report with download (.txt)
- 🧭 One section at a time — sidebar navigation on desktop, swipeable tabs on mobile
- 🌗 Light / dark theme (follows the system setting, can be switched and is remembered)
- 🖨️ Print-friendly — printing shows only the open section (e.g. the cover letter) in clean black on white
- 🔗 Every section has its own URL (`#missing-skills`, `#cover-letter`…), so Back / Forward work
- ⏳ Skeleton loading screen while the AI works
- 🎨 Consistent SVG icon set, fully responsive and keyboard / screen-reader accessible (WCAG AA contrast)

## 📁 Project Structure

| File                  | Purpose                                         |
|-----------------------|-------------------------------------------------|
| `index.html`          | Page structure (UI)                             |
| `css/style.css`       | Dark theme, layout, tabs, cards, animations     |
| `js/app.js`           | Upload, views (one feature at a time), results  |
| `js/pdfReader.js`     | Extracts text from the PDF using PDF.js         |
| `js/aiService.js`     | Sends requests to the Groq API with `fetch`     |
| `js/prompts.js`       | AI prompts                                      |
| `js/config.js`        | Groq API key (local use only)                   |
| `api/groq.js`         | Vercel serverless proxy (keeps the key on the server) |
| `lib/`                | PDF.js library (Mozilla)                        |

## 🧠 Key Concepts Used

- **HTML:** semantic tags (`header`, `main`, `aside`, `nav`, `section`, `footer`), `details/summary`,
  inline SVG sprite with `<symbol>` / `<use>`, ARIA tabs pattern (`tablist`, `tab`, `tabpanel`,
  `aria-controls`, `aria-labelledby`, `aria-selected`), `aria-hidden` on decorative icons,
  screen-reader-only heading (`.sr-only`), `type="button"` on every button
- **CSS:** design tokens with CSS custom properties, light theme via `[data-theme="light"]`
  and `prefers-color-scheme`, `rem`-based spacing and type scale, reusable `.card` component,
  Flexbox and Grid, `conic-gradient` (score ring), keyframe animations (fade, shimmer skeleton),
  `em`-based media queries (width and height), `100dvh`, `@media print` + `@page`,
  `:focus-visible`, `prefers-reduced-motion`, WCAG AA color contrast (4.5:1+)
- **JavaScript:** DOM manipulation, events (click, keyboard, drag & drop), `async/await`, `fetch`,
  `AbortController` (timeout), `Promise.allSettled`, History API (`pushState` / `popstate`) for
  section URLs, `localStorage` (saved theme), Regex parsing, `Blob` download, Clipboard API
- **Reliability:** automatic fallback to another Groq model if one is retired, friendly messages for
  offline / rate-limit / server errors, locked or damaged PDFs
- **Security:** AI output is rendered with `textContent` (prevents XSS); resume text is wrapped in tags and the
  AI is told to treat it as data (prompt-injection protection); the API key is kept in a separate, git-ignored file

## 🛠️ Technologies

HTML5 • CSS3 • JavaScript (ES6) • PDF.js • Groq AI (GPT-OSS 120B)
