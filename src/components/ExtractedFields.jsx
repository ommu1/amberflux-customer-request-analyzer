import { useState, useEffect } from 'react';

const FIELD_LABELS = {
  customer_name: 'Customer / Contact Name',
  project_address: 'Project Address',
  project_type: 'Project Type',
  approximate_size: 'Approximate Size',
  requested_deadline: 'Requested Deadline',
  notes: 'Notes',
};

const REQUIRED_FIELDS = ['customer_name', 'project_address'];

export default function ExtractedFields({ result, onAccept }) {
  const { data, meta } = result;
  const [values, setValues] = useState(data);
  const [touched, setTouched] = useState({});

  useEffect(() => {
    setValues(data);
    setTouched({});
  }, [data]);

  const conflicts = meta?.conflicts || {};

  const errors = REQUIRED_FIELDS.filter((f) => !values[f] || String(values[f]).trim() === '');
  const canAccept = errors.length === 0;

  function handleChange(field, value) {
    setValues((v) => ({ ...v, [field]: value }));
    setTouched((t) => ({ ...t, [field]: true }));
  }

  function resolveConflict(field, chosenValue) {
    handleChange(field, chosenValue);
  }

  return (
    <div className="card">
      <h2>Extracted Information</h2>
      <p className="hint">
        Review and edit any field before accepting. Fields the AI could not determine
        are flagged - you'll need to fill those in yourself.
      </p>

      {Object.keys(FIELD_LABELS).map((field) => {
        const value = values[field];
        const confidence = meta?.confidence?.[field];
        const isUnknown = value === null || value === undefined || value === '';
        const hasConflict = !!conflicts[field];
        const isRequired = REQUIRED_FIELDS.includes(field);
        const showError = isRequired && touched[field] !== undefined ? false : isRequired && isUnknown;

        return (
          <div key={field} className="field-row">
            <label>
              {FIELD_LABELS[field]}
              {isRequired && <span className="required">*</span>}
              {isUnknown && <span className="badge badge-warn">Could not determine</span>}
              {confidence === 'low' && !isUnknown && (
                <span className="badge badge-low">Low confidence - please verify</span>
              )}
              {hasConflict && <span className="badge badge-conflict">Conflicting sources</span>}
            </label>

            {hasConflict && (
              <div className="conflict-box">
                <p>The email text and project metadata disagree on this field:</p>
                <div className="conflict-options">
                  <button
                    type="button"
                    className={values[field] === conflicts[field].fromText ? 'chip chip-selected' : 'chip'}
                    onClick={() => resolveConflict(field, conflicts[field].fromText)}
                  >
                    From email: "{conflicts[field].fromText}"
                  </button>
                  <button
                    type="button"
                    className={values[field] === conflicts[field].fromMetadata ? 'chip chip-selected' : 'chip'}
                    onClick={() => resolveConflict(field, conflicts[field].fromMetadata)}
                  >
                    From metadata: "{conflicts[field].fromMetadata}"
                  </button>
                </div>
              </div>
            )}

            <input
              type="text"
              value={value ?? ''}
              placeholder={isUnknown ? 'Not determined - please enter manually' : ''}
              onChange={(e) => handleChange(field, e.target.value)}
              className={isUnknown ? 'input input-empty' : 'input'}
            />
            {showError && <p className="error-text">This field is required before accepting.</p>}
          </div>
        );
      })}

      <button
        type="button"
        className="btn btn-primary"
        disabled={!canAccept}
        onClick={() => onAccept(values)}
        title={!canAccept ? 'Fill in required fields (Customer Name, Project Address) first' : ''}
      >
        Accept &amp; Continue
      </button>
      {!canAccept && (
        <p className="error-text">
          Required before continuing: {errors.map((f) => FIELD_LABELS[f]).join(', ')}
        </p>
      )}
    </div>
  );
}
