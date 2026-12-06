"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { afterEach, test } = require("node:test");
const { runInNewContext } = require("node:vm");
const chatHandler = require("../api/chat");
const resumeHandler = require("../api/resume-review");
const { CHAT_SYSTEM_PROMPT, RESUME_SYSTEM_PROMPT } = require("../lib/openrouter");
const { chatOpportunities } = require("../lib/chat-grounding");
const opportunities = require("../lib/opportunities");

const savedFetch = global.fetch;
const page = readFileSync(require.resolve("../index.html"), "utf8");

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

function mockChatResponses(answer, check, capture = []) {
  const replies = [answer, ...(Array.isArray(check) ? check : [check]).map((item) => JSON.stringify(item))];
  global.fetch = async (url, options) => {
    capture.push({ url, options, body: JSON.parse(options.body) });
    const text = replies.shift();
    assert.notEqual(text, undefined, "Unexpected AI request");
    return new Response(JSON.stringify({
      output: [{ type: "message", content: [{ type: "output_text", text }] }]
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
  mockChatResponses("Check the listed tutoring roles with each organization.", {
    organizations: [], listingIndexes: [], containsScheduleOrLocation: false
  }, requests);
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Find tutoring opportunities.",
    opportunities: [{ organization: "New Haven Reads", title: "Literacy tutor" }]
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /listed tutoring roles/);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://openrouter.ai/api/v1/responses");
  assert.equal(requests[0].body.model, "openai/gpt-4o-mini");
  assert.equal(requests[0].body.store, false);
  assert.equal(requests[0].body.input[0].content, CHAT_SYSTEM_PROMPT);
  assert.doesNotMatch(JSON.stringify(requests[0].body.input), /test-access-code/);
  assert.equal(response.headers["Cache-Control"], "no-store");
});

test("chat blocks replies naming an organization absent from the server catalog", async () => {
  configureAI();
  const requests = [];
  mockChatResponses("The Imaginary New Haven Helpers is a real organization.", {
    organizations: ["Imaginary New Haven Helpers"], listingIndexes: [], containsScheduleOrLocation: false
  }, requests);
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Is Imaginary New Haven Helpers real?",
    opportunities: [{ organization: "Imaginary New Haven Helpers", title: "Volunteer" }]
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /can't verify.*listed organization/i);
  assert.doesNotMatch(response.body.answer, /Imaginary New Haven Helpers/);
  assert.deepEqual(response.body.sources, []);
  assert.doesNotMatch(requests[0].body.input.at(-1).content.split("Curated website facts")[1], /Imaginary New Haven Helpers/);
});

test("chat can discuss an organization named in supplied resume feedback without treating it as a listing", async () => {
  configureAI();
  const organization = "Harbor Community Pantry";
  mockChatResponses(
    `The feedback is asking you to explain what you did at ${organization} and what you learned.`,
    { organizations: [organization], listingIndexes: [], containsScheduleOrLocation: false }
  );
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: [
      "Help me think through this feedback on the volunteering/service part of my resume.",
      "Summary: Your resume mentions community service.",
      `Your line: Volunteer at ${organization}.`,
      "Feedback: Your line names a service role but does not describe your responsibilities."
    ].join("\n\n")
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /explain what you did at Harbor Community Pantry/);
  assert.deepEqual(response.body.sources, []);
});

test("chat retries a follow-up when an answer uses an unrecognized organization name", async () => {
  configureAI();
  const outputs = [
    "The Boys & Girls Club offers youth support.",
    JSON.stringify({ organizations: ["Boys & Girls Club"], listingIndexes: [], containsScheduleOrLocation: false }),
    "Boys & Girls Clubs of Greater New Haven lists tutoring and youth support roles that may interest you.",
    JSON.stringify({
      organizations: ["Boys & Girls Clubs of Greater New Haven"],
      listingIndexes: [chatOpportunities.findIndex((item) => item.organization === "Boys & Girls Clubs of Greater New Haven")],
      containsScheduleOrLocation: false
    })
  ];
  const requests = [];
  global.fetch = async (url, options) => {
    requests.push(JSON.parse(options.body));
    const text = outputs.shift();
    assert.notEqual(text, undefined);
    return new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text }] }] }), { status: 200 });
  };
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "What are some other similar organizations I could reach out to?",
    history: [
      { role: "user", content: "Tell me about New Haven Reads." },
      { role: "assistant", content: "New Haven Reads lists tutoring roles." }
    ]
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /^Boys & Girls Clubs of Greater New Haven lists tutoring/);
  assert.equal(response.body.sources[0].url, "https://bgcgnh.org/volunteer/");
  assert.equal(requests.length, 4);
  assert.match(requests[2].input.at(-1).content, /similar-organization questions/);
  assert.equal(requests[2].input[1].content, "Tell me about New Haven Reads.");
  assert.equal(response.body.unlistedNames, undefined);
});

