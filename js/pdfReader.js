// ===================================================
// PDF READER
// Extracts text from the uploaded PDF using the PDF.js library
// ===================================================

// Tell PDF.js where the worker file is
// (the worker is also loaded in index.html, so it works when opened directly)
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
}

/**
 * Extract text from uploaded PDF resume.
 * @param {File} file - the PDF uploaded by the user
 * @returns {Promise<string>} full text of the resume
 */
async function extractTextFromPdf(file) {
    if (!window.pdfjsLib) {
        throw new Error("PDF library failed to load. Make sure the 'lib' folder exists inside the project.");
    }

    // Convert the file into bytes (ArrayBuffer)
    const buffer = await file.arrayBuffer();

    // Open the PDF (with friendly messages for common problems)
    let pdf;
    try {
        pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    } catch (err) {
        if (err && err.name === "PasswordException") {
            throw new Error("This PDF is password-protected. Please upload an unlocked PDF.");
        }
        throw new Error("This file could not be opened as a PDF. It may be damaged — please try another file.");
    }

    let text = "";

    try {
        // Extract text from every page
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();

            let lastY = null;
            let pageText = "";

            for (const item of content.items) {
                if (typeof item.str !== "string") continue;

                // Add a new line when the Y position changes
                const y = item.transform[5];
                if (lastY !== null && Math.abs(y - lastY) > 2) {
                    pageText += "\n";
                } else if (pageText && !pageText.endsWith(" ")) {
                    pageText += " ";
                }
                pageText += item.str;
                lastY = y;
            }

            if (pageText.trim()) {
                text += pageText + "\n";
            }
            page.cleanup();
        }
    } finally {
        pdf.destroy();   // free memory used by PDF.js
    }

    return text.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}
