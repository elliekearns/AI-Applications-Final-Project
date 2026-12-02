# Project Notes: Student-Athlete Community Service Matching

## Current project direction

Build a website that helps **college student-athletes** find community-service
opportunities in the New Haven area. The site asks about:

- Service interests.
- Days of the week and times the student is generally available.
- How the student can get to an opportunity (public transit, driving/carpooling,
  walking/biking, or flexible); students can select multiple options.

It then ranks a starter list of organizations and volunteer roles using
interest and published schedule overlap, and gives a travel-planning reminder
based on the student's transportation selection.

The concept is about discovery and fit, not a promise of placement. Volunteer
openings, age/eligibility requirements, locations, and schedules can change;
students should confirm them with each organization. There is no account,
cloud database, or hosted backend. An optional local Node server connects to
Ollama on the same computer for AI features. Profile choices are not saved;
opportunity bookmarks and service journal entries are stored locally in the
current browser.

## Prototype status

- [`index.html`](./index.html) is the responsive website; it can be opened
  directly for its non-AI features or served by [`server.js`](./server.js) for
  local AI requests.
- `server.js` binds only to `127.0.0.1:4173`, serves the app, and proxies
  prompts only to Ollama at `127.0.0.1:11434`; it does not log or persist
  request bodies. The default required model is `qwen2.5:3b`.
- Start the app with `node server.js`, then open `http://127.0.0.1:4173`.
  Install Ollama separately and run `ollama pull qwen2.5:3b` to enable
  generative responses. With Ollama or the model unavailable, the service coach
  uses a deterministic catalog helper and the resume scanner uses an on-device
  checklist; both are labeled as non-AI fallbacks.
- `node --test server.test.js` runs the focused local API tests. There are no
  npm dependencies or package install step.
- Students can select interests, days, time windows, and multiple transportation
  options.
- The result list has 25 listings across 20 organizations, including New
  Haven Reads, DESK, Boys & Girls Clubs of Greater New Haven, LEAP, Food4Kids,
  Loaves & Fishes, Tail To Paw, EMERGE Connecticut, United Way of Greater New
  Haven, BHcare, Yale New Haven Hospital, HAVEN Free Clinic, and other
  suggested organizations.
- Results are ranked by selected interests and schedule overlap when the
  opportunity publishes a regular schedule. Roles without a known schedule
  remain visible with a reminder to check current shifts.
- Each result includes organization details, a source link, and travel checks
  tailored to all selected transportation options.
- Students can bookmark any listing; bookmarks persist in this browser using
  `localStorage`, can be filtered, removed, or cleared, and are not sent to a
  server.
- Students can log a completed experience from an opportunity card or enter it
  manually on My Service Log (`#journal`). Each record includes an organization,
  activity/role, date, hours, and optional note; entries can be edited or
  deleted. They are self-reported, stored only in this browser's `localStorage`,
  and are not organization-verified.
- Result cards provide published email/phone actions for DESK, LEAP, Food4Kids,
  Loaves & Fishes, and United Way. For other organizations, the official source
  page is the contact starting point; no contact details are guessed.
- An interactive OpenStreetMap/Leaflet map shows only published addresses or
  service locations: New Haven Reads Book Bank (45 Bristol St), DESK's listed
  locations (260 and 266 State St, 57 Olive St, and New Haven Green), Loaves &
  Fishes (57 Olive St), and Food4Kids/Jewish Family Service (1440 Whalley Ave).
  Some pins overlap because the documented addresses are near each other.
  Accessible location buttons focus each marker; popups link to directions.
- New Haven Reads tutoring sites are not pinned to Bristol Street: its contact
  page lists additional tutoring locations without a complete street address
  for each. The map explicitly warns that role-specific meeting points can
  differ.
- A compact side menu offers a Welcome page (`#home`) with cards linking to
  every website resource, plus Volunteer Profile (`#profile`), Map
  (`#map`), Saved Opportunities (`#saved`), My Service Log (`#journal`), and
  Dwight Hall at Yale (`#dwight-hall`), Service Coach (`#concierge`), and
  Resume Review (`#resume-review`) pages within `index.html`; on small screens
  it becomes a compact two-column menu above the page content.
- The Dwight Hall page links to official volunteering, member-group, event,
  and interest-form resources and shows its published contact details. It
  explicitly says no formal Yale/Dwight Hall affiliation or partnership has
  been established; the user wants the project to be Yale-affiliated, which
  remains an aspiration to pursue, not a confirmed status.
- Map page links to URI's official distributed greenspace map, Haven's Harvest
  service area, and Big Brothers Big Sisters mentor information. These are
  program links, not fixed-address map pins.