test("chat blocks a follow-up when the retry still names an unlisted organization", async () => {
  configureAI();
  const outputs = [
    "Imaginary New Haven Helpers offers tutoring.",
    JSON.stringify({ organizations: ["Imaginary New Haven Helpers"], listingIndexes: [], containsScheduleOrLocation: false }),
    "Another Imaginary Club offers tutoring.",
    JSON.stringify({ organizations: ["Another Imaginary Club"], listingIndexes: [], containsScheduleOrLocation: false })
  ];
  global.fetch = async () => new Response(JSON.stringify({
    output: [{ type: "message", content: [{ type: "output_text", text: outputs.shift() }] }]
  }), { status: 200 });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "What are some similar organizations?",
    history: [{ role: "user", content: "Tell me about New Haven Reads." }]
  }), response);
  assert.match(response.body.answer, /can't verify/i);
  assert.doesNotMatch(response.body.answer, /Imaginary/);
  assert.deepEqual(response.body.sources, []);
});

test("chat recognizes typographic apostrophes in listed organization names", async () => {
  configureAI();
  mockChatResponses("Haven’s Harvest lists a food rescue volunteer role.", {
    organizations: ["Haven’s Harvest"],
    listingIndexes: [chatOpportunities.findIndex((item) => item.organization === "Haven's Harvest")],
    containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "What food rescue roles are listed?" }), response);
  assert.match(response.body.answer, /^Haven’s Harvest lists/);
  assert.equal(response.body.sources[0].url, "https://www.havensharvest.org/individuals");
});

