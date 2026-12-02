# Project Brainstorming

## Current idea: community service matching for college student-athletes

Build a website that helps college student-athletes discover community-service
opportunities in New Haven. Students provide:

- Their service interests.
- Days of the week and times they are generally available.
- How they can travel (public transit, driving/carpooling, walking/biking, or
  flexible; multiple options can be selected).

The website uses these preferences to surface organizations and roles that may
fit their schedules and interests, with travel questions to confirm before
signing up.

## First prototype scope

- Guided multi-select interests, weekly days, and time windows.
- Multi-select transportation options with relevant route/parking checks on
  results.
- A sourced starter catalog with current roles separated from inquiry leads
  where specific local openings are not confirmed.
- Transparent rules-based ranking, with unknown schedules clearly labeled.
- Responsive page that does not require an account or store a profile.
- Bookmark opportunities locally in the browser, with remove and clear
  controls.
- Add a private service journal and hours log, with listing shortcuts, manual
  entries, optional notes, and edit/delete controls. Treat hours as
  self-reported.
- Show verified organization contact actions when published; otherwise link to
  the official organization page.
- Show an interactive city map for verified organization addresses and
  published service locations. Keep locations without a confirmed address
  unpinned and tell students to verify their specific meeting site.
- Add a Welcome landing page that introduces the project and links to the
  profile, map, saved opportunities, service log, Service Coach, Resume Review,
  and Dwight Hall resources.
- Organize the app into separate in-site pages for the volunteer profile,
  organization map, and saved opportunities.
- Keep navigation compact in a side menu on wider screens, with a space-saving
  layout on mobile.
- Add a Dwight Hall at Yale page with official Yale service resources and
  contact information to support the goal of connecting the project with
  Yale's service community.

The prototype is a starting point for discovery, not a live volunteer
placement service. Openings and requirements must be verified with
organizations. No transit access, safety, commute, parking, or disability
accessibility claim should be presented as confirmed without research.
The map uses published street addresses, not verified shift-by-shift meeting
locations. It does not ask for or display a student's location.
The app's Welcome page, profile, map, saved list, service journal, AI tools,
and Dwight Hall resource page are separate hash-routed views in one HTML file,
not independent page documents.
The Dwight Hall page links to official volunteer, student group, event, and
interest-form resources. A Yale/Dwight Hall affiliation is a goal to pursue,
not a confirmed partnership; the site must not imply institutional approval
without permission.

The catalog also includes Big Brothers Big Sisters of Connecticut (local
affiliate and eligibility need confirmation), Urban Resources Initiative's
seasonal greenspace events, and Haven's Harvest food-rescue pickup/delivery
opportunities. URI's own map is linked for its distributed park sites;
Haven's Harvest routes and mentor meetings should not be pinned to one fixed
address without confirmation.
Elena's Light is also included as a New Haven-area inquiry lead for adult ESL
tutoring, interpreter, and skills-based volunteer roles; its schedule and
specific placement details should be confirmed with the organization.
The map links to Yale SOM Serves' opportunity directory as another discovery
source, but its dated listings must be checked with the organizations. A
seasonal Salvation Army Angel Tree inquiry is included, with no assumption that
the New Haven campaign or volunteer shifts are available in a given year.

## Questions to resolve

- How far beyond New Haven should the catalog reach?
- How should the site distinguish current open shifts from general volunteer
  opportunities?
- Which transportation details are most useful, and how can they be kept
  accurate?
- Which organizations and activities are most relevant to college students?
- What feedback and success criteria are expected for the class project?

## Additional feature ideas

The Service Coach and Resume Review are implemented. Ranked activity
preferences, student coordination, organization-posted slots, and AI-generated
plain-language listing summaries remain future ideas. The personal service
journal/hours log is also implemented.

### AI volunteer opportunity concierge

**Implemented as Service Coach (`#concierge`).** A student can ask in everyday
language about listed opportunities or reflect on service experiences. When
Ollama and the configured `qwen2.5:3b` model are running on the same computer,
the prompt is sent only to that local model. Chat history stays in page memory;
profile selections and private service-log entries are excluded unless the
student explicitly selects the per-reply option. The coach uses only the
curated catalog and optional shared context, links to official sources, avoids
claiming live openings, and coaches rather than writing complete essays or
emails. If local AI is unavailable, an on-device keyword/catalog helper runs
instead and is labeled as not AI-generated. Start the website with `node
server.js`; install Ollama and run `ollama pull qwen2.5:3b` for generative
responses. The local server binds to loopback and does not log or persist
request bodies.

### Resume scanner

