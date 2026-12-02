# Project Handover

## Current project

The project has pivoted from the children's story app to a website that helps
**college student-athletes** discover New Haven-area community-service
opportunities that fit their interests, weekly availability, and transportation
access.

## Files

- [`index.html`](./index.html) — self-contained, responsive matching prototype.
- [`api/chat.js`](./api/chat.js) and
  [`api/resume-review.js`](./api/resume-review.js) — Vercel serverless AI
  endpoints.
- [`lib/openrouter.js`](./lib/openrouter.js) — Responses API configuration,
  prompts, access-code check, and resume validation.
- [`test/api.test.js`](./test/api.test.js) — focused Node built-in API tests.
- [`README.md`](./README.md) — local setup and Vercel deployment instructions.
- [`AGENT.md`](./AGENT.md) — project decisions, verified starter listings,
  limitations, assumptions, and open questions.
- [`project_brainstorming.md`](./project_brainstorming.md) — current concept and
  initial scope.

The site has eight navigable in-app pages: **Welcome** (`#home`), **Volunteer
Profile** (`#profile`), **Organization Map** (`#map`), **Saved Opportunities**
(`#saved`), **My Service Log** (`#journal`), **Service Coach** (`#concierge`),
**Resume Review** (`#resume-review`), and **Dwight Hall at Yale**
(`#dwight-hall`). The Welcome page links to every tool. A compact side menu
provides navigation on wider screens and becomes a two-column menu on small
screens. These are views in the single `index.html` file rather than separate
HTML documents.

## Current prototype

The existing matching, map, bookmarks, service log, and resource pages can be
opened directly from `index.html`. For AI locally, create `.env.local` with
`OPENROUTER_API_KEY` and `ACCESS_CODE`, then run `npx vercel dev`. A student can
select interests, available days, usual time windows, and multiple travel options.
The page ranks 25 volunteer listings from 20 organizations based on interests
and published schedule overlap. Each result includes organization details, a
source link, and travel checks tailored to selected options.

## Service Coach and Resume Review

The Service Coach grounds recommendations in the site's curated opportunity
catalog and links to official organization sources. It does not check live
openings and coaches reflection rather than writing complete essays or emails.
Chat history is held only in page memory. Profile details and service-log
entries are excluded unless the student selects the per-reply option.

AI requests use OpenRouter's OpenAI-compatible Responses API with the
`openai/gpt-4o-mini` model configured once in `lib/openrouter.js`. Requests
require an `ACCESS_CODE` and `OPENROUTER_API_KEY` configured in the environment.
The serverless functions use `store: false` and do not log or persist request
content. User text is sent to OpenRouter and its selected model provider.

Resume Review takes text-based PDFs (maximum 8 MB, 30 pages, and 15,000
characters). PDF.js extracts text in the browser and the page redacts detected
email addresses, phone numbers, and street addresses. Extracted text stays in
page memory and is not shown for manual review; nothing is sent until students
choose **Get feedback**. If extraction returns under 200 characters, the page
asks them to use a text-based PDF or paste resume text. Only redacted text is
sent after the student provides the access code; neither the PDF nor
service-log data is sent, and resume text is not stored by this site.

The model returns a summary and up to three volunteer-focused suggestions,
each with an exact quote, feedback, a reflection question, and an example
resume bullet. Example bullets are prompted to improve and rephrase the quoted
line rather than repeat it, and to add relevant actions, audience, frequency,
duration, or scale stated elsewhere in the resume. If an example is copied,
missing, or uses unsupported substantive words, the server retries once with
that feedback. Substantive words are checked against the full resume with a
small set of explicit verb-form/synonym matches; any still-unsupported or
missing example combines a nearby related volunteer role with the activity
when the resume supports it. If no safe substantive example can be formed, the
page asks the student to add verifiable detail rather than repeating the quote.
PDF text is grouped into lines before analysis and the quoted resume line keeps
its line breaks in the feedback card. If an example is unavailable, the generic
fallback is not displayed as an example; relevant nearby organization/activity
details from the local service log can be shown as self-reported context. Service
log details remain browser-only and are not sent for resume review.
Strengths remain in the JSON response but are not displayed. Students are asked to verify each example
before adapting it. The server requests strict JSON-schema output, safely
validates it, caps generated output, and reports timeouts clearly. It retries
once for malformed output, missing suggestions, unmatched resume quotes, or
third-person phrasing. A structurally valid second response is returned even
if its quotes still fail validation. The browser checks each quote against the
submitted text (case/whitespace-insensitive), logs the number of dropped
suggestions, and can show a reflection prompt anchored to an exact
service-related excerpt if all suggestions are dropped. The service-log
comparison runs only in the browser and labels stored hours self-reported.
**Talk this through** opens the existing coach with the summary and suggestions
prefilled; it does not send that message until the student submits it. Feedback
is prompted to address the student as "you" instead of using their name. The
prompt prohibits unsupported facts in example bullets; students are reminded
to verify details. The UI has no score or separate strengths section.