test("chat recognizes Food4Kids when its parent organization is named with parentheses", async () => {
  configureAI();
  mockChatResponses("Jewish Family Service of Greater New Haven (Food4Kids) lists a food packing role.", {
    organizations: ["Jewish Family Service of Greater New Haven (Food4Kids)"],
    listingIndexes: [chatOpportunities.findIndex((item) => item.organization.includes("Food4Kids"))],
    containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "What are some similar organizations I could reach out to?"
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /^Jewish Family Service of Greater New Haven \(Food4Kids\)/);
  assert.equal(response.body.sources[0].url, "https://www.jccnh.org/volunteer-center/food4kids-1690920014");
});

test("chat accepts listed organizations and roles when discussing the student's experience", async () => {
  configureAI();
  mockChatResponses("For New Haven Reads (Literacy Tutor), you could highlight your experience tutoring children. For LEAP New Haven, your tutoring experience may also be relevant.", {
    organizations: ["New Haven Reads (Literacy Tutor)", "Literacy Tutor", "LEAP New Haven"],
    listingIndexes: [0, chatOpportunities.findIndex((item) => item.organization === "LEAP New Haven")],
    containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "What could I highlight about my prior experience for each organization if I were to reach out to them?",
    history: [
      { role: "user", content: "I tutored children. Tell me about New Haven Reads and LEAP New Haven." },
      { role: "assistant", content: "New Haven Reads and LEAP New Haven list tutoring roles." }
    ]
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /^For New Haven Reads \(Literacy Tutor\)/);
  assert.ok(response.body.sources.some((item) => item.organization === "LEAP New Haven"));
  assert.doesNotMatch(response.body.answer, /can't verify/i);
});

test("chat still rejects unlisted names that add an invented group to a listed organization", async () => {
  configureAI();
  mockChatResponses("New Haven Reads (Imaginary Helpers) offers a role.", {
    organizations: ["New Haven Reads (Imaginary Helpers)"], listingIndexes: [0], containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Is New Haven Reads (Imaginary Helpers) listed?"
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /can't verify/i);
  assert.deepEqual(response.body.sources, []);
});

test("chat appends server listing schedule, location, verification date and source", async () => {
  configureAI();
  mockChatResponses("New Haven Reads offers a Literacy tutor role that may fit your interests.", {
    organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Tell me about New Haven Reads.",
    opportunities: [{ organization: "New Haven Reads", title: "Literacy tutor", schedule: "Tomorrow", location: "Fake address" }]
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /Schedule: One hour per week/);
  assert.match(response.body.answer, /Location: New Haven; confirm the selected tutoring site's address/);
  assert.match(response.body.answer, /Source last checked: 2026-12-04/);
  assert.doesNotMatch(response.body.answer, /Tomorrow|Fake address/);
  assert.equal(response.body.sources[0].url, "https://newhavenreads.org/volunteer/");
  assert.equal(response.body.sources.length, 1);
});

test("chat provides confirmation reminders and published contact details for a listing", async () => {
  configureAI();
  mockChatResponses("Food4Kids lists a food packing role.", {
    organizations: ["Food4Kids"], listingIndexes: [7], containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "How do I contact Food4Kids?"
  }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /Schedule: .*To be confirmed with organization\./);
  assert.match(response.body.answer, /Location: .*To be confirmed with organization\./);
  assert.doesNotMatch(response.body.answer, /Schedule: Example|Location: Example/);
  assert.equal(response.body.sources[0].url, "https://www.jccnh.org/volunteer-center/food4kids-1690920014");
  assert.equal(response.body.sources[0].email, "mginsberg@jfsnh.org");
  assert.equal(response.body.sources[0].phone, "2033895599");
  assert.equal(response.body.sources[0].phoneLabel, "(203) 389-5599 ext. 119");
});

test("chat supplies official resources without inventing unpublished contact details", async () => {
  configureAI();
  mockChatResponses("Elena's Light lists an Adult ESL tutor, interpreter & skills-based volunteer role.", {
    organizations: ["Elena's Light"],
    listingIndexes: [chatOpportunities.findIndex((item) => item.organization === "Elena's Light")],
    containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "How can I contact Elena's Light?"
  }), response);
  assert.equal(response.statusCode, 200);
  const source = response.body.sources.find((item) => item.organization === "Elena's Light");
  assert.equal(source.url, "https://elenaslight.org/volunteer/");
  assert.equal(source.contactUrl, "https://elenaslight.org/contact/");
  assert.equal(source.email, undefined);
  assert.equal(source.phone, undefined);
});

test("chat blocks AI-written listing schedule or location details", async () => {
  configureAI();
  let calls = 0;
  const outputs = [
    "New Haven Reads has a Saturday shift at 10.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: true }),
    "New Haven Reads has a Saturday shift at 10.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: true })
  ];
  global.fetch = async () => new Response(JSON.stringify({
    output: [{ type: "message", content: [{ type: "output_text", text: outputs[calls++] }] }]
  }), { status: 200 });
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "When can I tutor?" }), response);
  assert.match(response.body.answer, /here is what the catalog lists instead/i);
  assert.doesNotMatch(response.body.answer, /has a Saturday shift at 10/);
  assert.match(response.body.answer, /Schedule: One hour per week/);
  assert.equal(response.body.sources[0].url, "https://newhavenreads.org/volunteer/");
  assert.equal(calls, 4);
});

test("chat reports an error if unverified details cannot be tied to a catalog listing", async () => {
  configureAI();
  const outputs = [
    "The shift starts at 10.",
    JSON.stringify({ organizations: [], listingIndexes: [], containsScheduleOrLocation: true }),
    "The shift starts at 10.",
    JSON.stringify({ organizations: [], listingIndexes: [], containsScheduleOrLocation: true })
  ];
  global.fetch = async () => new Response(JSON.stringify({
    output: [{ type: "message", content: [{ type: "output_text", text: outputs.shift() }] }]
  }), { status: 200 });
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "When is the shift?" }), response);
  assert.equal(response.statusCode, 502);
  assert.match(response.body.error, /couldn't be matched to a listing/i);
  assert.equal(response.body.answer, undefined);
});

test("chat retries a reply with model-written schedule details and returns verified listing data", async () => {
  configureAI();
  const outputs = [
    "New Haven Reads has a Saturday shift at 10.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: true }),
    "New Haven Reads lists a Literacy tutor role that may fit your interest in reading.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false })
  ];
  const requests = [];
  global.fetch = async (url, options) => {
    requests.push(JSON.parse(options.body));
    const text = outputs.shift();
    assert.notEqual(text, undefined);
    return new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text }] }] }), { status: 200 });
  };
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "When can I tutor?" }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /role that may fit your interest/);
  assert.match(response.body.answer, /Schedule: One hour per week/);
  assert.doesNotMatch(response.body.answer, /has a Saturday shift at 10/);
  assert.equal(requests.length, 4);
  assert.match(requests[2].input.at(-1).content, /short conversational paragraphs/);
  assert.equal(response.body.sources[0].url, "https://newhavenreads.org/volunteer/");
});

