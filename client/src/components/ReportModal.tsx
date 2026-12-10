import React, { useEffect, useState } from 'react';
import { X, Upload } from 'lucide-react';
import { ReportType } from '../types';

interface Props {
  initialType: ReportType;
  categories: string[];
  campusZones: string[];
  submitting: boolean;
  onClose: () => void;
  onSubmit: (formData: FormData) => Promise<void>;
}

export function ReportModal({
  initialType,
  categories,
  campusZones,
  submitting,
  onClose,
  onSubmit,
}: Props) {
  const [type, setType] = useState<ReportType>(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(categories[0] || 'Electronics');
  const [description, setDescription] = useState('');
  const [locationZone, setLocationZone] = useState(campusZones[0] || 'Main Library');
  const [eventDateTime, setEventDateTime] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [contactInfo, setContactInfo] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.append('type', type);
    fd.append('title', title);
    fd.append('category', category);
    fd.append('description', description);
    fd.append('locationZone', locationZone);
    fd.append('eventDateTime', new Date(eventDateTime).toISOString());
    fd.append('contactInfo', contactInfo);
    if (imageFile) {
      fd.append('image', imageFile);
    }

    try {
      await onSubmit(fd);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
      <div className="modal">
        <div className="modal-header">
          <h3 id="report-modal-title">
            {type === 'lost' ? 'Report a Lost Item' : 'Report a Found Item'}
          </h3>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="report-type">Report Type</label>
            <select
              id="report-type"
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as ReportType)}
            >
              <option value="lost">Lost Item (I lost something)</option>
              <option value="found">Found Item (I found something)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="report-title">Item Name</label>
            <input
              id="report-title"
              className="input"
              required
              minLength={3}
              maxLength={120}
              placeholder="e.g., Silver Hydro Flask 32oz or AirPods Pro Case"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="report-category">Category</label>
            <select
              id="report-category"
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="report-desc">Description</label>
            <textarea
              id="report-desc"
              className="textarea"
              rows={3}
              required
              minLength={10}
              maxLength={1000}
              placeholder="Color, brand, general condition. Keep one unique detail private if you found the item so owners can verify!"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="report-zone">Approximate Campus Zone</label>
            <select
              id="report-zone"
              className="select"
              value={locationZone}
              onChange={(e) => setLocationZone(e.target.value)}
            >
              {campusZones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="report-dt">Approximate Date &amp; Time</label>
            <input
              id="report-dt"
              type="datetime-local"
              className="input"
              required
              value={eventDateTime}
              onChange={(e) => setEventDateTime(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="report-contact">Secure Contact Method (Private)</label>
            <input
              id="report-contact"
              className="input"
              required
              minLength={4}
              maxLength={160}
              placeholder="e.g., alex.rivera@campus.edu or @alex_r"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
            />
            <p className="field-hint">
              Never shown publicly. Only unlocked after an authorized claim approval.
            </p>
          </div>

          <div className="field">
            <label htmlFor="report-image">Optional Photo (JPEG, PNG, WebP — max 5 MB)</label>
            <input
              id="report-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            />
            {imageFile && (
              <p className="field-hint">
                <Upload size={12} style={{ verticalAlign: 'middle' }} /> Selected: {imageFile.name} (
                {Math.round(imageFile.size / 1024)} KB)
              </p>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Running Detective Intake…' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