- Catalog additions: Elena's Light has an inquiry listing for adult ESL tutoring,
  interpreters, and skills-based volunteer roles; its official volunteer page
  does not publish schedules, so students should confirm role availability,
  requirements, time commitment, and location. The page especially welcomes
  Farsi/Dari, Pashto, Arabic, and Spanish speakers.
- The Salvation Army New Haven Citadel has a seasonal Angel Tree inquiry
  listing. The local page does not confirm whether the campaign or volunteer
  shifts are available this season; students must ask the local corps.
- The Organization Map page links to Yale SOM Serves' ongoing-opportunities
  directory as an additional source. The directory includes dated and
  potentially historical postings, so its entries are not represented as
  current catalog opportunities without separate verification.
- Catalog additions: Big Brothers Big Sisters of Connecticut (local affiliate
  and availability unverified), Urban Resources Initiative (seasonal
  greenspace workdays and a Saturday garden role), and Haven's Harvest (food
  pickup/delivery routes in Greater New Haven).
- The prototype does not verify transit routes, parking, live availability, or
  a student's specific eligibility. It does not collect or save profile
  information; explicitly bookmarked opportunity identifiers and student-
  entered service log records are saved locally.
- **Service Coach:** Uses only the maintained opportunity catalog and,
  optionally, profile selections and service-log entries the student
  explicitly checks to share for that reply. Chat history stays in page memory
  and is cleared on reload or with the clear button. When local Ollama is
  ready, prompts go to that same-computer model only. The non-AI fallback uses
  simple keyword matching and reflection prompts. Neither mode checks live
  listings or writes complete essays/emails; generated advice is not a
  confirmed placement.
- **Resume Review:** Accepts text-based PDFs up to 8 MB and 30 pages and
  extracts at most 28,000 characters in the browser. The browser redacts
  detected email addresses, phone numbers, and street addresses. Extracted
  text stays in page memory and is not shown for manual review; it is sent only
  after the student chooses **Get feedback**. The PDF and service-log data are
  never sent. If fewer than 200 characters are extracted, the page offers a
  paste-text fallback. Local Ollama is the only AI provider; the resume is not
  stored. The server requests
  structured JSON, validates the exact response shape, and retries once on
  malformed output, non-second-person wording, or if no suggestion contains a
  resume-matching quote. A structurally valid second response is returned even
  if its quotes still fail validation; the browser drops unmatched suggestions
  and logs the count. If all suggestions are dropped, the browser may show one
  reflection prompt anchored to an exact service-related excerpt from the
  resume. Resume generation caps output and has an explicit timeout message.
  The browser displays up to five suggestions.
  The on-device service-log comparison is labeled self-reported. Feedback is
  volunteer-specific and addressed to the student as "you" rather than by
  name. It excludes a separate strengths section, asks students to improve
  their own writing, and includes an example bullet with each suggestion.
  PDF text is grouped into lines before analysis and displayed with line breaks
  preserved. If no grounded example can be produced, the generic fallback is
  not shown as an example; relevant nearby organization/activity details from
  the local service log may be displayed as self-reported context instead.
  Service-log details remain in the browser and are never sent to Ollama for
  resume review.
  Example bullets are prompted to improve and rephrase the quoted line.
  The model is asked to add relevant supporting details from elsewhere in the
  resume. Copied, missing, or unsupported examples trigger one retry;
  substantive words are checked against the full resume with a small set of
  explicit verb-form/synonym matches. Still-unsupported examples use a
  nearby related volunteer role plus activity when supported, otherwise a
  detail-needed prompt instead of repeating the quote. Students are told to
  verify details before adapting them. No score is shown.
  **Talk this through** preloads the current feedback into the existing chat;
  the student chooses whether to submit it.
- The PDF.js library and worker are loaded from cdnjs, so the browser needs
  internet access to use PDF extraction; the resume file/text is not sent to
  that CDN. Leaflet and map tiles also use external services.

## Remaining product features to consider

These remain ideas under consideration, not implemented features or final
scope. The service coach and resume review described above are implemented.

- **AI plain-language opportunity summaries:** Summarize sourced listing
  details into a consistent, easy-to-scan overview (role, time commitment,
  requirements, what to confirm, and how to apply). Keep a link to the source,
  label summaries as AI-generated, preserve uncertainty, and do not infer
  accessibility or live availability. Prefer generating from curated catalog
  fields rather than unsourced web content.