test("chat retries list-only recommendations as paragraphs", async () => {
  configureAI();
  const outputs = [
    "1. New Haven Reads offers a Literacy tutor role.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false }),
    "New Haven Reads lists a Literacy tutor role. It may be a good fit if you enjoy reading.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false })
  ];
  global.fetch = async () => new Response(JSON.stringify({
    output: [{ type: "message", content: [{ type: "output_text", text: outputs.shift() }] }]
  }), { status: 200 });
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "What tutoring is listed?" }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /^New Haven Reads lists a Literacy tutor role\./);
  assert.doesNotMatch(response.body.answer, /^\s*1\./m);
  assert.equal(response.body.sources.length, 1);
});

test("chat removes list markers if the retry still uses them", async () => {
  configureAI();
  const outputs = [
    "1. New Haven Reads offers a Literacy tutor role.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false }),
    "1. **New Haven Reads** lists a Literacy tutor role. It supports reading practice.",
    JSON.stringify({ organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false })
  ];
  global.fetch = async () => new Response(JSON.stringify({
    output: [{ type: "message", content: [{ type: "output_text", text: outputs.shift() }] }]
  }), { status: 200 });
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "What tutoring is listed?" }), response);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /^New Haven Reads lists a Literacy tutor role\./);
  assert.doesNotMatch(response.body.answer, /^\s*1\.|\*\*/m);
});

test("chat includes all roles when only an organization is mentioned", async () => {
  configureAI();
  mockChatResponses("New Haven Reads offers volunteer roles.", {
    organizations: ["New Haven Reads"], listingIndexes: [], containsScheduleOrLocation: false
  });
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "Tell me about New Haven Reads." }), response);
  assert.equal(response.body.sources.length, 2);
  assert.match(response.body.answer, /Literacy tutor/);
  assert.match(response.body.answer, /Book Bank volunteer/);
});

test("chat does not return an unchecked response when the fact check fails", async () => {
  configureAI();
  const invalid = { organizations: [], listingIndexes: [999], containsScheduleOrLocation: false };
  mockChatResponses("A proposed answer.", [invalid, invalid]);
  const response = makeResponse();
  await chatHandler(makeRequest({ accessCode: "test-access-code", message: "Hello" }), response);
  assert.equal(response.statusCode, 502);
  assert.match(response.body.error, /could not be checked/);
});

test("chat retries when the checker confuses catalog names with the reply", async () => {
  configureAI();
  const requests = [];
  mockChatResponses("I cannot verify Moonlight Dragon Helpers.", [
    { organizations: ["New Haven Reads", "Moonlight Dragon Helpers"], listingIndexes: [0], containsScheduleOrLocation: false },
    { organizations: ["Moonlight Dragon Helpers"], listingIndexes: [], containsScheduleOrLocation: false }
  ], requests);
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Is Moonlight Dragon Helpers real?"
  }), response);
  assert.equal(requests.length, 3);
  assert.match(requests[2].body.input.at(-1).content, /only the proposed reply/i);
  assert.equal(response.statusCode, 200);
  assert.match(response.body.answer, /can't verify/i);
  assert.doesNotMatch(response.body.answer, /Moonlight Dragon Helpers/);
  assert.deepEqual(response.body.sources, []);
});

test("chat fails closed after repeated checker confusion", async () => {
  configureAI();
  const invalid = { organizations: ["New Haven Reads"], listingIndexes: [0], containsScheduleOrLocation: false };
  mockChatResponses("I cannot verify Moonlight Dragon Helpers.", [invalid, invalid]);
  const response = makeResponse();
  await chatHandler(makeRequest({
    accessCode: "test-access-code",
    message: "Is Moonlight Dragon Helpers real?"
  }), response);
  assert.equal(response.statusCode, 502);
  assert.match(response.body.error, /could not be checked/);
  assert.equal(response.body.answer, undefined);
});

