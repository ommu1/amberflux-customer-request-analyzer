// aiService.js
//
// This module is the single boundary between the UI and "the AI".
// Every other component only ever talks to extractCustomerRequest() /
// getRecommendedAction() below - nothing else in the app knows or cares
// whether the response came from a real LLM call or a simulated one.
// That boundary is deliberate: it's what lets Section 3's scenarios
// (missing info, conflicting info, slow response, outright failure) be
// demonstrated reliably in a 2-hour take-home without needing a live,
// paid API key, while keeping the exact same code path a real API call
// would use.
//
// HOW TO WIRE UP A REAL LLM (kept intentionally simple):
//   1. Set VITE_OPENAI_API_KEY in a .env file.
//   2. Set SCENARIO = 'live' (or pick "Live API" in the UI dropdown).
//   3. callRealAI() below sends the prompt to OpenAI's
//      chat.completions endpoint and asks for strict JSON back.
// I did not hard-wire a paid key into this submission for obvious
// reasons - the mock path is what the app runs against by default so
// it's reviewable without any setup.

const SCENARIOS = {
  normal: 'normal',
  missing: 'missing',
  conflict: 'conflict',
  slow: 'slow',
  error: 'error',
  malformed: 'malformed',
  live: 'live',
};

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// A very small "extraction" heuristic used only so the mock has
// something plausible to return for arbitrary pasted text. A real
// implementation replaces this entirely with the LLM's response.
function fakeExtract(text) {
  const nameMatch = text.match(/contact\s+([A-Z][a-z]+)/i);
  const addressMatch = text.match(
    /at\s+(\d+[^,.\n]*(?:street|st|road|rd|avenue|ave)[^,.\n]*)/i
  );
  const sizeMatch = text.match(/(\d{2,5})\s*(?:sq\.?\s?ft|square\s?feet)/i);
  const deadlineMatch = text.match(
    /by\s+(next\s+\w+|\w+day|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i
  );

  return {
    customer_name: nameMatch ? nameMatch[1] : null,
    project_address: addressMatch ? addressMatch[1].trim() : null,
    project_type: /glass\s*floor/i.test(text)
      ? 'Glass flooring'
      : /skylight/i.test(text)
      ? 'Skylight'
      : null,
    approximate_size: sizeMatch ? `${sizeMatch[1]} sq ft` : null,
    requested_deadline: deadlineMatch ? deadlineMatch[1] : null,
    notes: null,
  };
}

/**
 * Extracts structured fields from a raw customer email/request.
 *
 * @param {string} rawText - the pasted customer email
 * @param {object} opts
 * @param {string} opts.scenario - one of SCENARIOS, controls mock behaviour
 * @returns {Promise<{data: object, meta: {confidence: object, raw: any}}>}
 */
export async function extractCustomerRequest(rawText, { scenario = SCENARIOS.normal } = {}) {
  if (scenario === SCENARIOS.live) {
    return callRealAI(rawText);
  }

  if (scenario === SCENARIOS.error) {
    await delay(1200);
    throw new AIServiceError(
      'The extraction service returned an error (simulated 502).',
      'SERVICE_ERROR'
    );
  }

  if (scenario === SCENARIOS.malformed) {
    await delay(1200);
    // Simulates the AI returning something that isn't valid JSON /
    // doesn't match the contract at all - the caller must not crash.
    return { __rawInvalid: '```json\n{ "customer_name": "Oops, this is not', __invalid: true };
  }

  if (scenario === SCENARIOS.slow) {
    await delay(9500); // within the 8-12s range described in the brief
  } else {
    await delay(700); // normal latency
  }

  if (scenario === SCENARIOS.missing) {
    return {
      data: {
        customer_name: null,
        project_address: null,
        project_type: 'Skylight',
        approximate_size: null,
        requested_deadline: null,
        notes: 'Customer referenced "the skylight project we discussed yesterday" with no further detail.',
      },
      meta: {
        confidence: {
          customer_name: 'low',
          project_address: 'low',
          project_type: 'medium',
          approximate_size: 'low',
          requested_deadline: 'low',
          notes: 'medium',
        },
      },
    };
  }

  if (scenario === SCENARIOS.conflict) {
    return {
      data: {
        customer_name: null,
        project_address: '42 King Street',
        project_type: null,
        approximate_size: null,
        requested_deadline: null,
        notes: null,
      },
      meta: {
        confidence: {
          project_address: 'medium',
        },
        // Simulated second source (e.g. attachment/project metadata)
        // disagreeing with the value the model read from the email body.
        conflicts: {
          project_address: {
            fromText: '42 King Street',
            fromMetadata: '48 King Street',
          },
        },
      },
    };
  }

  // normal path
  const extracted = fakeExtract(rawText);
  const confidence = Object.fromEntries(
    Object.entries(extracted).map(([k, v]) => [k, v ? 'high' : 'low'])
  );
  return { data: extracted, meta: { confidence } };
}

async function callRealAI(rawText) {
  const apiKey = import.meta.env.VITE_OPENAI_API_KEY;
  if (!apiKey) {
    throw new AIServiceError('No API key configured for live mode.', 'NO_API_KEY');
  }

  const systemPrompt = `You extract structured fields from customer emails.
Return ONLY valid JSON, no markdown fences, matching exactly this shape:
{
  "customer_name": string | null,
  "project_address": string | null,
  "project_type": string | null,
  "approximate_size": string | null,
  "requested_deadline": string | null,
  "notes": string | null
}
Use null for anything you cannot determine. Do not guess.`;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: rawText },
      ],
      temperature: 0,
    }),
  });

  if (!res.ok) {
    throw new AIServiceError(`AI service responded with ${res.status}`, 'SERVICE_ERROR');
  }

  const json = await res.json();
  const content = json.choices?.[0]?.message?.content ?? '';

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { __rawInvalid: content, __invalid: true };
  }

  const confidence = Object.fromEntries(
    Object.entries(parsed).map(([k, v]) => [k, v ? 'high' : 'low'])
  );
  return { data: parsed, meta: { confidence } };
}

