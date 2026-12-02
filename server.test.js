"use strict";

const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createServer } = require("./server");

let server;
let baseUrl;
let ollamaRequests = [];
let ollamaReplyQueue = [];
let ollamaTags = [{ name: "qwen2.5:3b" }];
let ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
let ollamaFailure = null;

async function mockOllama(url, options = {}) {
  if (url.endsWith("/api/tags")) {
    return new Response(JSON.stringify({ models: ollamaTags }), { status: 200 });
  }
  ollamaRequests.push({ url, options, body: JSON.parse(options.body) });
  if (ollamaFailure) {
    const failure = ollamaFailure;
    ollamaFailure = null;
    throw failure;
  }
  const reply = ollamaReplyQueue.length ? ollamaReplyQueue.shift() : ollamaReply;
  return new Response(JSON.stringify(reply), { status: 200 });
}

before(async () => {
  server = createServer({ fetchImpl: mockOllama });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("serves the app without caching", async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(html, /New Haven service coach/);
  assert.match(html, /Volunteer resume feedback/);
  assert.match(html, /Example to adapt:/);
  assert.match(html, /Verify every detail before using/);
  assert.doesNotMatch(html, /resume-progress|1 · Extract text|2 · Redact personal details|3 · Click Get feedback/);
  assert.match(html, /Choose Get feedback to send the redacted text only/);
  assert.match(html, /Paste your resume text/);
  assert.match(html, /function extractPageText\(items\)/);
  assert.match(html, /Math\.abs\(baseline - previousBaseline\) > 3/);
  assert.match(html, /function findRelatedServiceLogDetails\(suggestion, resumeText\)/);
  assert.match(html, /From your service log \(self-reported\):/);
  assert.doesNotMatch(html, /To make this stronger:/);
  assert.doesNotMatch(html, /\p{Emoji_Presentation}/u);
  const mainNavigation = html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)?.[0] || "";
  assert.doesNotMatch(mainNavigation, /dwight-hall/);
  assert.doesNotMatch(html, /dwight-hall-page|data-page-link="dwight-hall"/);
  assert.ok(html.indexOf("class=\"welcome-resource-note\"") < html.indexOf("Connect with Dwight Hall at Yale"));
  assert.ok(html.indexOf("Connect with Dwight Hall at Yale") < html.indexOf("id=\"profile-page\""));
  assert.doesNotMatch(html, /resume-preview|resume-strengths-section|What's working/);
  assert.match(html, /From your service log \(self-reported\)/);
});

test("rejects cross-origin calls before contacting Ollama", async () => {
  ollamaRequests = [];
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      Origin: "https://example.invalid",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ message: "Find tutoring", opportunities: [] })
  });
  assert.equal(response.status, 403);
  assert.equal(ollamaRequests.length, 0);
});

test("reports only the exact configured Ollama model as ready", async () => {
  ollamaTags = [{ name: "qwen2.5:14b" }];
  const response = await fetch(`${baseUrl}/api/status`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ready, false);
  ollamaTags = [{ name: "qwen2.5:3b" }];
});

test("sends the curated catalog and explicitly shared context to local Ollama", async () => {
  ollamaRequests = [];
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Can I tutor on Saturday?",
      opportunities: [{ organization: "New Haven Reads", title: "Literacy tutor" }],
      profile: { interests: ["education"], days: ["sat"] },
      serviceLog: [{ organization: "New Haven Reads", activity: "Tutoring", hours: 2 }],
      history: [{ role: "user", content: "I like reading." }]
    })
  });
  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /listed tutoring role/);
  assert.equal(ollamaRequests.length, 1);
  assert.equal(ollamaRequests[0].url, "http://127.0.0.1:11434/api/chat");
  const modelInput = ollamaRequests[0].body.messages.at(-1).content;
  assert.match(modelInput, /New Haven Reads/);
  assert.match(modelInput, /Tutoring/);
  assert.equal(ollamaRequests[0].body.stream, false);
});