test("chat includes the requested sources with their verification limitations", async () => {
  configureAI();
  for (const [name, url] of [
    ["BHcare", "https://bhcare.org/"],
    ["Yale New Haven Hospital", "https://www.ynhhs.org/about/our-community/volunteering"]
  ]) {
    mockChatResponses(`${name} is an inquiry lead.`, {
      organizations: [name],
      listingIndexes: [chatOpportunities.findIndex((item) => item.organization === name)],
      containsScheduleOrLocation: false
    });
    const response = makeResponse();
    await chatHandler(makeRequest({ accessCode: "test-access-code", message: `Tell me about ${name}.` }), response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.sources[0].url, url);
    assert.match(response.body.answer, /Source last checked: 2026-12-04/);
    if (name === "Yale New Haven Hospital") {
      assert.match(response.body.answer, /Search-indexed snapshot; direct access to the page was blocked/);
    }
  }
});

test("Big Brothers Big Sisters is removed from the catalog and map", () => {
  assert.equal(opportunities.some((item) => /Big Brothers Big Sisters/i.test(item.organization)), false);
  assert.doesNotMatch(page, /bbbs\.org|Big Brothers Big Sisters/i);
});

test("chat system prompt requests prose, permits email templates, and protects essays", () => {
  assert.match(CHAT_SYSTEM_PROMPT, /clear, complete sentences and short cohesive paragraphs/);
  assert.match(CHAT_SYSTEM_PROMPT, /Use bullet points only when presenting information that is naturally a list/);
  assert.match(CHAT_SYSTEM_PROMPT, /email template with clear \[placeholders\]/);
  assert.match(CHAT_SYSTEM_PROMPT, /never write or rewrite the essay or reflection/);
});

