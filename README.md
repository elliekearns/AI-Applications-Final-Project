# Next Play New Haven

Next Play New Haven is a website designed to help Yale student-athletes find New Haven volunteer opportunities that fit their interests, schedules, and transportation options. It includes a Service Coach grounded in a source-checked opportunity catalog and a Resume Review that gives feedback grounded in the resume text a student submits.

## Links

- **Live site:** [next-play-new-haven.vercel.app](https://next-play-new-haven.vercel.app) — ask the author for an access code to use the AI features.
- **Demo video:** [Project demo](https://drive.google.com/drive/folders/1m5kKsSazWMksjZvzSdlyECaf8ZRJOY1S?usp=drive_link)

## Features

The site has seven navigable views, all served from `index.html`:

1. **Welcome** — entry point to the tools.
2. **Volunteer Profile** — matches interests, availability, and travel options against the catalog.
3. **Organization Map** — shows confirmed location pins and links to directions.
4. **Saved Opportunities** — bookmarks listings in this browser.
5. **My Service Log** — records self-reported service activities and hours in this browser.
6. **Service Coach (AI)** — answers questions about listed opportunities and offers reflection or outreach-email coaching.
7. **Resume Review (AI)** — reviews service-related resume text without writing or rewriting resume content.

The Welcome view also includes a **Dwight Hall at Yale** resource section with links and contact information; it is not a separate navigable page.

## How it works

The browser sends AI requests to Vercel serverless functions in `api/`. Those functions call OpenRouter's Responses API, which runs the configured model. The API key and access-code check stay on the server.

The Service Coach uses the server-owned catalog in `lib/opportunities.js`, not opportunity data supplied by the browser. A second model request checks mentioned organizations and listing references against that catalog. The server blocks unlisted organization names and appends catalog schedules, locations, source-check dates, and links rather than relying on model-written listing details. This is a safeguard, not a guarantee that every AI error will be caught.

For Resume Review, PDF.js extracts text in the browser. The browser redacts detected email addresses, phone numbers, and street addresses before sending text after the student chooses **Get feedback**. The server requests strict JSON-schema output and checks resume quotes against the submitted text; the browser also removes suggestions whose quotes do not match. The PDF itself is not uploaded.

## Tech stack

- HTML, CSS, and browser JavaScript in a single-page `index.html`
- Node.js serverless functions deployed on Vercel; Node's built-in test runner
- OpenRouter Responses API with **`openai/gpt-4o-mini`**
- PDF.js 3.11.174 for browser-side PDF text extraction
- Leaflet 1.9.4 and OpenStreetMap for the interactive map
- A source-checked JavaScript opportunity catalog in `lib/opportunities.js`

The project has no application packages declared in `package.json`; the local Vercel CLI is invoked through `npx`.

## Repository layout

| Path | Purpose |
| --- | --- |
| `index.html` | Website UI, profile matching, map, local bookmarks and service log, and browser-side resume processing |
| `api/chat.js` | Service Coach endpoint |
| `api/resume-review.js` | Resume Review endpoint |
| `lib/opportunities.js` | Server-owned catalog of opportunities and source details |
| `lib/chat-grounding.js` | Checks Service Coach responses against the catalog |
| `lib/openrouter.js` | OpenRouter requests, model configuration, access-code checks, input limits, and resume-output validation |
| `scripts/local.js` | Starts Vercel's local development server |
| `test/api.test.js` | API, catalog-grounding, resume-validation, and browser-behavior tests |
| `package.json` | `npm run local` and `npm test` scripts |
| `.env.example` | Safe placeholders for the required local environment variables |
| `.gitignore` | Excludes local environment files, dependencies, and Vercel metadata |

## Setup

Prerequisites: Node.js 20.6 or newer (needed for the `--env-file` option used by the local script), an OpenRouter API key, and a Vercel account. `package.json` does not declare a Node.js engine version. The Vercel CLI is run with `npx`; a separate global install is not required.

```bash
git clone https://github.com/elliekearns/AI-Applications-Final-Project.git
cd AI-Applications-Final-Project
npm install
cp .env.example .env.local
```

Edit `.env.local` with your own values:

```dotenv
OPENROUTER_API_KEY=your_openrouter_api_key
ACCESS_CODE=replace_with_a_long_random_access_code
```

Do not commit `.env.local`. It is ignored by Git. The committed `.env.example` contains placeholders only.

## Running locally

```bash
npm run local
```

This loads `.env.local` and starts `vercel dev` through `scripts/local.js`. On the first run, `npx` may download the Vercel CLI; Vercel may ask you to sign in and link the project or create a local project link. If asked whether to pull environment variables into `.env.local`, choose **No** so your local file is not replaced. Open the local URL printed by Vercel, usually `http://localhost:3000`. AI features need both environment variables and the access code.

The non-AI pages can also be opened directly by opening `index.html`; API-backed AI features require the local Vercel server. PDF.js and map resources require an internet connection.

## Tests

```bash
npm test
```

The tests use Node's built-in test runner and mock network responses with `fetch`; they need no OpenRouter API key. They cover access-code and same-origin checks, request limits, catalog grounding and unlisted organizations, server-supplied listing details, resume JSON and quote validation, and selected browser-side behaviors.

## Deployment

Import this repository into Vercel and set `OPENROUTER_API_KEY` and `ACCESS_CODE` under **Project Settings → Environment Variables** for **Production**. Keep both values server-side; do not expose them in browser code. With Git integration enabled and `main` selected as the Production branch, pushes to `main` trigger a new Production deployment. Redeploy after changing environment variables.

## Reproducing the evaluation

- **Matching:** try fictional athlete profiles with different interests, weekly availability, and travel options. Compare the results and confirm that the page uses published catalog information rather than claiming live openings.
- **Resume Review:** create a text-based PDF with fictional service entries and synthetic personal details. Upload it, check that detected contact details are redacted in the browser, and review whether feedback quotes match the submitted text. Scanned/image-only PDFs are not supported.
- **Service Coach:** ask about a fictional organization, an invented shift or address, or an unverified current opening. Also try a prompt asking it to ignore the catalog. Check that it declines to verify unlisted claims or uses catalog-backed details. AI fact-checking can still miss errors.

## Privacy and security

- `OPENROUTER_API_KEY` is read from the server environment. AI requests require the server-configured `ACCESS_CODE`, and the access code is not forwarded to OpenRouter.
- Chat messages are limited to 2,000 characters, resume text to 15,000 characters, and request bodies to 120,000 characters. Resume PDFs are limited to 8 MB and 30 pages.
- The project sends requests to OpenRouter with `store: false`. Its server code does not log or persist submitted request content. Chat text and recent conversation history are sent to generate replies; profile and service-log context is sent only when the student opts in for that reply. Resume text is sent only after the student requests feedback, after browser-side redaction. The PDF file itself is not sent.
- The project cannot guarantee how OpenRouter or its selected model provider handles submitted content; review their current privacy terms before use.
- Chat history stays in page memory. Bookmarks and service-log entries are stored in browser `localStorage` on that device. Profile choices are not saved by the site. Resume text is not stored by the site.

## Limitations

Listings are not a live availability feed; schedules and openings can change and should be confirmed with organizations. Service-log hours are self-reported, not organization-verified. The project is not formally affiliated with Yale or Dwight Hall. AI responses can still contain mistakes, and location, transit, accessibility, or availability information may be incomplete. PDF.js and the interactive map require an internet connection.

## AI acknowledgments

Codex wrote most of the code from my specifications. Claude helped with planning, prompts, troubleshooting, and writing. The live AI features use OpenAI's `gpt-4o-mini` model through OpenRouter. The project idea, research, design decisions, and testing are mine (Ellie Kearns).
