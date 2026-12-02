"use strict";

const {
  CHAT_SYSTEM_PROMPT,
  MAX_CHAT_CHARS,
  authorize,
  boundedText,
  methodAllowed,
  requestResponse,
  sendJson,
  validateHistory,
  validateOpportunities,
  validateServiceLog
} = require("../lib/openrouter");

module.exports = async function handler(request, response) {
  if (!methodAllowed(request, response)) {
    return;
  }
  const body = authorize(request, response);
  if (!body) {
    return;
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    sendJson(response, 400, { error: "Enter a question first." });
    return;
  }
  if (message.length > MAX_CHAT_CHARS) {
    sendJson(response, 413, { error: `Chat messages must be ${MAX_CHAT_CHARS} characters or fewer.` });
    return;
  }

  const opportunities = validateOpportunities(body.opportunities);
  const serviceLog = validateServiceLog(body.serviceLog);
  const profile = body.profile && typeof body.profile === "object"
    ? {
        interests: Array.isArray(body.profile.interests) ? body.profile.interests.filter((item) => typeof item === "string").slice(0, 10) : [],
        days: Array.isArray(body.profile.days) ? body.profile.days.filter((item) => typeof item === "string").slice(0, 7) : [],
        times: Array.isArray(body.profile.times) ? body.profile.times.filter((item) => typeof item === "string").slice(0, 4) : [],
        travel: Array.isArray(body.profile.travel) ? body.profile.travel.filter((item) => typeof item === "string").slice(0, 4) : []
      }
    : null;
  const context = JSON.stringify({ opportunities, profile, serviceLog });
  const input = [
    { role: "system", content: CHAT_SYSTEM_PROMPT },
    ...validateHistory(body.history),
    {
      role: "user",
      content: `Student question:\n${message}\n\nCurated website facts and explicitly shared personal context (JSON):\n${context}`
    }
  ];

  try {
    const answer = await requestResponse(input);
    sendJson(response, 200, { answer });
  } catch (error) {
    sendJson(response, error.statusCode || 502, {
      error: error.message || "The AI request could not be completed."
    });
  }
};