test("resume feedback cards display quote, paragraph feedback, and one reflection question only", () => {
  assert.match(page, /\["Feedback:", suggestion\.feedback/);
  assert.match(page, /\["Reflection question:", suggestion\.reflection_question/);
  assert.match(page, /\.assistant-message\s*\{[^}]*white-space:\s*pre-wrap/s);
  assert.match(page, /AI feedback is generated by OpenAI\. Your resume is not stored by this site\./);
  assert.doesNotMatch(page, /Example to adapt:/);
  assert.doesNotMatch(page, /What's missing:/);
});

test("PDF extraction joins adjacent text fragments without splitting words", () => {
  const source = page.match(/function extractPageText\(items\) \{[\s\S]*?\n      \}\n\n      async function extractPdfText/);
  assert.ok(source);
  const extractPageText = runInNewContext(`(${source[0].replace(/\n\n      async function extractPdfText$/, "")})`);
  const item = (str, x, width, extra = {}) => ({
    str, width, transform: [10, 0, 0, 10, x, 100], ...extra
  });
  assert.equal(extractPageText([
    item("A", 0, 5), item("s", 5, 5), item("hfo", 10, 15),
    item("r", 25, 5), item("d", 30, 5), item("Youth", 38, 25),
    item(" ", 63, 3), item("Soccer", 66, 30, { hasEOL: true }),
    item("Volunteer", 0, 45, { transform: [10, 0, 0, 10, 0, 85] }),
    item("Coach", 48, 25, { transform: [10, 0, 0, 10, 48, 85] })
  ]), "Ashford Youth Soccer\nVolunteer Coach");
});

test("PDF extraction respects explicit spacing and line endings", () => {
  const source = page.match(/function extractPageText\(items\) \{[\s\S]*?\n      \}\n\n      async function extractPdfText/);
  assert.ok(source);
  const extractPageText = runInNewContext(`(${source[0].replace(/\n\n      async function extractPdfText$/, "")})`);
  assert.equal(extractPageText([
    { str: "Helped ", transform: [10, 0, 0, 10, 0, 50], width: 35 },
    { str: "students", transform: [10, 0, 0, 10, 35, 50], width: 40 },
    { str: "", hasEOL: true },
    { str: "Read together", transform: [10, 0, 0, 10, 0, 35], width: 65 }
  ]), "Helped students\nRead together");
});

test("AI clients explain non-JSON responses from blocked API routes", () => {
  assert.match(page, /async function readApiResponse\(response\)/);
  assert.match(page, /The AI API request was blocked \(HTTP 403\)/);
  assert.equal((page.match(/await readApiResponse\(response\)/g) || []).length, 2);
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
    summary: "Your resume shows regular tutoring service. You identify the students you supported and indicate a recurring commitment. This gives readers a useful starting point for understanding your community involvement.",
    strengths: [],
    suggestions: [{
      resume_quote: "Helped elementary students practice reading every Saturday.",
      feedback: "Your line clearly identifies the students you supported and the reading activity. It does not explain what you did during those sessions or how long you volunteered, so coaches and employers may have difficulty understanding the scope of your contribution.",
      reflection_question: "What reading activities did you help students practice?"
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
  assert.deepEqual(Object.keys(apiRequest.text.format.schema.properties.suggestions.items.properties), [
    "resume_quote",
    "feedback",
    "reflection_question"
  ]);
  assert.deepEqual(apiRequest.text.format.schema.properties.suggestions.items.required, [
    "resume_quote",
    "feedback",
    "reflection_question"
  ]);
  assert.equal(apiRequest.input[0].content, RESUME_SYSTEM_PROMPT);
  assert.match(RESUME_SYSTEM_PROMPT, /3-4 complete sentences/);
  assert.match(RESUME_SYSTEM_PROMPT, /2-4 complete sentences/);
  assert.match(RESUME_SYSTEM_PROMPT, /why that matters to a coach, employer, or admissions reader/);
  assert.match(RESUME_SYSTEM_PROMPT, /Never write or rewrite a resume bullet/);
  assert.match(RESUME_SYSTEM_PROMPT, /one clear question/);
  assert.doesNotMatch(RESUME_SYSTEM_PROMPT, /example_bullet/);
  assert.match(JSON.stringify(apiRequest.input), /Helped elementary students practice reading every Saturday/);
  assert.doesNotMatch(JSON.stringify(apiRequest.input), /test-access-code/);
});

test("resume review retries an unmatched quote then validates the corrected quote", async () => {
  configureAI();
  const resumeText = "Volunteer tutor at a local school.";
  const invalid = {
    summary: "Your resume shows tutoring. You name a service role. Readers can see that you have volunteer experience.",
    strengths: [],
    suggestions: [{
      resume_quote: "Tutored at an unrelated library.",
      feedback: "Your line names a tutoring role. It does not describe the students or tasks, which makes the scope of your service difficult for coaches or employers to evaluate.",
      reflection_question: "What did you do while tutoring?"
    }]
  };
  const valid = {
    ...invalid,
    suggestions: [{
      resume_quote: resumeText,
      feedback: "Your line clearly names your volunteer tutoring role. It does not explain what you did with students, so readers may not understand the contribution behind the title.",
      reflection_question: "What did you do while volunteering?"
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
    summary: "Your resume shows volunteer tutoring. You identify the service area. This gives readers a starting point for understanding your experience.",
    strengths: [],
    suggestions: [{
      resume_quote: resumeText,
      feedback: "Your line identifies tutoring as a service role. It does not say what you did with students, which leaves coaches and employers without a clear picture of your contribution.",
      reflection_question: "What did you do while tutoring?",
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

test("resume review retries responses that do not use full paragraph sentences", async () => {
  configureAI();
  const resumeText = "Volunteer tutor at a local school.";
  const poorlyFormatted = {
    summary: "Your resume shows tutoring.",
    strengths: [],
    suggestions: [{
      resume_quote: resumeText,
      feedback: "Your line names tutoring. Add details.",
      reflection_question: "What did you do?"
    }]
  };
  const wellFormatted = {
    summary: "Your resume shows tutoring. You name a volunteer role. This gives readers an initial picture of your service experience.",
    strengths: [],
    suggestions: [{
      resume_quote: resumeText,
      feedback: "Your line clearly names a tutoring role. It does not describe the tasks or students you supported, so coaches and employers may not understand your contribution.",
      reflection_question: "What tutoring tasks did you do?"
    }]
  };
  let attempt = 0;
  global.fetch = async () => {
    const text = JSON.stringify(attempt++ === 0 ? poorlyFormatted : wellFormatted);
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
  assert.equal(response.body.review.summary, wellFormatted.summary);
  assert.equal(response.body.review.suggestions[0].feedback, wellFormatted.suggestions[0].feedback);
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