test("requests volunteer-only JSON feedback without sending service-log data", async () => {
  ollamaRequests = [];
  const validReview = {
    summary: "Your resume shows recurring tutoring experience with a clear audience.",
    strengths: ["You identify the students you worked with."],
    suggestions: [
      {
        resume_quote: "Volunteer tutor at New Haven Reads",
        issue: "Your line names the role but not what you did during a session.",
        reflection_question: "What reading activity did you lead or support, and how did you help the students?",
        example_bullet: "Tutored with New Haven Reads as a volunteer."
      },
      {
        resume_quote: "Volunteer experience at a library",
        issue: "Your quote should be checked in the browser.",
        reflection_question: "What did you do?",
        example_bullet: "Tutored at New Haven Reads as a volunteer."
      }
    ]
  };
  ollamaReply = { message: { content: JSON.stringify(validReview) } };
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      resumeText: "Volunteer tutor at New Haven Reads\nSpring 2025",
      serviceLog: [{ organization: "Private Service Org", activity: "Tutoring", date: "2025-03-01", hours: 2 }]
    })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(Object.keys(payload.review), ["summary", "strengths", "suggestions"]);
  assert.deepEqual(payload.review, validReview);
  assert.equal(ollamaRequests.length, 1);
  const sentRequest = ollamaRequests[0];
  assert.deepEqual(sentRequest.body.format.required, ["summary", "strengths", "suggestions"]);
  assert.equal(sentRequest.body.stream, false);
  assert.equal(sentRequest.body.options.num_predict, 1_800);
  assert.equal(sentRequest.body.format.type, "object");
  assert.deepEqual(Object.keys(sentRequest.body.format.properties), ["summary", "strengths", "suggestions"]);
  assert.equal(sentRequest.body.format.properties.suggestions.minItems, 1);
  assert.equal(sentRequest.body.format.properties.suggestions.maxItems, 5);
  assert.deepEqual(sentRequest.body.format.properties.suggestions.items.required, [
    "resume_quote",
    "issue",
    "reflection_question",
    "example_bullet"
  ]);
  assert.match(sentRequest.body.format.properties.suggestions.items.properties.example_bullet.description, /facts explicitly stated in the resume/);
  assert.match(sentRequest.body.format.properties.summary.description, /beginning with You or Your/);
  assert.match(sentRequest.body.messages[0].content, /^You review the volunteering and community service parts of a student athlete's resume\./);
  assert.match(sentRequest.body.messages[0].content, /Start the summary, every strength, and every issue with 'You' or 'Your'/);
  assert.match(sentRequest.body.messages[0].content, /Never use the student's name/);
  assert.match(sentRequest.body.messages[0].content, /one concise, action-focused example_bullet/);
  assert.match(sentRequest.body.messages[0].content, /genuinely rephrased; it must not repeat the resume_quote/i);
  assert.match(sentRequest.body.messages[0].content, /Add substance by combining the quoted experience with relevant concrete facts stated elsewhere in the resume/i);
  assert.match(sentRequest.body.messages[0].content, /do not invent or infer hours, dates, counts, actions, roles, organizations, beneficiaries, or outcomes/);
  assert.match(sentRequest.body.messages.at(-1).content, /Volunteer tutor at New Haven Reads/);
  assert.match(sentRequest.body.messages.at(-1).content, /Address me directly as you\/your/);
  assert.match(sentRequest.body.messages.at(-1).content, /Ignore paid employment, education/);
  assert.doesNotMatch(sentRequest.body.messages.at(-1).content, /Private Service Org/);
  ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
});

