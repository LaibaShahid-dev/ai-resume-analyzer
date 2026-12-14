// ===================================================
// MAIN APPLICATION
// ===================================================

// ---------- HTML elements ----------
const $ = id => document.getElementById(id);

const fileInput = $("fileInput");
const dropzone = $("dropzone");
const fileNameEl = $("fileName");
const analyzeBtn = $("analyzeBtn");
const jobDescEl = $("jobDescription");
const loader = $("loader");
const loaderText = $("loaderText");
const errorBox = $("errorBox");
const results = $("results");
const tabsBar = $("tabs");

let selectedFile = null;
let lastReport = "";
let isAnalyzing = false;

// Section headings the AI is asked to use (see prompts.js).
// Each key lists the main heading first, then accepted alternatives.
const RESUME_SECTIONS = {
    ats: ["ATS Score"],
    summary: ["Resume Summary", "Summary"],
    skills: ["Missing Skills"],
    suggestions: ["Resume Improvement Suggestions", "Improvement Suggestions"],
    jobs: ["Suitable Job Roles", "Job Roles"],
    interview: ["Interview Questions"],
    cover: ["Cover Letter"]
};

const JD_SECTIONS = {
    match: ["Match Percentage", "Match Score"],
    matching: ["Matching Skills"],
    missing: ["Missing Keywords"],
    strengths: ["Strengths"],
    weaknesses: ["Weaknesses"],
    recommendations: ["Recommendations"]
};

// Each view gets a readable URL hash, e.g. index.html#missing-skills
const VIEW_SLUGS = {
    "view-ats": "overview",
    "view-summary": "summary",
    "view-skills": "missing-skills",
    "view-suggestions": "suggestions",
    "view-jobs": "job-roles",
    "view-questions": "interview",
    "view-cover": "cover-letter",
    "view-jdmatch": "job-match",
    "view-report": "report"
};
const SLUG_TO_VIEW = Object.fromEntries(Object.entries(VIEW_SLUGS).map(([v, slug]) => [slug, v]));

// ===================================================
// THEME (light / dark) — the starting theme is set in <head>
// ===================================================
function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("theme", theme); } catch (e) { /* storage blocked */ }
}

document.querySelectorAll(".theme-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        setTheme(current === "light" ? "dark" : "light");
    });
});

// ===================================================
// NAVIGATION — only ONE feature is visible at a time
// (sidebar items and top tabs both call showView)
// ===================================================

// Show a small message at the top of the screen for 3 seconds
let toastTimer;
function showToast(msg, type) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (type ? " " + type : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
}

function showView(viewId, updateUrl = true) {
    // No analysis yet -> ask the user to analyze first
    if (results.classList.contains("hidden")) {
        showToast("Upload a resume PDF and click \"Analyze Resume\" to unlock this section.");
        dropzone.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
    }

    // Hide every view, then show only the selected one
    document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === viewId));

    // Highlight the matching tab and sidebar item (+ accessibility state)
    document.querySelectorAll(".tab").forEach(el => {
        const on = el.dataset.view === viewId;
        el.classList.toggle("active", on);
        el.setAttribute("aria-selected", on ? "true" : "false");
        // Mobile: scroll the tab strip (not the page) so the active tab is visible
        if (on && tabsBar.scrollWidth > tabsBar.clientWidth) {
            tabsBar.scrollTo({ left: el.offsetLeft - tabsBar.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
        }
    });
    document.querySelectorAll(".nav-item").forEach(el => {
        const on = el.dataset.view === viewId;
        el.classList.toggle("active", on);
        if (on) el.setAttribute("aria-current", "page");
        else el.removeAttribute("aria-current");
    });

    // Put the section in the URL so Back / Forward and bookmarks work
    const hash = "#" + VIEW_SLUGS[viewId];
    if (updateUrl && location.hash !== hash) history.pushState(null, "", hash);

    // Start the view from the top of the page and move focus to it (screen readers)
    window.scrollTo({ top: 0, behavior: "smooth" });
    $(viewId).focus({ preventScroll: true });
}

// Browser Back / Forward between sections
window.addEventListener("popstate", () => {
    if (results.classList.contains("hidden")) return;
    const viewId = SLUG_TO_VIEW[location.hash.slice(1)] || "view-ats";
    showView(viewId, false);
});

// Remove the section from the URL (used when going back to the upload form)
function clearUrlHash() {
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
}
clearUrlHash();   // a refreshed page has no results yet

// Sidebar items, mobile tabs and overview cards all open a view
document.querySelectorAll(".nav-item, .tab, .stat-card").forEach(el => {
    el.addEventListener("click", () => showView(el.dataset.view));
});

// Go back to the upload form for a new analysis
function backToInput(focusJd) {
    document.body.classList.add("no-results");
    clearUrlHash();
    results.classList.add("hidden");
    $("inputArea").classList.remove("hidden");
    document.querySelectorAll(".tab, .nav-item").forEach(el => {
        el.classList.remove("active");
        el.removeAttribute("aria-current");
    });
    hideError();
    if (focusJd) {
        $("jdInputSection").scrollIntoView({ behavior: "smooth", block: "center" });
        jobDescEl.focus();
    } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
}

$("newAnalysisBtn").addEventListener("click", () => backToInput(false));
$("addJdBtn").addEventListener("click", () => backToInput(true));

// ===================================================
// FILE UPLOAD (click, keyboard + drag & drop)
// ===================================================
function setFile(file) {
    hideError();
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        return alertError("Please upload a PDF file only.");
    }
    if (file.size === 0) {
        return alertError("This file is empty. Please choose another PDF.");
    }
    if (file.size > 10 * 1024 * 1024) {
        return alertError("File is larger than 10 MB.");
    }
    selectedFile = file;
    fileNameEl.textContent = file.name + " · " + formatSize(file.size);
    $("fileChip").classList.remove("hidden");
    analyzeBtn.disabled = isAnalyzing;
}

