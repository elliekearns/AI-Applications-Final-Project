"use strict";

const {
  CHAT_SYSTEM_PROMPT,
  MAX_CHAT_CHARS,
  authorize,
  methodAllowed,
  requestResponse,
  sendJson,
  validateHistory,
  validateServiceLog
} = require("../lib/openrouter");
const { chatOpportunities, containsName, groundChatAnswer } = require("../lib/chat-grounding");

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

  const serviceLog = validateServiceLog(body.serviceLog);
  const history = validateHistory(body.history);
  const messages = [...history, { role: "user", content: message }];
  const resumeFeedbackPrompt = "Help me think through this feedback on the volunteering/service part of my resume.";
  const resumeFeedbackContext = messages
    .filter(({ role, content }) => role === "user" && content.startsWith(resumeFeedbackPrompt))
    .map(({ content }) => content);
  const profile = body.profile && typeof body.profile === "object"
    ? {
        interests: Array.isArray(body.profile.interests) ? body.profile.interests.filter((item) => typeof item === "string").slice(0, 10) : [],
        days: Array.isArray(body.profile.days) ? body.profile.days.filter((item) => typeof item === "string").slice(0, 7) : [],
        times: Array.isArray(body.profile.times) ? body.profile.times.filter((item) => typeof item === "string").slice(0, 4) : [],
        travel: Array.isArray(body.profile.travel) ? body.profile.travel.filter((item) => typeof item === "string").slice(0, 4) : []
      }
    : null;
  const catalog = chatOpportunities.map(({ organization, title, category, description, schedule, commitment, location, interests }) =>
    ({ organization, title, category, description, schedule, commitment, location, interests })
  );
  const context = JSON.stringify({ opportunities: catalog, profile, serviceLog });
  const input = [
    { role: "system", content: CHAT_SYSTEM_PROMPT },
    ...history,
    {
      role: "user",
      content: `Student question:\n${message}\n\nCurated website facts and explicitly shared personal context (JSON):\n${context}`
    }
  ];

  try {
    let answer = await requestResponse(input);
    answer = answer.replace(/\*\*([^*\n]+)\*\*/g, "$1");
    let grounded = await groundChatAnswer(answer, { resumeFeedbackContext });
    const userAskedAboutUnlisted = grounded.unlistedNames?.some((name) => containsName(message, name));
    if (grounded.retryable || (grounded.blocked && !userAskedAboutUnlisted) ||
        (!grounded.blocked && /^[ \t]*(?:[-*•]|\d+[.)])[ \t]+/m.test(answer))) {
      answer = await requestResponse([
        ...input,
        { role: "assistant", content: answer },
        { role: "user", content: "Please answer again in short conversational paragraphs, not bullet points or a numbered list. For similar-organization questions, suggest relevant organizations from the catalog using the conversation for context. Use only exact organization names and roles from the catalog; do not mention other organizations, even to say they are unlisted. Do not state or paraphrase any listing's schedule, location, travel details, or current availability. The site will provide these details from its catalog." }
      ]);
      answer = answer.replace(/^[ \t]*(?:[-*•]|\d+[.)])[ \t]+/gm, "").replace(/\*\*([^*\n]+)\*\*/g, "$1");
      grounded = await groundChatAnswer(answer, { resumeFeedbackContext });
    }
    if (grounded.retryable && !grounded.sources.length) {
      sendJson(response, 502, { error: "The AI response couldn't be matched to a listing. Please try again." });
      return;
    }
    const { retryable, blocked, unlistedNames, ...result } = grounded;
    sendJson(response, 200, result);
  } catch (error) {
    sendJson(response, error.statusCode || 502, {
      error: error.message || "The AI request could not be completed."
    });
  }
};
