"use strict";

const {
  MAX_RESUME_CHARS,
  authorize,
  createResumeReview,
  methodAllowed,
  sendJson
} = require("../lib/openrouter");

module.exports = async function handler(request, response) {
  if (!methodAllowed(request, response)) {
    return;
  }
  const body = authorize(request, response);
  if (!body) {
    return;
  }
  const resumeText = typeof body.resumeText === "string" ? body.resumeText.trim() : "";
  if (!resumeText) {
    sendJson(response, 400, { error: "Resume text is required." });
    return;
  }
  if (resumeText.length > MAX_RESUME_CHARS) {
    sendJson(response, 413, { error: `Resume text must be ${MAX_RESUME_CHARS} characters or fewer.` });
    return;
  }

  try {
    const review = await createResumeReview(resumeText);
    sendJson(response, 200, { review });
  } catch (error) {
    sendJson(response, error.statusCode || 502, {
      error: error.message || "Resume feedback could not be generated."
    });
  }
};
