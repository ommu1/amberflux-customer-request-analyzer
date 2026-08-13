# Customer Request Analyzer

A small React + Vite app that extracts structured fields from a pasted
customer email, and recommends a next action based on backend context.
Built for the AmberFlux AI + Frontend Engineering Intern assignment.

## Setup & run

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually `http://localhost:5173`).

To build for production: `npm run build`, then `npm run preview`.

No environment variables or API key are required to run/review this app -
it runs against a built-in mock AI layer by default (see below).

## Approach

**Why a mock AI layer instead of a live API call.** The single most
important design decision here was putting one function,
`extractCustomerRequest()` in `src/api/aiService.js`, between the UI and
"the AI". Every component only ever calls that function - none of them
know or care whether the answer came from a real LLM or a simulated one.

I used that boundary to build a **scenario simulator** rather than a live
OpenAI call as the default path, for a practical reason: Section 3 of the
brief asks the app to demonstrably handle missing info, conflicting info,
a slow response, and an outright failure. If I wired up a real API key,
those scenarios would only show up whenever the model happened to behave
that way - not something you can reliably reproduce for a reviewer in a
few clicks. Instead there's a dropdown at the top of the app
("Demo mode") that deterministically triggers each scenario, so anyone
grading this can see, on demand:

- **Normal** - best-effort extraction from whatever text is pasted in.
- **Scenario A (missing info)** - fields come back `null`, flagged as
  "Could not determine" in the UI.
- **Scenario B (conflicting info)** - simulates the email text and
  project metadata disagreeing on the address, and the UI lets the user
  pick which source to trust.
- **Scenario C (slow AI)** - a ~9.5s delay, inside the loading state.
- **Scenario D (AI failure)** - throws a simulated service error.
- **Bonus: malformed response** - simulates the AI returning something
  that isn't valid JSON at all, to prove the app doesn't crash on it.

Swapping in a real model is intentionally a small change: `callRealAI()`
in `aiService.js` already calls OpenAI's chat completions endpoint with a
JSON-only system prompt, and gets used automatically if you set
`VITE_OPENAI_API_KEY` in a `.env` file and pick "Live API" as the
scenario. I didn't ship a working key with this submission, obviously.

**Editable, validated fields.** `ExtractedFields.jsx` renders every
extracted field as an editable input, badges anything the AI couldn't
determine, and requires Customer Name + Project Address to be filled in
before the user can accept and move on. This was a judgment call - I
picked those two as "must-have" fields since a quote can't realistically
proceed without knowing who to send it to and where the project is;
the assignment doesn't specify which fields are mandatory, so I made
that assumption explicit here.

**Recommended Action is deterministic, not another AI call.**
`getRecommendedAction()` is plain rule-based logic, not a second LLM
call. My reasoning is in Section 5, Q2 of the assignment doc, but the
short version: this is a small, well-defined decision over four known
fields, so a deterministic function is more reliable, cheaper, and
easier to explain to a customer-facing team than asking a model to
"decide" every time. The one deliberately-tricky part of this - handling
`existing_customer: null` - is handled explicitly as "unknown, needs a
human to check the CRM," rather than being coerced to `true` or `false`.

**Duplicate-submission guard.** `App.jsx` uses a ref-based in-flight flag
plus a disabled button while a request is running, so double-clicking
Analyze can't fire two calls or leave the UI in a confusing state.

**Error boundary.** Wrapped around the results section so that if
something downstream still throws despite the defensive checks, the rest
of the page stays usable rather than going blank.

## What I'd do differently with more time

- Add automated tests (the recommendation logic is pure and easy to unit
  test - I did check it manually against the sample payload and a few
  edge cases, but didn't wire up a test runner given the 2-hour scope).
- Persist in-progress edits (e.g. to localStorage) so a page refresh
  mid-review doesn't lose the user's edits.
- Add a proper toast/notification system instead of inline error cards.

## Files

```
src/
  api/aiService.js          - extraction + recommendation logic, scenario simulator
  components/ExtractedFields.jsx
  components/RecommendedAction.jsx
  components/ErrorBoundary.jsx
  App.jsx                   - wiring, loading/error states, duplicate-click guard
  App.css
```