/**
 * Recommended Action logic (Section 2).
 * Deliberately deterministic/rule-based rather than another AI call -
 * see Q2 in Section 5 for why: this is a business-rule decision over
 * a handful of known fields, which is exactly the case where
 * deterministic logic is more reliable, cheaper, and auditable than
 * asking an LLM to "decide".
 */
export function getRecommendedAction({
  existing_customer,
  project_value,
  documents_received,
  days_since_request,
}) {
  // existing_customer can be true, false, OR null (unknown - not yet
  // checked in CRM). Treating null as false would silently mislabel
  // unknown customers as brand-new leads, which is the specific trap
  // the brief calls out.
  if (existing_customer === null || existing_customer === undefined) {
    return {
      action: 'Review customer status',
      reason:
        'We don\'t yet know whether this is an existing customer (the field came back null, not false). That needs to be confirmed in the CRM before any downstream action is decided, since existing vs. new customers are usually handled differently.',
      confidence: 'Needs review',
    };
  }

  if (!documents_received && days_since_request >= 2) {
    return {
      action: 'Request missing documents',
      reason: `Required documents haven't been received and it's been ${days_since_request} day(s) since the request came in - waiting longer risks losing the customer.`,
      confidence: 'High',
    };
  }

  if (project_value >= 50000) {
    return {
      action: 'Send to estimator',
      reason: `Project value ($${project_value.toLocaleString()}) is high enough that it should go to a human estimator rather than being auto-quoted.`,
      confidence: 'High',
    };
  }

  if (days_since_request >= 5) {
    return {
      action: 'Escalate for follow-up',
      reason: `${days_since_request} days have passed with no resolution - this is past the point where it should sit in a normal queue.`,
      confidence: 'Medium',
    };
  }

  return {
    action: 'Contact customer',
    reason: 'No blocking condition found; the standard next step is a direct follow-up with the customer.',
    confidence: 'Medium',
  };
}

export class AIServiceError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'AIServiceError';
    this.code = code;
  }
}

export { SCENARIOS };
