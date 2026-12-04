# Next Play New Haven

A local-first website that helps student-athletes explore community-service
opportunities in the New Haven area. The Service Coach and Resume Review use
OpenRouter's OpenAI-compatible Responses API with the `openai/gpt-4o-mini` model.

## Run locally

1. Install Node.js 20.6 or newer and the Vercel CLI. You can run the CLI with
   `npx vercel` or install it with `npm install --global vercel`.
2. Create `.env.local` in the project root with these entries:

   ```dotenv
   OPENROUTER_API_KEY=your_openrouter_api_key
   ACCESS_CODE=choose_a_long_random_access_code
   ```

   Replace both example values with your own. Do not commit this file. The
   `.gitignore` excludes `.env` files.
3. Start the website and its API functions:

   ```bash
   npm run local
   ```

   This loads `.env.local` into the server process before starting Vercel.
   Restart the server after changing the file.
4. Open the local URL printed by Vercel, usually `http://localhost:3000`. Enter
   the access code in the Service Coach or Resume Review before requesting AI.

Run the API tests with `npm test`.

## Deploy to Vercel

Import the Git repository into Vercel and deploy the project from its root.
In **Project Settings → Environment Variables**, set the following for the
environments where the site will run:

- `OPENROUTER_API_KEY`: your OpenRouter API key.
- `ACCESS_CODE`: the access code you want to share with site users.

Keep both values server-side; do not prefix them with `NEXT_PUBLIC_` and do not
put them in client-side code. Redeploy after changing environment variables.
Vercel serves `index.html` and deploys the handlers in `/api` as serverless
functions.

## AI and privacy behavior

- The API key is used only by the Vercel functions. Requests require the
  server-configured access code and accept same-origin requests only.
- Resume PDFs are read and redacted in the browser; the PDF itself is never
  uploaded. Only the redacted extracted/pasted text is sent after **Get
  feedback**. Resume text is limited to 15,000 characters, and chat messages
  are limited to 2,000 characters.
- The server does not log or persist request content. Responses API calls set
  `store: false`; content is sent to OpenRouter and its selected model provider
  to generate the response.
- Resume feedback uses structured JSON, checks quoted text against the
  submitted resume, and returns at most three suggestions. The summary is a
  3-4 sentence paragraph; each suggestion has a 2-4 sentence explanation and
  one reflection question. The AI does not write or rewrite resume text.
- Chat history stays in the current page and is only sent as context with a
  chat request. Service-log/profile details are included only when the user
  explicitly checks the context option.
- Chat uses the server-owned catalog in `lib/opportunities.js`, not listings
  supplied by the browser. A second AI request identifies organization names
  and listing references; the server checks identified names against the
  catalog and blocks unlisted names or listing schedule/location claims. It
  retries a response with an unrecognized name when that name wasn't the
  subject of the question, then checks the replacement before showing it.
  If a regenerated response still includes model-written schedule or location
  details, it shows the matching catalog details instead of the generated
  explanation.
  Listing schedules, locations, source-check dates, and links are appended
  from the catalog, with confirmation reminders and published email or phone
  contacts where available. Dates describe the documented source check, not
  current availability. The hospital page was checked through a search-indexed
  snapshot because direct access was blocked; its listing remains an inquiry.
  The catalog's other official sources were reviewed on December 4, 2026.
  DESK's volunteer page has conflicting phone numbers, so the listing directs
  users to its volunteer email instead. Openings and schedules can change;
  confirm them with each organization.
  The Volunteer Profile page has a separate directory for browsing all
  organizations without completing the profile.
  AI-based identification is imperfect and cannot guarantee that all invented
  names or factual errors are detected. Confirm information with the source.
- Chat responses are prompted as concise, conversational paragraphs. The coach
  may provide outreach-email templates with fill-in placeholders, but it does
  not write or rewrite essays or reflections.
