// ===================================================
// VERCEL SERVERLESS FUNCTION — /api/groq
// Forwards the request to Groq and adds the API key on the server,
// so the key is never sent to the browser.
// The key is stored in Vercel: Settings -> Environment Variables -> GROQ_API_KEY
// ===================================================

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const ALLOWED_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.6-27b", "openai/gpt-oss-20b"];

module.exports = async (req, res) => {
    if (req.method !== "POST") {
        res.status(405).json({ error: { message: "Only POST requests are allowed." } });
        return;
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        res.status(500).json({ error: { message: "GROQ_API_KEY is not set on the server." } });
        return;
    }

    let body = req.body;
    if (typeof body === "string") {
        try { body = JSON.parse(body); } catch (e) { body = null; }
    }
    if (!body || !Array.isArray(body.messages) || !ALLOWED_MODELS.includes(body.model)) {
        res.status(400).json({ error: { message: "Invalid request." } });
        return;
    }

    // Only forward the fields the app needs (keeps the endpoint from being misused)
    const payload = {
        model: body.model,
        messages: body.messages.slice(0, 4),
        temperature: 0.3,
        max_tokens: Math.min(Number(body.max_tokens) || 4096, 4096)
    };
    if (body.reasoning_effort) payload.reasoning_effort = "low";

    try {
        const groqRes = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + apiKey
            },
            body: JSON.stringify(payload)
        });
        const text = await groqRes.text();
        res.status(groqRes.status).setHeader("Content-Type", "application/json").send(text);
    } catch (err) {
        res.status(502).json({ error: { message: "Could not reach Groq from the server." } });
    }
};