test("retries unsupported examples and adds related facts elsewhere in the resume", async () => {
  ollamaRequests = [];
  const resumeQuote = "Volunteer tutor at New Haven Reads.";
  const resumeText = `${resumeQuote}\nHelped elementary students practice reading every Saturday for one semester.`;
  const improvedBullet = "Tutored elementary students in reading practice every Saturday for one semester at New Haven Reads.";
  ollamaReplyQueue = [{
    message: {
      content: JSON.stringify({
        summary: "Your resume shows recurring student support.",
        strengths: [],
        suggestions: [{
          resume_quote: resumeQuote,
          issue: "Your line does not describe how you helped students.",
          reflection_question: "What did you do to help the students?",
          example_bullet: "Improved reading fluency for 20 students through weekly tutoring."
        }]
      })
    }
  }, {
    message: {
      content: JSON.stringify({
        summary: "Your resume shows recurring student support.",
        strengths: [],
        suggestions: [{
          resume_quote: resumeQuote,
          issue: "Your line does not describe how you helped students.",
          reflection_question: "What did you do to help the students?",
          example_bullet: improvedBullet
        }]
      })
    }
  }];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.review.suggestions[0].example_bullet, improvedBullet);
  assert.equal(ollamaRequests.length, 2);
  assert.match(ollamaRequests[1].body.messages.at(-1).content, /combine the quoted experience with relevant concrete details stated elsewhere/);
  ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
});

test("combines a nearby service role and activity into a grounded fuller example", async () => {
  ollamaRequests = [];
  const resumeQuote = "Helped elementary students practice reading every Saturday for one semester.";
  const resumeText = `Volunteer tutor at New Haven Reads.\n${resumeQuote}`;
  const invalidReview = {
    summary: "Your resume shows volunteer tutoring at New Haven Reads.",
    strengths: [],
    suggestions: [{
      resume_quote: resumeQuote,
      issue: "Your line does not explain your tutoring approach.",
      reflection_question: "What did you do to help the students?",
      example_bullet: "Developed a structured reading program and tracked student progress."
    }]
  };
  ollamaReplyQueue = [
    { message: { content: JSON.stringify(invalidReview) } },
    { message: { content: JSON.stringify(invalidReview) } }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.review.suggestions[0].example_bullet, "Volunteer tutor at New Haven Reads, supporting elementary students in practicing reading every Saturday for one semester.");
  assert.equal(ollamaRequests.length, 2);
});

test("keeps a rephrased example bullet grounded in resume facts", async () => {
  const resumeQuote = "Volunteer tutor at New Haven Reads.";
  const exampleBullet = "Supported students with tutoring at New Haven Reads.";
  ollamaReply = {
    message: {
      content: JSON.stringify({
        summary: "Your resume shows volunteer tutoring at New Haven Reads.",
        strengths: [],
        suggestions: [{
          resume_quote: resumeQuote,
          issue: "Your line does not describe the tutoring work.",
          reflection_question: "What did you do while volunteering?",
          example_bullet: exampleBullet
        }]
      })
    }
  };
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: `${resumeQuote}\nHelped students.` })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.review.suggestions[0].example_bullet, exampleBullet);
  ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
});

test("allows numeric facts from elsewhere in the resume but rejects invented numbers", async () => {
  const resumeQuote = "Volunteer tutor at New Haven Reads.";
  const exampleBullet = "Tutored 12 students at New Haven Reads.";
  ollamaReply = {
    message: {
      content: JSON.stringify({
        summary: "Your resume shows volunteer tutoring at New Haven Reads.",
        strengths: [],
        suggestions: [{
          resume_quote: resumeQuote,
          issue: "Your line does not identify how many students you tutored.",
          reflection_question: "How many students did you support?",
          example_bullet: exampleBullet
        }]
      })
    }
  };
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: `${resumeQuote}\nTutored 12 students.` })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.review.suggestions[0].example_bullet, exampleBullet);
  ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
});