PDF.js is loaded from cdnjs, so resume extraction requires internet access for
the library, but the resume file/text is not sent to cdnjs. The map also uses
Leaflet and OpenStreetMap services.

The catalog includes New Haven Reads, DESK, Boys & Girls Clubs of Greater New
Haven, LEAP, Food4Kids, Loaves & Fishes, Tail To Paw, EMERGE Connecticut,
United Way of Greater New Haven, My Very Own Blanket, The Connection, Friends
Center for Children, the Salvation Army New Haven Citadel, BHcare, Yale New
Haven Hospital, HAVEN Free Clinic, Big Brothers Big Sisters, Urban Resources
Initiative, Haven's Harvest, and Elena's Light. Elena's Light's official page
lists adult ESL tutoring, interpreter, and other skills-based roles; schedules,
specific requirements, and placement locations need confirmation. The
Salvation Army's Angel Tree is included only as a seasonal inquiry; local
availability is not confirmed. The map also links to the Yale SOM Serves
directory, whose dated postings should be checked for current availability.
Some entries
are inquiry leads rather than confirmed placements; listings say when the
schedule is unknown. My Very Own Blanket is not confirmed to have a local
site. Details are not live, and the prototype does not independently verify
transit routes, parking, or accessibility. Profile selections are not saved or
sent anywhere; saved opportunity bookmarks and service journal entries stay in
browser storage on this device. The log tracks student-entered organization,
activity, date, hours, and optional notes; hours are self-reported, not
organization-verified. Students can edit or delete records. There is no account,
server sync, or backup.

The page also has an interactive map using Leaflet and OpenStreetMap. It pins
only published locations: New Haven Reads Book Bank, DESK service/volunteer
sites, Loaves & Fishes, and Food4Kids/Jewish Family Service. Multiple DESK
sites cluster closely together; some organizations do not have a confirmed
address. The map does not locate the student, and role-specific meeting places
should be confirmed before travel. An internet connection is required for the
map tiles/library.
The map page also links to URI's own map of distributed greenspace sites and
program information for Haven's Harvest and Big Brothers Big Sisters; these
are not pinned to assumed single locations.

Students can bookmark results, filter the list to saved opportunities, remove
bookmarks, or clear them all. Bookmarks persist in browser `localStorage` on
the current device; availability and other profile choices are not saved.
Published email/phone actions are shown for selected organizations, while
other cards direct students to official source pages for contact details.

The Dwight Hall page links students to official volunteering, member-group,
event, and interest-form resources and lists published contact information.
The user wants the project to be Yale-affiliated, but no formal Yale or Dwight
Hall affiliation/partnership is established; the page states this clearly.

## Feature ideas and decisions

The user proposed bookmarks, organization contact details, student coordination,
ranked interest in activity types, organization-posted volunteer slots or
outreach, and AI features. Bookmarks, contact actions, the service journal,
local Service Coach, and Resume Review are implemented. AI-generated
plain-language listing summaries, student coordination, ranked activity
interests, and organization-posted slots remain future scope.

- Implemented: local-device bookmarks with remove/clear controls, plus
  published contact actions where verified and official-page links otherwise.
- Activity-interest ranking could personalize results for pen-pal programs,
  food drives, essay writing, fundraising support, workshops, and movie/game
  nights. These are preference categories, not confirmed current events.
- Student coordination has privacy and safety implications. Prefer an
  organization-hosted group signup or shareable opportunity link before
  building student accounts, discovery, or direct messaging. The user would
  like to explore opt-in profiles that help students coordinate volunteer
  times together as a future feature. Profiles and peer matching are not
  implemented; any future version needs visibility controls, minimal
  availability sharing, moderation, and privacy/safety safeguards.
- Organization-submitted slots need identity verification, moderation,
  expiration/update processes, and clear eligibility information. Direct
  organization outreach to students should require explicit opt-in and
  safeguards.
- AI-generated listing summaries remain future scope. They should use reviewed
  catalog fields, link to official sources, disclose AI use, and never invent
  accessibility or live-availability claims.
- Implemented: My Service Log lets students record an organization, activity,
  date, hours, and optional private note, either manually or from a listing's
  “Log experience” action. Entries can be edited or deleted and stay in this
  browser on this device. Hours are self-reported, not organization-verified;
  avoid sensitive details and explain that local browser data is not backed up
  or synced.

