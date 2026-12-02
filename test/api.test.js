"use strict";

const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const chatHandler = require("../api/chat");
const resumeHandler = require("../api/resume-review");
const { CHAT_SYSTEM_PROMPT, RESUME_SYSTEM_PROMPT } = require("../lib/openrouter");

const savedFetch = global.fetch;

afterEach(() => {
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.ACCESS_CODE;
  global.fetch = savedFetch;
});

function configureAI() {
  process.env.OPENROUTER_API_KEY = "test-only-placeholder-not-a-credential";
  process.env.ACCESS_CODE = "test-access-code";
}

function makeRequest(body, overrides = {}) {
  return {
    method: "POST",
    headers: {
      host: "localhost:3000",
      "content-type": "application/json",
      ...overrides.headers
    },
    body,
    ...overrides
  };
}

function makeResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    }
  };
}

function mockResponseText(text, capture = []) {
  global.fetch = async (url, options) => {
    capture.push({ url, options, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({
      output: [{
        type: "message",
        content: [{ type: "output_text", text }]
      }]
    }), { status: 200 });
  };
}

test("chat requires the access code and does not call OpenRouter when absent", async () => {
  configureAI();
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error("Unexpected external request.");
  };
  const response = makeResponse();
  await chatHandler(makeRequest({ message: "Find tutoring." }), response);
  assert.equal(response.statusCode, 401);
  assert.equal(fetchCalled, false);
});

test("chat sends a Responses API request without forwarding the access code", async () => {
  configureAI();
  const requests = [];
  mockResponseText("Check the listed tutoring roles with each organization.", requests);
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Find tutoring opportunities.",
    opportunities: [{ organization: "New Haven Reads", title: "Literacy tutor" }]
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /listed tutoring roles/);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://openrouter.ai/api/v1/responses");
  assert.equal(requests[0].body.model, "openai/gpt-4o-mini");
  assert.equal(requests[0].body.store, false);
  assert.equal(requests[0].body.input[0].content, CHAT_SYSTEM_PROMPT);
  assert.doesNotMatch(JSON.stringify(requests[0].body.input), /test-access-code/);
  assert.equal(response.headers["Cache-Control"], "no-store");
});

test("chat rejects messages over 2,000 characters", async () => {
  configureAI();
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error("Unexpected external request.");
  };
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "x".repeat(2_001)
  }), response);
  assert.equal(response.statusCode, 413);
  assert.equal(fetchCalled, false);
});

test("resume review rejects text over 15,000 characters", async () => {
  configureAI();
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error("Unexpected external request.");
  };
  const response = makeResponse();
  await resumeHandler(makeRequest({
    accessCode: "test-access-code",
    resumeText: "x".repeat(15_001)
  }), response);
  assert.equal(response.statusCode, 413);
  assert.equal(fetchCalled, false);
});

test("resume review requests strict JSON with at most three grounded suggestions", async () => {
  configureAI();
  const resumeText = "Volunteer tutor at New Haven Reads.\nHelped elementary students practice reading every Saturday.";
  const validReview = {
    summary: "Your resume shows regular tutoring service.",
    strengths: [],
    suggestions: [{
      resume_quote: "Helped elementary students practice reading every Saturday.",
      issue: "Your line does not describe the reading activities you supported.",
      reflection_question: "What reading activities did you help students practice?",
      example_bullet: "Supported elementary students in practicing reading every Saturday."
    }]
  };
  const requests = [];
  mockResponseText(JSON.stringify(validReview), requests);
  const response = makeResponse();
  await resumeHandler(makeRequest({
    accessCode: "test-access-code",
    resumeText
  }), response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.review, validReview);
  assert.equal(requests.length, 1);
  const apiRequest = requests[0].body;
  assert.equal(apiRequest.store, false);
  assert.equal(apiRequest.text.format.type, "json_schema");
  assert.equal(apiRequest.text.format.strict, true);
  assert.equal(apiRequest.text.format.schema.properties.suggestions.maxItems, 3);
  assert.equal(apiRequest.input[0].content, RESUME_SYSTEM_PROMPT);
  assert.match(JSON.stringify(apiRequest.input), /Helped elementary students practice reading every Saturday/);
  assert.doesNotMatch(JSON.stringify(apiRequest.input), /test-access-code/);
});

test("resume review retries an unmatched quote then validates the corrected quote", async () => {
  configureAI();
  const resumeText = "Volunteer tutor at a local school.";
  const invalid = {
    summary: "Your resume shows tutoring.",
    strengths: [],
    suggestions: [{
      resume_quote: "Tutored at an unrelated library.",
      issue: "Your line could explain your tutoring role.",
      reflection_question: "What did you do while tutoring?",
      example_bullet: "Supported tutoring at an unrelated library."
    }]
  };
  const valid = {
    ...invalid,
    suggestions: [{
      resume_quote: resumeText,
      issue: "Your line could explain what you did.",
      reflection_question: "What did you do while volunteering?",
      example_bullet: "Volunteer tutor, tutoring at a local school."
    }]
  };
  const requests = [];
  let attempt = 0;
  global.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    const text = JSON.stringify(attempt++ === 0 ? invalid : valid);
    return new Response(JSON.stringify({
      output: [{ type: "message", content: [{ type: "output_text", text }] }]
    }), { status: 200 });
  };
  const response = makeResponse();
  await resumeHandler(makeRequest({
    accessCode: "test-access-code",
    resumeText
  }), response);
  assert.equal(response.statusCode, 200);
  assert.equal(requests.length, 2);
  assert.equal(response.body.review.suggestions[0].resume_quote, resumeText);
});

test("resume review retries malformed structured output once", async () => {
  configureAI();
  const resumeText = "Volunteer tutor at a local school.";
  const validReview = {
    summary: "Your resume shows volunteer tutoring.",
    strengths: [],
    suggestions: [{
      resume_quote: resumeText,
      issue: "Your line does not describe the tutoring tasks.",
      reflection_question: "What did you do while tutoring?",
      example_bullet: "Volunteer tutor, tutoring at a local school."
    }]
  };
  let attempt = 0;
  global.fetch = async () => {
    const text = attempt++ === 0 ? "not-json" : JSON.stringify(validReview);
    return new Response(JSON.stringify({
      output: [{ type: "message", content: [{ type: "output_text", text }] }]
    }), { status: 200 });
  };
  const response = makeResponse();
  await resumeHandler(makeRequest({
    accessCode: "test-access-code",
    resumeText
  }), response);
  assert.equal(response.statusCode, 200);
  assert.equal(attempt, 2);
  assert.equal(response.body.review.suggestions.length, 1);
});

test("rejects cross-origin calls before checking access code", async () => {
  configureAI();
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Hello."
  }, {
    headers: { origin: "https://attacker.example" }
  }), response);
  assert.equal(response.statusCode, 403);
});

test("reports missing server configuration without invoking the AI provider", async () => {
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error("Unexpected external request.");
  };
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Hello."
  }), response);
  assert.equal(response.statusCode, 503);
  assert.equal(fetchCalled, false);
});

test("does not return raw provider errors to the browser", async () => {
  configureAI();
  global.fetch = async () => new Response(
    JSON.stringify({ error: { message: "provider diagnostic with request content" } }),
    { status: 500 }
  );
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Hello."
  }), response);
  assert.equal(response.statusCode, 502);
  assert.doesNotMatch(JSON.stringify(response.body), /provider diagnostic|request content/);
});