test("rephrases the source when the model omits an example bullet", async () => {
  ollamaRequests = [];
  const resumeQuote = "Volunteer tutor at New Haven Reads.";
  const improvedBullet = "Tutored elementary students in reading practice every Saturday for one semester at New Haven Reads.";
  ollamaReplyQueue = [{
    message: {
      content: JSON.stringify({
        summary: "Your resume shows volunteer tutoring at New Haven Reads.",
        strengths: [],
        suggestions: [{
          resume_quote: resumeQuote,
          issue: "Your line does not describe the tutoring work.",
          reflection_question: "What did you do while volunteering?"
        }]
      })
    }
  }, {
    message: {
      content: JSON.stringify({
        summary: "Your resume shows volunteer tutoring at New Haven Reads.",
        strengths: [],
        suggestions: [{
          resume_quote: resumeQuote,
          issue: "Your line does not describe the tutoring work.",
          reflection_question: "What did you do while volunteering?",
          example_bullet: improvedBullet
        }]
      })
    }
  }];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: `${resumeQuote}\nHelped elementary students practice reading every Saturday for one semester.` })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.review.suggestions[0].example_bullet, improvedBullet);
  assert.equal(ollamaRequests.length, 2);
  ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
});

test("never repeats the quote when no supported additional detail is available", async () => {
  ollamaRequests = [];
  const resumeQuote = "Volunteer tutor at New Haven Reads.";
  const repeatedReview = {
    summary: "Your resume shows volunteer tutoring at New Haven Reads.",
    strengths: [],
    suggestions: [{
      resume_quote: resumeQuote,
      issue: "Your line does not describe the tutoring work.",
      reflection_question: "What did you do while volunteering?",
      example_bullet: resumeQuote
    }]
  };
  ollamaReplyQueue = [
    { message: { content: JSON.stringify(repeatedReview) } },
    { message: { content: JSON.stringify(repeatedReview) } }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: resumeQuote })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.notEqual(payload.review.suggestions[0].example_bullet, resumeQuote);
  assert.match(payload.review.suggestions[0].example_bullet, /^More detail needed:/);
  assert.equal(ollamaRequests.length, 2);
});

test("retries one malformed resume response before returning valid JSON", async () => {
  ollamaRequests = [];
  ollamaReplyQueue = [
    { message: { content: "This is not JSON." } },
    {
      message: {
        content: JSON.stringify({
          summary: "Your service entry identifies a tutoring role.",
          strengths: [],
          suggestions: [{
            resume_quote: "Volunteer tutor at a local school.",
            issue: "Your line does not say what you did.",
            reflection_question: "What did you do while tutoring?",
            example_bullet: "Volunteered as a tutor at a local school."
          }]
        })
      }
    }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 200);
  assert.equal(ollamaRequests.length, 2);
  assert.match(ollamaRequests[1].body.messages.at(-1).content, /previous response was invalid/i);
});

test("retries when resume feedback has no usable suggestions", async () => {
  ollamaRequests = [];
  ollamaReplyQueue = [
    {
      message: {
        content: JSON.stringify({
          summary: "Your resume mentions tutoring.",
          strengths: [],
          suggestions: []
        })
      }
    },
    {
      message: {
        content: JSON.stringify({
          summary: "Your resume mentions tutoring.",
          strengths: [],
          suggestions: [{
            resume_quote: "Volunteer tutor at a local school.",
            issue: "Your line does not explain your tutoring responsibilities.",
            reflection_question: "What did you do to support the students?",
            example_bullet: "Volunteered as a tutor at a local school."
          }]
        })
      }
    }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.review.suggestions.length, 1);
  assert.equal(ollamaRequests.length, 2);
  assert.match(ollamaRequests[1].body.messages.at(-1).content, /at least one volunteer\/service suggestion/i);
  assert.match(ollamaRequests[1].body.messages.at(-1).content, /Begin the summary, each strength, and each issue with You or Your/);
});

