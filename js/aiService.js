// ===================================================
// AI SERVICE
// Calls the Groq API using fetch()
// - Local: directly, with the key from js/config.js
// - Live (Vercel): through /api/groq, where the key stays on the server
// ===================================================

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// Models are tried in this order. If Groq retires one, the next one is used.
// (llama-3.3-70b-versatile was retired by Groq on 16 August 2026.)
const GROQ_MODELS = [
    "openai/gpt-oss-120b",
    "qwen/qwen3.6-27b",
    "openai/gpt-oss-20b"
];

const REQUEST_TIMEOUT_MS = 90000;     // give up after 90 seconds
const MAX_RESUME_CHARS = 15000;       // keep requests within the model's limits
const MAX_JD_CHARS = 8000;

// The model that worked last time (so we don't retry retired models every request)
let activeModel = null;

// Read the API key from config.js
function getApiKey() {
    if (typeof CONFIG === "undefined" || typeof CONFIG.GROQ_API_KEY !== "string") return "";
    const key = CONFIG.GROQ_API_KEY.trim();
    if (!key || key.startsWith("your_")) return "";   // empty or placeholder not replaced yet
    return key;
}

// No local key + opened from a web server -> use the server proxy (/api/groq)
function useServerProxy() {
    return !getApiKey() && location.protocol.startsWith("http");
}

// Cut very long text so the request is not rejected
function limitText(text, maxChars) {
    return text.length > maxChars ? text.slice(0, maxChars) + "\n[...text shortened...]" : text;
}

// Sends one request to Groq with a specific model
async function requestGroq(model, messages) {
    const body = {
        model: model,
        messages: messages,
        temperature: 0.3,
        max_tokens: 4096
    };

    // gpt-oss models "think" before answering; keep that short so the answer fits
    if (model.startsWith("openai/gpt-oss")) {
        body.reasoning_effort = "low";
    }

    // Abort the request if it takes too long
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response;
    try {
        const viaProxy = useServerProxy();
        const headers = { "Content-Type": "application/json" };
        if (!viaProxy) headers["Authorization"] = "Bearer " + getApiKey();

        response = await fetch(viaProxy ? "/api/groq" : GROQ_URL, {
            method: "POST",
            headers: headers,
            body: JSON.stringify(body),
            signal: controller.signal
        });
    } catch (err) {
        if (err.name === "AbortError") {
            throw new Error("The AI took too long to respond. Please try again.");
        }
        throw new Error("Could not connect to Groq AI. Please check your internet connection.");
    } finally {
        clearTimeout(timer);
    }

    if (!response.ok) {
        let detail = "";
        try {
            const err = await response.json();
            if (err.error && err.error.message) detail = err.error.message;
        } catch (e) { /* response was not JSON */ }

        const error = new Error("Groq API error (" + response.status + ")" + (detail ? ": " + detail : ""));
        error.status = response.status;

        if (response.status === 401) {
            error.message = useServerProxy()
                ? "The server's Groq API key is invalid. Please update GROQ_API_KEY in Vercel."
                : "Invalid API key. Please add a valid Groq API key in js/config.js.";
        } else if (response.status === 429) {
            error.message = "Groq rate limit reached. Please wait a minute and try again.";
        } else if (response.status >= 500) {
            error.message = "Groq AI is temporarily unavailable (" + response.status + "). Please try again shortly.";
        }

        // Model retired / not available -> the caller will try the next model
        error.modelUnavailable =
            response.status === 404 ||
            (response.status === 400 && /model|decommission|does not exist/i.test(detail));

        throw error;
    }

    const data = await response.json();
    const content = data.choices && data.choices[0] && data.choices[0].message
        ? data.choices[0].message.content
        : "";
    if (!content || !content.trim()) {
        throw new Error("The AI returned an empty response. Please try again.");
    }
    return content;
}

// Common function: tries each model until one works
async function callGroq(messages) {
    const models = activeModel
        ? [activeModel, ...GROQ_MODELS.filter(m => m !== activeModel)]
        : GROQ_MODELS;

    let lastError = null;

    for (const model of models) {
        try {
            const result = await requestGroq(model, messages);
            activeModel = model;
            return result;
        } catch (err) {
            lastError = err;
            if (!err.modelUnavailable) throw err;   // real error (key, rate limit...) -> stop
            console.warn("Model not available, trying next:", model);
        }
    }

    throw new Error("None of the Groq models are available right now. Last error: " + lastError.message);
}

// Analyze the resume
async function analyzeResume(resumeText) {
    const prompt = fillPrompt(RESUME_ANALYSIS_PROMPT, {
        resume: limitText(resumeText, MAX_RESUME_CHARS)
    });

    return callGroq([
        { role: "user", content: prompt }
    ]);
}

// Match the resume against a job description
async function matchJobDescription(resumeText, jobDescription) {
    const prompt = fillPrompt(JOB_MATCHER_PROMPT, {
        resume: limitText(resumeText, MAX_RESUME_CHARS),
        job_description: limitText(jobDescription, MAX_JD_CHARS)
    });

    return callGroq([
        {
            role: "system",
            content: "You are an expert ATS Resume Analyzer and HR Recruiter. Always follow the required output format exactly."
        },
        { role: "user", content: prompt }
    ]);
}
