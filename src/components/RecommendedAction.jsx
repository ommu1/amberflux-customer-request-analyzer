import { useState } from 'react';

const ACTIONS = [
  'Contact customer',
  'Request missing documents',
  'Send to estimator',
  'Review customer status',
  'Escalate for follow-up',
];

export default function RecommendedAction({ recommendation, backendContext }) {
  const [status, setStatus] = useState('pending'); // pending | accepted | changed
  const [chosenAction, setChosenAction] = useState(recommendation.action);
  const [showOptions, setShowOptions] = useState(false);

  function accept() {
    setChosenAction(recommendation.action);
    setStatus('accepted');
    setShowOptions(false);
  }

  function change(action) {
    setChosenAction(action);
    setStatus('changed');
    setShowOptions(false);
  }

  return (
    <div className="card">
      <h2>Recommended Action</h2>

      <details className="context-details">
        <summary>Backend context used for this recommendation</summary>
        <ul className="context-list">
          <li>
            existing_customer:{' '}
            <code>
              {backendContext.existing_customer === null
                ? 'null (unknown)'
                : String(backendContext.existing_customer)}
            </code>
          </li>
          <li>project_value: <code>${backendContext.project_value.toLocaleString()}</code></li>
          <li>documents_received: <code>{String(backendContext.documents_received)}</code></li>
          <li>days_since_request: <code>{backendContext.days_since_request}</code></li>
        </ul>
      </details>

      <div className="recommendation-box">
        <div className="rec-row">
          <span className="rec-label">Recommended Action</span>
          <span className="rec-value">{recommendation.action}</span>
        </div>
        <div className="rec-row">
          <span className="rec-label">Reason</span>
          <span className="rec-value">{recommendation.reason}</span>
        </div>
        <div className="rec-row">
          <span className="rec-label">Confidence / Needs Review</span>
          <span
            className={
              recommendation.confidence === 'Needs review'
                ? 'badge badge-warn'
                : recommendation.confidence === 'High'
                ? 'badge badge-ok'
                : 'badge badge-low'
            }
          >
            {recommendation.confidence}
          </span>
        </div>
      </div>

      {status === 'pending' && (
        <div className="btn-row">
          <button className="btn btn-primary" onClick={accept}>
            Accept Recommendation
          </button>
          <button className="btn btn-secondary" onClick={() => setShowOptions(true)}>
            Change Recommendation
          </button>
        </div>
      )}

      {showOptions && (
        <div className="options-box">
          <p>Choose a different action:</p>
          {ACTIONS.map((a) => (
            <button key={a} className="chip" onClick={() => change(a)}>
              {a}
            </button>
          ))}
        </div>
      )}

      {status !== 'pending' && (
        <p className="confirmation">
          {status === 'accepted' ? 'Accepted: ' : 'Changed to: '}
          <strong>{chosenAction}</strong>
          {status === 'changed' && ' (overriding the AI/rule-based suggestion - this gets logged for review.)'}
        </p>
      )}
    </div>
  );
}