test("retries when no suggestion quote appears in the resume", async () => {
  ollamaRequests = [];
  ollamaReplyQueue = [
    {
      message: {
        content: JSON.stringify({
          summary: "Your resume mentions tutoring.",
          strengths: [],
          suggestions: [{
            resume_quote: "Tutored students at a library",
            issue: "Your line could include more detail.",
            reflection_question: "What did you do?",
            example_bullet: "Tutored students at a library."
          }]
        })
      }
    },
    {
      message: {
        content: JSON.stringify({
          summary: "Your resume mentions tutoring.",
          strengths: [],
          suggestions: [{
            resume_quote: "Volunteer tutor at a local school.",
            issue: "Your line does not explain your tutoring responsibilities.",
            reflection_question: "What did you do to support the students?",
            example_bullet: "Volunteered as a tutor at a local school."
          }]
        })
      }
    }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 200);
  assert.equal(ollamaRequests.length, 2);
  assert.equal((await response.json()).review.suggestions[0].resume_quote, "Volunteer tutor at a local school.");
});

test("returns valid feedback for browser filtering after a second unmatched quote", async () => {
  ollamaRequests = [];
  const invalidQuoteReview = {
    summary: "Taylor has volunteered at a local school.",
    strengths: [],
    suggestions: [{
      resume_quote: "Tutored students at a library",
      issue: "The line could include more detail.",
      reflection_question: "How did Taylor help the students?",
      example_bullet: "Tutored students at a library."
    }]
  };
  ollamaReplyQueue = [
    { message: { content: JSON.stringify(invalidQuoteReview) } },
    { message: { content: JSON.stringify(invalidQuoteReview) } }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 200);
  assert.equal(ollamaRequests.length, 2);
  assert.equal((await response.json()).review.suggestions[0].resume_quote, "Tutored students at a library");
});

test("retries feedback that refers to the student by name instead of directly", async () => {
  ollamaRequests = [];
  ollamaReplyQueue = [
    {
      message: {
        content: JSON.stringify({
          summary: "Taylor has volunteered at a local school.",
          strengths: ["Taylor shows commitment."],
          suggestions: [{
            resume_quote: "Volunteer tutor at a local school.",
            issue: "The line does not explain the tutoring role.",
            reflection_question: "How did Taylor help the students?",
            example_bullet: "Volunteered as a tutor at a local school."
          }]
        })
      }
    },
    {
      message: {
        content: JSON.stringify({
          summary: "Your tutoring experience shows commitment.",
          strengths: ["You showed up consistently."],
          suggestions: [{
            resume_quote: "Volunteer tutor at a local school.",
            issue: "Your line does not explain your tutoring role.",
            reflection_question: "What did you do to help the students?",
            example_bullet: "Volunteered as a tutor at a local school."
          }]
        })
      }
    }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 200);
  const review = (await response.json()).review;
  assert.match(review.summary, /^(You|Your)\b/);
  assert.equal(ollamaRequests.length, 2);
  assert.match(ollamaRequests[1].body.messages.at(-1).content, /Never use the student's name or third-person pronouns/i);
});

test("shows a friendly error after the one allowed invalid-response retry", async () => {
  ollamaRequests = [];
  ollamaReplyQueue = [
    { message: { content: "Not JSON." } },
    { message: { content: JSON.stringify({ summary: "Missing required fields." }) } }
  ];
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 502);
  const payload = await response.json();
  assert.equal(payload.code, "LOCAL_MODEL_INVALID_RESPONSE");
  assert.match(payload.error, /couldn't format feedback correctly/i);
  assert.equal(ollamaRequests.length, 2);
  ollamaReply = { message: { content: "Try the listed tutoring role and confirm the current schedule." } };
});

test("rejects missing resume text without calling the model", async () => {
  const previousRequestCount = ollamaRequests.length;
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "" })
  });
  assert.equal(response.status, 400);
  assert.equal(ollamaRequests.length, previousRequestCount);
});

test("reports local model timeouts distinctly", async () => {
  ollamaFailure = Object.assign(new Error("Timed out."), { name: "TimeoutError" });
  const response = await fetch(`${baseUrl}/api/resume-review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resumeText: "Volunteer tutor at a local school." })
  });
  assert.equal(response.status, 504);
  const payload = await response.json();
  assert.equal(payload.code, "LOCAL_MODEL_TIMEOUT");
  assert.match(payload.error, /took too long to analyze your resume/i);
});