function formatSize(bytes) {
    return bytes < 1024 * 1024
        ? (bytes / 1024).toFixed(1) + " KB"
        : (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

fileInput.addEventListener("change", e => {
    setFile(e.target.files[0]);
    fileInput.value = "";   // allows choosing the same file again later
});

// Open the file picker with mouse or keyboard (Enter / Space)
dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput.click();
    }
});

["dragenter", "dragover"].forEach(ev =>
    dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add("drag"); }));
["dragleave", "drop"].forEach(ev =>
    dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.remove("drag"); }));
dropzone.addEventListener("drop", e => setFile(e.dataTransfer.files[0]));

// Stop the browser from opening a PDF dropped outside the drop zone
["dragover", "drop"].forEach(ev => window.addEventListener(ev, e => e.preventDefault()));

// ===================================================
// AI RESPONSE PARSING
// ===================================================
function cleanAiText(text) {
    return text
        .replace(/<think>[\s\S]*?<\/think>/gi, "")   // remove hidden "thinking" text (some models add it)
        .replace(/\r\n/g, "\n")
        .replace(/\*\*|__/g, "")                    // remove markdown bold
        .replace(/^[ \t]*#{1,6}[ \t]*/gm, "")         // remove markdown headings (#, ##, ###)
        .trim();
}

function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Splits the AI response into sections.
 * A heading only counts when it starts a line (so "Missing Skills" written inside
 * a sentence is ignored). The colon after a heading is optional, and the order
 * of the sections does not matter.
 */
function parseSections(text, sectionMap) {
    const found = [];

    for (const [key, names] of Object.entries(sectionMap)) {
        for (const name of names) {
            const re = new RegExp("^[ \\t>*]*" + escapeRegex(name) + "[ \\t*]*(?::|\\n|$)", "im");
            const m = re.exec(text);
            if (m) {
                found.push({ key, start: m.index, contentStart: m.index + m[0].length });
                break;
            }
        }
    }

    found.sort((a, b) => a.start - b.start);

    const sections = {};
    for (const key of Object.keys(sectionMap)) sections[key] = "Not Available";

    found.forEach((sec, i) => {
        const end = i + 1 < found.length ? found[i + 1].start : text.length;
        const content = text.slice(sec.contentStart, end).trim();
        if (content) sections[sec.key] = content;
    });

    return sections;
}

// Reads a 0–100 score such as "78", "78%", "78/100" or "Score: 78 out of 100"
function extractScore(text) {
    const withUnit = text.match(/(\d{1,3})\s*(?:%|\/\s*100)/);
    const plain = text.replace(/out of\s*100/gi, "").match(/\b(\d{1,3})\b/);
    const match = withUnit || plain;
    if (!match) return 0;
    return Math.max(0, Math.min(parseInt(match[1], 10), 100));
}

// Convert text into a list ("- item", "• item", "1. item" lines)
function toList(text) {
    return text
        .split("\n")
        .map(x => x.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim())
        .filter(x => x && x !== "Not Available");
}

// ===================================================
// UI HELPERS
// ===================================================
function alertError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
}
function hideError() { errorBox.classList.add("hidden"); }