**Implemented as Volunteer Resume Feedback (`#resume-review`).** Students can
select a text-based PDF (up to 8 MB, 30 pages, and 28,000 extracted characters).
PDF.js extracts text in the browser; detected emails, phone numbers, and street
addresses are redacted automatically. Extracted text stays in page memory and
is not shown for manual review; it is sent to local Ollama only after the
student chooses **Get feedback**. If fewer than 200 characters are extracted,
the page asks for a text-based PDF or pasted text. The PDF and service log are
not sent, and resume text/results are not stored. The model returns a brief
summary and up to five suggestions that quote the submitted text, include
reflection questions, and provide example bullets that improve and rephrase the
quoted lines using facts in the resume. Substantive words are checked against
the full resume with a small set of explicit verb-form/synonym matches;
copied, missing, or unsupported examples trigger one retry that asks the model
to add relevant facts from elsewhere in the resume. Still-unsupported examples
combine a nearby related volunteer role and activity when supported; when no
safe substantive example is possible, the page asks for more verified detail
instead of repeating the quote. Students are asked to verify each example
before adapting it.
Strengths remain in the JSON
response but are not displayed. The server requests Ollama JSON output,
validates it, and retries once if it is malformed, empty, has no suggestion
quote found in the resume, or uses third-person phrasing. A structurally valid
second response is returned even if its quotes still fail validation. The
browser validates quotes and logs how many suggestions it drops; if all are
dropped, it can show a reflection prompt anchored to an exact service-related
resume excerpt. Service-log comparison is done on-device and labeled
self-reported. **Talk this through** preloads the summary and suggestions into
the existing chat; the student chooses whether to send
them. PDF.js is fetched from cdnjs; resume contents are not sent to that CDN.

### AI plain-language opportunity summaries (future)

Offer a concise, easy-to-read version of each sourced opportunity, organized
around what volunteers do, time commitment, requirements, what to confirm, and
how to apply. Generate from reviewed catalog fields where possible, label the
summary as AI-generated, preserve uncertainty, and retain a direct link to the
official source. Do not imply that a shift is currently open or that a role is
accessible unless those details are verified.

### Personal service journal and hours log (implemented)

Students can record volunteer dates, hours, organization/activity, and optional
private notes either from an opportunity's “Log experience” action or by
manually entering a record on the fifth page, My Service Log. Entries can be
edited or deleted and are stored only in local browser storage on the current
device; there is no account, sync, or backup. Treat entries as student-authored
and hours as self-reported unless an organization explicitly verifies them.
Avoid collecting sensitive details. The log is private and is not shared with
organizations by default.

### Save and contact

- Implemented: students can bookmark opportunities in browser local storage,
  filter to saved listings, remove a bookmark, or clear saved items.
- Implemented: cards show published contact email/phone links for selected
  organizations and otherwise direct users to an official source page. Keep
  contact details current, distinguish a volunteer coordinator from general
  contact, and don't guess missing details.

### Rank preferred activity types

Ask students which types of service activities they prefer, potentially by
ranking them: pen-pal programs, food drives, essay writing, fundraising
support, workshops, and movie or game nights. Decide whether this is an ordered
ranking or selecting favorites. Use it to prioritize relevant, sourced
opportunities; don't imply a preferred activity is an open event until its
availability is confirmed.

### Plan with other students

Future idea requested by the user: students could optionally create profiles
and find peers who want to volunteer at the same time, making it easier to plan
activities together. This is not part of the current prototype. Start with an
organization-hosted group signup or shareable opportunity links if that meets
the need. If peer matching is pursued, require explicit opt-in, profile
visibility controls, only share the minimum scheduling information needed (not
full weekly availability), and do not expose personal contact details by
default. Accounts, moderation, reporting/blocking, privacy and safety policies,
and data-retention/deletion controls would be prerequisites before launch.

### Organization-posted slots and outreach

Organizations could submit volunteer slots or reach out to interested students.
This likely requires a backend, verified organization accounts, moderation,
clear eligibility and schedule fields, expired-slot handling, and update
reminders. Any direct outreach should require a student's explicit consent.
An interim approach is a manually curated catalog with official application
and contact links.

## Suggested feature order

1. Validate local bookmark behavior and contact links before the project demo.
2. Activity-interest preferences after deciding how preferences are expressed
   and adding sourced opportunity tags.
3. AI plain-language opportunity summaries generated only from reviewed
   catalog fields and clearly labeled with source/uncertainty.
4. Verified organization-submitted slots if backend scope and maintenance
   requirements are acceptable.
5. Defer opt-in student profiles, peer matching, direct messages, and
   organization outreach until consent, visibility, moderation, privacy, and
   safety requirements can be met.

## Previous idea (superseded)

The original concept was a personalized children's story app with a possible
long-term pediatric-hospital context. That concept and its prototype have been
set aside in favor of community-service matching.
