import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export default function BucketModal({ initialBucket, onClose, onSave }) {
  const isEditing = Boolean(initialBucket);
  const [name, setName] = useState(initialBucket?.name || '');
  const [description, setDescription] = useState(initialBucket?.description || '');
  const [targetUrl, setTargetUrl] = useState(initialBucket?.targetUrl || '');
  const [isActive, setIsActive] = useState(initialBucket?.isActive ?? true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const validate = () => {
    const errors = {};
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      errors.name = 'Bucket name must be at least 2 characters.';
    } else if (trimmedName.length > 80) {
      errors.name = 'Bucket name must be at most 80 characters.';
    }

    if (description.trim().length > 240) {
      errors.description = 'Description must be at most 240 characters.';
    }

    const trimmedUrl = targetUrl.trim();
    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors.targetUrl = 'Target URL must start with http:// or https://';
        }
      } catch {
        errors.targetUrl = 'Please enter a valid URL.';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate() || submitting) return;

    setSubmitting(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        targetUrl: targetUrl.trim(),
        isActive,
      });
    } catch (err) {
      if (Array.isArray(err.errors)) {
        const nextErrors = {};
        err.errors.forEach((item) => {
          nextErrors[item.field] = item.message;
        });
        setFieldErrors(nextErrors);
      } else {
        setFieldErrors({ form: err.message || 'Could not save bucket.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bucket-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="bucket-modal-title">
            {isEditing ? 'Edit Webhook Bucket' : 'Create Webhook Bucket'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {fieldErrors.form && (
              <div className="alert-banner" style={{ marginBottom: 14 }}>
                <span>{fieldErrors.form}</span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="bucket-name">
                Bucket Name *
              </label>
              <input
                id="bucket-name"
                type="text"
                className="input"
                placeholder="e.g. Payment Gateway Tests"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                maxLength={80}
              />
              {fieldErrors.name && <span className="form-error">{fieldErrors.name}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bucket-desc">
                Description
              </label>
              <textarea
                id="bucket-desc"
                rows={2}
                className="textarea"
                placeholder="Optional note about what sends webhooks here..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={240}
              />
              {fieldErrors.description && (
                <span className="form-error">{fieldErrors.description}</span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="bucket-target">
                Default Replay Target URL (Optional)
              </label>
              <input
                id="bucket-target"
                type="url"
                className="input mono"
                placeholder="https://example.com/webhooks/payments"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
              />
              <span className="form-hint">
                Pre-fills the target URL when replaying saved events.
              </span>
              {fieldErrors.targetUrl && (
                <span className="form-error">{fieldErrors.targetUrl}</span>
              )}
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Active — accept incoming webhook requests</span>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Bucket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
