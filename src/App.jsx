import { useState, useRef } from 'react';
import { extractCustomerRequest, getRecommendedAction, SCENARIOS, AIServiceError } from './api/aiService';
import ExtractedFields from './components/ExtractedFields';
import RecommendedAction from './components/RecommendedAction';
import ErrorBoundary from './components/ErrorBoundary';
import './App.css';

const SAMPLE_EMAIL = `Hi, we need pricing for a glass flooring project at 125 Main Street, Boston. The project is approximately 800 sq ft. We would like the quote by next Friday. Please contact John regarding technical questions.`;

// Simulated backend payload from Section 2. In a real app this would
// come from an actual API call once the customer record is identified.
const BACKEND_CONTEXT = {
  existing_customer: null,
  project_value: 75000,
  documents_received: false,
  days_since_request: 3,
};

const SCENARIO_OPTIONS = [
  { value: SCENARIOS.normal, label: 'Normal (best effort extraction)' },
  { value: SCENARIOS.missing, label: 'Scenario A - Missing information' },
  { value: SCENARIOS.conflict, label: 'Scenario B - Conflicting information' },
  { value: SCENARIOS.slow, label: 'Scenario C - Slow AI (~9.5s)' },
  { value: SCENARIOS.error, label: 'Scenario D - AI/API failure' },
  { value: SCENARIOS.malformed, label: 'Bonus - Malformed/non-JSON response' },
];

export default function App() {
  const [text, setText] = useState(SAMPLE_EMAIL);
  const [scenario, setScenario] = useState(SCENARIOS.normal);
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [result, setResult] = useState(null);
  const [acceptedData, setAcceptedData] = useState(null);
  const [errorInfo, setErrorInfo] = useState(null);
  const inFlightRef = useRef(false);

  async function handleAnalyze() {
    if (inFlightRef.current) return; // guards against double-click / duplicate calls
    inFlightRef.current = true;
    setStatus('loading');
    setErrorInfo(null);
    setAcceptedData(null);

    try {
      const raw = await extractCustomerRequest(text, { scenario });

      // Defensive check: if the response doesn't look like what we
      // expect, treat it as a failure rather than rendering it and
      // risking a crash somewhere downstream (Q4).
      if (!raw || raw.__invalid || typeof raw.data !== 'object' || raw.data === null) {
        setStatus('error');
        setErrorInfo({
          message: "The AI returned a response we couldn't understand.",
          detail: raw?.__rawInvalid,
          code: 'MALFORMED_RESPONSE',
        });
        return;
      }

      setResult(raw);
      setStatus('success');
    } catch (err) {
      setStatus('error');
      if (err instanceof AIServiceError) {
        setErrorInfo({ message: err.message, code: err.code });
      } else {
        setErrorInfo({ message: 'An unexpected error occurred.', code: 'UNKNOWN' });
      }
    } finally {
      inFlightRef.current = false;
    }
  }

  const recommendation = acceptedData ? getRecommendedAction(BACKEND_CONTEXT) : null;

  return (
    <div className="app">
      <header>
        <h1>Customer Request Analyzer</h1>
        <p className="subtitle">Paste a customer email, extract the key details, and get a recommended next action.</p>
      </header>

      <div className="card">
        <label htmlFor="scenario-select" className="scenario-label">
          Demo mode (simulates AI behaviour described in Section 3 - swap for a real API call any time):
        </label>
        <select
          id="scenario-select"
          value={scenario}
          onChange={(e) => setScenario(e.target.value)}
          className="input"
        >
          {SCENARIO_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <label htmlFor="email-input" style={{ marginTop: '1rem', display: 'block' }}>
          Customer email / request
        </label>
        <textarea
          id="email-input"
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="input"
        />

        <button
          className="btn btn-primary"
          onClick={handleAnalyze}
          disabled={status === 'loading' || text.trim() === ''}
        >
          {status === 'loading' ? 'Analyzing…' : 'Analyze'}
        </button>
      </div>

      {status === 'loading' && (
        <div className="card loading-card" role="status" aria-live="polite">
          <div className="spinner" />
          <p>Analyzing the request… this can take up to 10-12 seconds.</p>
          <p className="hint">The Analyze button is disabled while this runs, so it can't be submitted twice.</p>
        </div>
      )}

      {status === 'error' && errorInfo && (
        <div className="card error-card" role="alert">
          <h2>We couldn't process this request</h2>
          <p>{errorInfo.message}</p>
          <p className="hint">
            You can try again, or edit the text and re-submit. If this keeps happening, the extraction service
            may be down - nothing you entered has been lost.
          </p>
          <button className="btn btn-secondary" onClick={handleAnalyze}>
            Try again
          </button>
        </div>
      )}

      {status === 'success' && result && !acceptedData && (
        <ErrorBoundary>
          <ExtractedFields result={result} onAccept={setAcceptedData} />
        </ErrorBoundary>
      )}

      {acceptedData && (
        <ErrorBoundary>
          <div className="card summary-card">
            <h2>Accepted Details</h2>
            <ul>
              {Object.entries(acceptedData).map(([k, v]) => (
                <li key={k}>
                  <strong>{k}:</strong> {v || <em>(not provided)</em>}
                </li>
              ))}
            </ul>
          </div>
          <RecommendedAction recommendation={recommendation} backendContext={BACKEND_CONTEXT} />
        </ErrorBoundary>
      )}
    </div>
  );
}