See the feature considerations and suggested sequencing in [`AGENT.md`](./AGENT.md)
and the expanded brainstorm in [`project_brainstorming.md`](./project_brainstorming.md).

## Work completed

- Read the previous handover and recorded the pivot away from the children's
  story concept.
- Clarified that the initial audience is college students.
- Built a working responsive profile-to-opportunity flow in `index.html`.
- Added browser-local bookmarks, a saved-only filter, and remove/clear controls.
- Added contact email/phone actions for published contacts on DESK, LEAP,
  Food4Kids, Loaves & Fishes, and United Way listings; other listings point to
  their official pages without guessed details.
- Added an interactive map with accessible location buttons and direction
  links for organizations with published street addresses or service sites.
- Added Big Brothers Big Sisters of Connecticut, Urban Resources Initiative
  (two sourced opportunity types), and Haven's Harvest. Their precise local
  mentor sites or food-rescue routes are not represented as fixed pins.
- Split the app into navigable volunteer-profile, map, saved-opportunities,
  service-log, and Dwight Hall views with hash navigation.
- Added a Dwight Hall at Yale resource/contact page. It links official
  volunteering, member-group, upcoming-event, and interest-form pages and
  avoids claiming a formal project affiliation.
- Reworked the page links into a compact side menu on wider screens and a
  compact two-column navigation menu on small screens.
- Added a fifth page, My Service Log, with listing-to-log shortcuts, manual
  entries, self-reported hour totals, optional notes, and edit/delete controls.
  Journal records are persisted locally in the current browser only.
- Added Elena's Light as an inquiry listing for ESL tutoring, interpreter, and
  skills-based volunteer roles, based on its official volunteer page.
- Added a seasonal Angel Tree inquiry under the New Haven Salvation Army
  Citadel and linked Yale SOM Serves as an additional opportunity directory.
  The directory includes historical/dated posts, and local Angel Tree
  availability is unconfirmed.
- Expanded the catalog to 25 listings across 20 organizations and added
  animal-welfare and arts/making interest filters.
- Added an OpenStreetMap/Leaflet map with six accessible location shortcuts,
  sourced pins, popups, and directions links. Confirmed map loads, location
  buttons open the expected popup, and 390px mobile layout has no horizontal
  overflow.
- Added BHcare, Yale New Haven Hospital, and HAVEN Free Clinic as
  verify-before-applying leads; retained Friends Center for Children once
  rather than duplicating it. Added a health and wellness interest.
- Excluded Scholarship Plus as NYC-focused, treated the Dr. Mayo school pantry
  link as part of Food4Kids rather than a separate volunteer role, and retained
  caveats for organizations whose pages do not confirm specific local shifts.
- Checked the listed role and schedule details against New Haven Reads and
  DESK's published volunteer pages on November 14, 2026.
- Updated the project notes and brainstorm to match the current direction.
- Migrated the Service Coach and Resume Review from local generation to
  access-code-protected Vercel functions using OpenRouter's Responses API.
- Added a Welcome landing page with cards linking to every website resource.
  The shared oversized slogan is no longer repeated on subpages.
- Added browser-side PDF text extraction with file/page/text limits, required
  consent, optional service-log context, structured text-only result rendering,
  and clear-results controls. PDF contents and chat history are not persisted.
- Added Vercel API handlers and focused Node tests for same-origin rejection,
  access-code checks, request limits, Responses API calls, and resume evidence
  filtering.
- Validated browser fallback matching and official source links. Tested a
  sample text-based PDF: evidence was extracted and shown in the non-AI
  checklist without sending resume text to the server.
- Added local Vercel CLI setup, deployment instructions, and ignored
  environment files. No API credentials are stored in the repository.

## Next steps

1. Decide what geographic area counts as "New Haven area."
2. Expand the organization catalog with sourced, current opportunities.
3. Define how transit, commute time, accessibility, and parking should affect
   matching; don't imply these are verified until they are.
4. Bookmark persistence across reloads, removal/clear behavior, and contact
   links have been tested; recheck contact details before a demo.
5. Service-log creation, editing, deletion, local persistence, and mobile
   layout have been smoke-tested; verify keyboard access before a demo.
6. Test interest/schedule ranking and the mobile and keyboard experience.
7. Confirm the course rubric and decide whether the prototype should remain
   static or use a backend/catalog-management workflow.
8. Resolve event-interest ranking and student/group coordination scope before
   building user accounts or messaging.
9. Configure `OPENROUTER_API_KEY` and `ACCESS_CODE` in local/Vercel
   environments before testing hosted AI requests.
10. Run `npm test` before changes to the API; verify
    keyboard/screen-reader usability and current data before a public demo.