- **Personal service journal and hours log (implemented):** Students can record
  their own completed hours and optional notes from an opportunity card or
  manually on My Service Log. Entries are private to the current browser,
  self-reported rather than organization-verified, and editable/deletable.
  Avoid collecting unnecessary sensitive information; browser data is not
  backed up or shared across devices.
- **Bookmarks and contact actions (implemented):** Listings can be saved and
  filtered using browser-local storage, with per-listing remove and clear-all
  controls. Published contacts are shown for selected organizations; all other
  listings link to their official pages. Recheck contact details before
  deployment. A future shared-device context needs a clear-data option and
  privacy review.
- **Ranked event interests:** Let students express preferences for activity
  types such as pen-pal programs, food drives, essay writing, fundraising
  support, workshops, and movie/game nights. Clarify whether students rank
  these in order or select favorites; use preferences to rank tagged
  opportunities, not to imply an event is currently available. Only show an
  activity when supported by a sourced listing, and label unscheduled ideas as
  interest categories rather than open shifts.
- **Connecting students to plan together:** This could help students
  coordinate, and the user is interested in exploring student profiles as a
  future way to connect students who want to volunteer at the same time.
  Profiles, student discovery, messaging, and sharing availability are not
  implemented in the current prototype. A future version should use explicit
  opt-in and visibility controls, share only the minimum availability needed
  to coordinate (not a student's full weekly schedule), and never expose
  personal contact information by default. It would also require accounts,
  moderation, abuse reporting/blocking, privacy safeguards, retention/deletion
  controls, and clear expectations. Consider an organization-hosted group
  signup or team/community coordinator as a lower-risk first step.
- **Organization-posted slots or outreach:** This could keep the catalog
  current, but requires organization identity verification, an authenticated
  posting workflow, slot/eligibility fields, moderation or approval, expiry and
  update reminders, and a way to handle student inquiries responsibly. Avoid
  allowing organizations to directly contact students until students
  explicitly opt in and the platform has consent, data-retention, and
  safeguarding policies. A simpler interim step is a verified organization
  contact/application link and a manually maintained catalog.

### Suggested sequencing

1. Recheck published contact details and test local bookmarks across reloads.
2. Keep the local service coach and resume review grounded in provided data;
   verify local-model setup, privacy notices, and fallback labels. Plain-
   language opportunity summaries are still future scope.
3. Add/edit/delete and local persistence for the service log have been
   smoke-tested; verify keyboard access and consider export only if the project
   needs it.
4. Add activity-interest tags and rank preferences after defining the
   preference interaction and sourcing enough real activities.
5. Consider organization-submitted slots only after confirming the project
   needs a backend and establishing verification and moderation.
6. Treat opt-in student profiles and finding peers for shared volunteer times
   as a future feature. First determine whether organization-hosted group
   signups satisfy the need; do not build student matching or messaging before
   accounts, consent, visibility controls, moderation, and privacy safeguards
   are designed.

## Organization information used in the prototype

Details were checked against organization pages on November 14, 2026. They are
a research starter set, not a live feed. Listings with no published volunteer
schedule say so and direct students to confirm availability. Some organizations
are included as inquiry leads only, not as confirmed open placements.

- **New Haven Reads:** Its volunteer page lists literacy tutoring for grades
  1–12, a minimum age of 15, one hour per week, Monday–Friday 3–7 p.m. or
  Saturday 10 a.m.–2 p.m., and required training/orientation. The book bank
  listing describes one two-hour weekly shift on weekdays and notes limited
  opportunities.
  Source: <https://newhavenreads.org/volunteer/>
- **Elena's Light:** The official volunteer page lists adult ESL tutoring,
  interpreter opportunities, and volunteer/intern roles across program teams.
  It especially welcomes Farsi/Dari, Pashto, Arabic, and Spanish speakers; no
  regular shifts or specific location are published on that page.
  Sources: <https://elenaslight.org/volunteer/> and
  <https://elenaslight.org/contact/>
- **Yale SOM Serves:** Its ongoing-opportunities directory contains multiple
  New Haven and virtual leads, but the page also includes time-bound and
  historical/COVID-era descriptions. It is linked as a discovery resource, not
  treated as a live feed; confirm each listing with the source organization.
  Source: <https://groups.som.yale.edu/somserves/ongoing-service-opportunities/>
- **The Salvation Army · New Haven Citadel:** Added a seasonal Angel Tree
  inquiry based on the user's suggestion. The local corps page does not publish
  Angel Tree dates or confirm local volunteer roles; ask whether the campaign
  and shifts are available this season.
  Source: <https://www.salvationarmyusa.org/ct/new-haven/george-street-corps/>
- **New Haven Reads contact and map location:** Its contact page publishes the
  Book Bank address at 45 Bristol Street and separate contact details for
  volunteer questions; tutoring site names are listed separately.
  Source: <https://newhavenreads.org/contact/>
- **Downtown Evening Soup Kitchen (DESK):** Its volunteer page describes
  meal prep, receiving deliveries, organizing supplies, pantry/dinner service,
  and Drop-in Center roles at multiple Downtown New Haven locations. Shift
  details vary by opportunity and are listed on its current signup page.
  Source: <https://deskct.org/volunteer/>
- **Boys & Girls Clubs of Greater New Haven:** Its volunteer page lists youth
  tutoring, committees, outreach/administrative work, and maintenance
  projects; it asks volunteers to contact HR.
  Source: <https://bgcgnh.org/volunteer/>
- **LEAP New Haven:** Its volunteer page lists tutoring and program assistance,
  semester-long tutoring/workshop roles (minimum one hour weekly), library,
  development/finance, and event volunteer opportunities.
  Source: <https://www.leapforkids.org/volunteer-intern>
- **Food4Kids / Jewish Family Service of Greater New Haven:** The JCC volunteer
  page describes packing food bags for children during the school year and
  identifies Dr. Reginald Mayo Early Childhood School among the schools served.
  The United Way item for the Dr. Mayo pantry is not treated as a separate
  volunteer listing because the JCC page describes the corresponding Food4Kids
  program.
  Source: <https://www.jccnh.org/volunteer-center/food4kids-1690920014>
- **Loaves & Fishes New Haven:** Its site describes food, clothing, hygiene,
  and essential-resource support; its contact page publishes a volunteer
  email and New Haven address.
  Source: <https://loavesandfishesnh.com/contact/>
- **Map coordinates:** Published addresses were geocoded with OpenStreetMap
  Nominatim and displayed over OpenStreetMap tiles via Leaflet. Map data
  attribution is shown in the UI. Coordinates represent the published
  street-address point, not verified entrance, accessible route, or a specific
  shift meeting point.
- **Tail To Paw Animal Support:** It lists pet-supply drives, local events,
  outreach, social media, fundraising, and administrative support; it is not
  an animal shelter or rescue.
  Source: <https://www.tailtopaw.org/get-involved>
- **EMERGE Connecticut:** Its volunteer page invites volunteers and interns
  and asks about interests and availability; specific local roles are not
  listed in the page content.
  Source: <https://www.emergect.net/volunteer>
- **United Way of Greater New Haven:** Its volunteer page directs visitors to
  a bulletin for current community opportunities; it is an opportunity
  discovery link rather than a specific shift.
  Source: <https://www.uwgnh.org/volunteer>
- **My Very Own Blanket:** Its page describes blanket-making for children in
  foster care and participation by individuals/groups. A New Haven site or
  local delivery arrangement is not confirmed, so the listing is marked to
  verify local participation.
  Source: <https://www.myveryownblanket.org/get-involved.html>
- **The Connection, Friends Center for Children, and Salvation Army New Haven
  Citadel:** These were suggested as local leads, but their linked pages do
  not publish specific volunteer roles or schedules. The prototype presents
  them only as inquiries to confirm, not as known open placements.
  Sources: <https://www.theconnectioninc.org/>,
  <https://friendscenterforchildren.org/>, and
  <https://www.salvationarmyusa.org/ct/new-haven/george-street-corps/>
- **BHcare:** The suggested partnerships page could not be retrieved for
  independent verification during this update. It is included only as an
  inquiry lead; no individual volunteer role, schedule, or New Haven placement
  is claimed.
  Source: <https://bhcare.org/giving/partnerships/>
- **Yale New Haven Hospital:** Its volunteer page returned an access error
  during this update. The listing points to the supplied page but does not
  claim particular openings, eligibility, or schedules.
  Source: <https://www.ynhhs.org/about/our-community/volunteering>
- **HAVEN Free Clinic:** Dwight Hall describes HAVEN as a student-run primary
  care clinic serving uninsured adults and training health-professions
  students. The current public page does not confirm general volunteer
  eligibility for student-athletes outside health-professions programs; ask
  the clinic about non-clinical roles and eligibility.
  Source: <https://dwighthall.org/haven-free-clinic/>
- **Big Brothers Big Sisters:** The national site offers a Become a Big
  mentorship application. A Connecticut chapter site or current New Haven
  placement was not independently verified; confirm local affiliate,
  screening, and match availability.
  Source: <https://www.bbbs.org/become-a-big>
- **Dwight Hall at Yale:** Its site offers New Haven volunteering, student
  member groups, upcoming events, and an express-interest form. It lists
  dwighthall@yale.edu, (203) 432-2420, and 67 High Street, New Haven, CT 06511.
  The project should not represent itself as Yale- or Dwight Hall-affiliated
  until the institution confirms a relationship.
  Sources: <https://dwighthall.org/get-involved/>,
  <https://dwighthall.org/contact-us/>, and
  <https://dwighthall.org/member-groups-and-programs/>
- **Urban Resources Initiative (URI):** URI invites volunteers to sign up for
  community greenspace events and maps active locations. Its Get Involved page
  lists Botanical Garden of Healing volunteer sessions Saturdays 10 a.m.–noon
  during June and July; dates/openings should be checked on the current signup.
  Sources: <https://uri.yale.edu/get-involved> and
  <https://uri.yale.edu/maps/community-greenspace-sites-map>
- **Haven's Harvest:** Its home page says volunteers pick up donated food and
  deliver it to receiving organizations across Greater New Haven and other
  regions. Routes, times, and transportation requirements are not specified.
  Source: <https://www.havensharvest.org/>
- **Friends Center for Children** was already in the catalog; it remains a
  single inquiry-only listing and has not been duplicated.
- Scholarship Plus serves New York City students, and the USO page routes
  applicants to a location finder without confirming a New Haven-area center;
  neither is counted as a New Haven opportunity. New Haven Reads is already
  in the catalog.
- **Gather New Haven:** Its volunteer page currently says there are no
  opportunities at this time. Do not present it as an open placement unless
  the page is rechecked.
  Source: <https://gathernewhaven.org/volunteers/>

## Important assumptions and limitations

- The first audience is college student-athletes; no specific college,
  conference, team, or athlete-only program is assumed.
- "New Haven area" is not yet a defined radius or set of neighborhoods.
- Travel choices currently produce practical questions, not verified claims
  about transit access, safe walking routes, parking, or commute time. Transit
  and accessibility data must be checked before using it as a hard match
  criterion.
- The interactive map and OpenStreetMap tiles require an internet connection.
  If the Leaflet library does not load, the page displays a fallback status;
  no browser geolocation or student location is requested.
- The three top-level pages are hash-routed views in one HTML document, not
  separate standalone HTML files. Profile inputs/results, the map, saved
  opportunities, and Dwight Hall resources are separate navigable views.
- The prototype uses a hand-maintained starter catalog. It does not provide
  real-time openings or contact an organization's volunteer system.
- No personal details are requested. Availability and travel selections remain
  in the browser page only and are not saved. Explicit bookmarks are saved in
  local storage on the current device and can be cleared.
- The profile match ranking is a transparent rules-based baseline, not an AI
  model. The separate optional service coach and resume review use local
  Ollama, or clearly labeled deterministic fallbacks when it is unavailable.
- Before real-world use, confirm current information with organizations and
  consider consent, safety, accessibility, transportation, and volunteer
  eligibility requirements.

## Open questions

1. What geographic boundary should "New Haven area" cover?
2. Should the catalog include only opportunities with live open shifts, or also
   organizations that students can contact about future opportunities?
3. What commute-distance or transit-access criteria should count as a
   transportation match, and how will those details be verified?
4. Should students be able to export or share a saved list without exposing
   their profile or availability?
5. What course requirements, evaluation criteria, and deployment format apply?
6. How should the opportunity catalog be kept accurate: curated links,
   organization submissions, or another approach?
7. Should event interests be a ranked list or a choose-all-that-apply set?
8. For student coordination, would organization-hosted group opportunities
   solve the need without direct messaging between students?
9. If student profiles are added later, what information should be visible to
   other students, and should scheduling use proposed time slots rather than
   sharing full availability?
10. What consent, verification, moderation, and retention rules would be
   required before organizations can post slots or contact students?

## Evaluation ideas

- Try profiles with different interest and weekly schedule combinations and
  check whether the rank order and explanation make sense.
- Verify that bookmarks survive a reload, can be removed and cleared, and
  remain local to the current browser; check contact links and visible labels.
- Ask college students (not relying on real placements) whether the profile
  questions and match explanations are clear and useful.
- Test the mobile layout, keyboard access, screen-reader labels, and result
  announcements.
- Verify each displayed detail against its current organization page before a
  demo or public launch.

## Previous concept (superseded)

The project previously explored a personalized children's story app for
possible use in pediatric hospital settings. The existing handover describes
that earlier work. It is not the current project goal. No hospital deployment,
clinical use, or patient testing was undertaken.

## Handover

See [`HANDOVER.md`](./HANDOVER.md) for the current prototype summary and
recommended next steps.