function fillList(id, items) {
    const ul = $(id);
    ul.innerHTML = "";
    (items.length ? items : ["Not Available"]).forEach(item => {
        const li = document.createElement("li");
        li.textContent = item;   // textContent = safe (no HTML injection)
        ul.appendChild(li);
    });
}

function setScoreColor(score) {
    if (score >= 85) return "var(--success)";
    if (score >= 70) return "var(--warning)";
    return "var(--danger)";
}

// Count up from 0 to the target number (animation)
const counters = new Map();
function animateNumber(el, target) {
    clearInterval(counters.get(el));   // stop an older animation on the same element
    let current = 0;
    const step = Math.max(1, Math.ceil(target / 40));
    el.textContent = "0%";
    const timer = setInterval(() => {
        current = Math.min(current + step, target);
        el.textContent = current + "%";
        if (current >= target) clearInterval(timer);
    }, 20);
    counters.set(el, timer);
}

function setLoading(on, message) {
    isAnalyzing = on;
    loader.classList.toggle("hidden", !on);
    // While loading, the skeleton replaces the form; show the form again if there are no results
    $("inputArea").classList.toggle("hidden", on || !results.classList.contains("hidden"));
    if (message) loaderText.textContent = message;
    analyzeBtn.disabled = on || !selectedFile;
    $("analyzeLabel").textContent = on ? "Analyzing..." : "Analyze Resume";
}

// ===================================================
// MAIN: ANALYZE BUTTON
// ===================================================
analyzeBtn.addEventListener("click", async () => {
    if (!selectedFile || isAnalyzing) return;

    hideError();
    const jobDescription = jobDescEl.value.trim();

    try {
        // 0) API key check
        if (!getApiKey() && !useServerProxy()) {
            throw new Error("Groq API key not found. Open js/config.js and add your key to GROQ_API_KEY.");
        }

        // 1) Extract text from the PDF
        setLoading(true, "Reading your PDF...");
        const resumeText = await extractTextFromPdf(selectedFile);

        if (resumeText.length < 50) {
            throw new Error("Could not read text from this PDF. It may be a scanned image — please upload a text-based PDF.");
        }

        // 2) Analyze with Groq AI (resume and job description in parallel)
        setLoading(true, "AI is analyzing your resume. This usually takes 10–30 seconds...");

        const [resumeResult, jdResult] = await Promise.allSettled([
            analyzeResume(resumeText),
            jobDescription ? matchJobDescription(resumeText, jobDescription) : Promise.resolve(null)
        ]);

        // The resume analysis is required; the job match is optional
        if (resumeResult.status === "rejected") throw resumeResult.reason;

        const jdError = jdResult.status === "rejected" ? jdResult.reason.message : null;
        const jdText = jdResult.status === "fulfilled" ? jdResult.value : null;

        renderResults(resumeText, resumeResult.value, jdText, jdError);

    } catch (err) {
        console.error(err);
        alertError(err.message || "Something went wrong. Please try again.");
        errorBox.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
        setLoading(false);
    }
});

// ===================================================
// RESULTS DISPLAY
// ===================================================
function renderResults(resumeText, aiRaw, jobRaw, jobError) {
    const ai = cleanAiText(aiRaw);
    const s = parseSections(ai, RESUME_SECTIONS);
    const score = extractScore(s.ats);

    $("resumeText").value = resumeText;

    // ---------- ATS Score ----------
    const ring = $("scoreRing");
    ring.style.setProperty("--color", setScoreColor(score));
    ring.style.setProperty("--score", 0);
    ring.setAttribute("aria-label", "ATS score " + score + " out of 100");
    animateNumber($("scoreValue"), score);
    setTimeout(() => ring.style.setProperty("--score", score), 50);

    const status = $("scoreStatus");
    const note = $("scoreNote");
    if (score >= 85) {
        status.className = "badge success"; status.textContent = "Excellent Resume";
        note.textContent = "This resume is well optimized and should pass most ATS filters.";
    } else if (score >= 70) {
        status.className = "badge warning"; status.textContent = "Good Resume";
        note.textContent = "A solid resume. A few improvements can make it stand out.";
    } else {
        status.className = "badge error"; status.textContent = "Needs Improvement";
        note.textContent = "Follow the suggestions to improve the chances of passing ATS filters.";
    }

    // ---------- Summary ----------
    $("summaryText").textContent = s.summary;

    // ---------- Missing Skills ----------
    const skillsBox = $("skillsList");
    skillsBox.innerHTML = "";
    const skills = toList(s.skills);
    (skills.length ? skills : ["Not Available"]).forEach(skill => {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = skill;
        skillsBox.appendChild(chip);
    });

    // ---------- Suggestions, Job Roles ----------
    const suggestions = toList(s.suggestions);
    const jobs = toList(s.jobs);
    fillList("suggestionsList", suggestions);
    fillList("jobsList", jobs);

    // ---------- Interview Questions ----------
    const qBox = $("questionsList");
    qBox.innerHTML = "";
    const questions = toList(s.interview);
    (questions.length ? questions : ["Not Available"]).forEach((q, i) => {
        const d = document.createElement("details");
        d.className = "card question";
        const sum = document.createElement("summary");
        const num = document.createElement("span");
        num.className = "q-num";
        num.textContent = "Q" + (i + 1);
        const text = document.createElement("span");
        text.textContent = q;
        sum.append(num, text);
        const p = document.createElement("p");
        p.textContent = "Tip: Answer with a real example from your projects or experience, and explain the result you achieved.";
        d.append(sum, p);
        qBox.appendChild(d);
    });

    // ---------- Cover Letter ----------
    $("coverLetter").value = s.cover;
    $("coverPrint").textContent = s.cover;

    // ---------- Job Description Match ----------
    const jdEmpty = $("jdEmpty");
    if (jobRaw) {
        const j = parseSections(cleanAiText(jobRaw), JD_SECTIONS);
        const matchScore = extractScore(j.match);

        animateNumber($("matchValue"), matchScore);
        $("matchBar").style.width = "0";
        setTimeout(() => { $("matchBar").style.width = matchScore + "%"; }, 50);

        fillList("matchingSkills", toList(j.matching));
        fillList("missingKeywords", toList(j.missing));
        fillList("strengths", toList(j.strengths));
        fillList("weaknesses", toList(j.weaknesses));
        fillList("recommendations", toList(j.recommendations));
        $("jdMatchContent").classList.remove("hidden");
        jdEmpty.classList.add("hidden");
        $("statMatch").textContent = matchScore + "%";
        $("statMatch").classList.remove("small");
    } else {
        $("jdMatchContent").classList.add("hidden");
        jdEmpty.classList.remove("hidden");
        $("statMatch").textContent = jobError ? "Failed" : "Not added";
        $("statMatch").classList.add("small");
        $("jdEmptyTitle").textContent = jobError
            ? "The job description match could not be completed."
            : "No job description was provided for this analysis.";
        $("jdEmptyHint").textContent = jobError
            ? jobError
            : "Paste a job description and analyze again to see how well the resume matches.";
    }

    // ---------- Report + full response ----------
    const divider = "\n==========================================\n";
    lastReport =
        "AI RESUME ANALYZER REPORT\n" +
        "Generated: " + new Date().toLocaleString() + "\n" +
        "Model: Groq AI (" + (activeModel || "unknown") + ")" +
        divider + "\n" +
        ai +
        (jobRaw ? "\n" + divider + "JOB DESCRIPTION MATCH" + divider + "\n" + cleanAiText(jobRaw) : "");

    $("fullResponse").textContent = lastReport;

    // ---------- Overview stats ----------
    $("statSkills").textContent = skills.length;
    $("statSuggestions").textContent = suggestions.length;
    $("statRole").textContent = jobs[0] || "—";
    $("resultFile").textContent = selectedFile ? selectedFile.name : "resume.pdf";

    // Hide the upload form, show the results and open the Overview first
    hideError();
    document.body.classList.remove("no-results");
    $("inputArea").classList.add("hidden");
    results.classList.remove("hidden");
    showView("view-ats");
    showToast("Analysis complete", "success");
}

// ===================================================
// DOWNLOAD REPORT + COPY COVER LETTER
// ===================================================
$("downloadBtn").addEventListener("click", () => {
    const blob = new Blob([lastReport], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "AI_Resume_Report_" + new Date().toISOString().slice(0, 10) + ".txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);   // give the browser time to start the download
});

// Keep the printable copy in sync when the user edits the letter
$("coverLetter").addEventListener("input", e => { $("coverPrint").textContent = e.target.value; });

$("copyCoverBtn").addEventListener("click", async () => {
    const text = $("coverLetter").value;
    let copied = false;

    try {
        await navigator.clipboard.writeText(text);
        copied = true;
    } catch (e) {
        // Fallback for browsers that block the Clipboard API (e.g. file:// pages)
        $("coverLetter").select();
        copied = document.execCommand("copy");
    }

    $("copyLabel").textContent = copied ? "Copied!" : "Copy failed";
    if (!copied) showToast("Copy failed — select the text and press Ctrl+C.");
    setTimeout(() => ($("copyLabel").textContent = "Copy"), 2000);
});
