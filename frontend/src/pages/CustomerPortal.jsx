import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/common/Button.jsx';
import { Card } from '../components/common/Card.jsx';
import { Input } from '../components/forms/Input.jsx';
import { Textarea } from '../components/forms/Textarea.jsx';
import { getPortalInfoRequest, submitPortalComplaintRequest } from '../services/v2.service.js';

export function CustomerPortal() {
  const { orgSlug } = useParams();
  const [org, setOrg] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [form, setForm] = useState({
    customer_name: '',
    customer_contact_name: '',
    customer_contact_email: '',
    customer_contact_phone: '',
    part_number: '',
    batch_number: '',
    defect_category: '',
    defect_description: '',
    rejected_quantity: '',
    measurement_value: '',
    measurement_unit: 'mm',
    tolerance_min: '',
    tolerance_max: '',
    shipment_reference: ''
  });
  const [file, setFile] = useState(null);

  useEffect(() => {
    getPortalInfoRequest(orgSlug)
      .then((res) => setOrg(res.data?.organization))
      .catch((err) => setError(err.message || 'Customer complaint portal unavailable.'));
  }, [orgSlug]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (String(v).trim() !== '') fd.append(k, v);
      });
      if (file) fd.append('file', file);
      const res = await submitPortalComplaintRequest(orgSlug, fd);
      setConfirmation(res.data);
    } catch (err) {
      setError(err.message || 'Unable to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg)', padding: '32px 16px' }}>
      <div style={{ maxWidth: '720px', margin: '0 auto' }}>
        <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ marginBottom: '4px' }}>
              {org ? `${org.name} — Quality Complaint Portal` : 'Supplier Quality Complaint Portal'}
            </h1>
            <p className="form-hint" style={{ marginBottom: 0 }}>
              Submit a part quality complaint directly to the supplier quality team. No employee login required.
            </p>
          </div>
          <Link to="/" className="btn btn-secondary btn-sm">ResolveIQ Home</Link>
        </div>

        {error && <div className="alert alert--error" style={{ marginBottom: '16px' }}>{error}</div>}

        {confirmation ? (
          <Card title="Complaint Submitted">
            <p>
              <strong>Complaint Reference:</strong> <code>{confirmation.complaintReference}</code>
            </p>
            <p>
              Save your private status link to track resolution progress without logging in:
            </p>
            <p>
              <Link to={confirmation.statusUrl} className="btn btn-primary">
                View Complaint Status
              </Link>
            </p>
          </Card>
        ) : (
          <Card title="Complaint Details">
            <form onSubmit={handleSubmit} className="stack-md">
              <div className="grid-2col" style={{ gap: '12px' }}>
                <Input label="Customer Company Name" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} required />
                <Input label="Your Name" value={form.customer_contact_name} onChange={(e) => setForm({ ...form, customer_contact_name: e.target.value })} />
                <Input label="Contact Email" type="email" value={form.customer_contact_email} onChange={(e) => setForm({ ...form, customer_contact_email: e.target.value })} required />
                <Input label="Phone (Optional)" value={form.customer_contact_phone} onChange={(e) => setForm({ ...form, customer_contact_phone: e.target.value })} />
                <Input label="Part Number" value={form.part_number} onChange={(e) => setForm({ ...form, part_number: e.target.value })} required />
                <Input label="Batch / Lot Number" value={form.batch_number} onChange={(e) => setForm({ ...form, batch_number: e.target.value })} required />
                <Input label="Rejected Quantity" type="number" value={form.rejected_quantity} onChange={(e) => setForm({ ...form, rejected_quantity: e.target.value })} />
                <Input label="Shipment / Order Reference" value={form.shipment_reference} onChange={(e) => setForm({ ...form, shipment_reference: e.target.value })} />
              </div>
              <Textarea label="Defect Description" value={form.defect_description} onChange={(e) => setForm({ ...form, defect_description: e.target.value })} required />
              <div className="grid-2col" style={{ gap: '12px' }}>
                <Input label="Observed Measurement (Optional)" type="number" step="any" value={form.measurement_value} onChange={(e) => setForm({ ...form, measurement_value: e.target.value })} />
                <Input label="Unit" value={form.measurement_unit} onChange={(e) => setForm({ ...form, measurement_unit: e.target.value })} />
                <Input label="Lower Tolerance (Optional)" type="number" step="any" value={form.tolerance_min} onChange={(e) => setForm({ ...form, tolerance_min: e.target.value })} />
                <Input label="Upper Tolerance (Optional)" type="number" step="any" value={form.tolerance_max} onChange={(e) => setForm({ ...form, tolerance_max: e.target.value })} />
              </div>
              <div>
                <label className="form-label" htmlFor="portal-file">Attachment (PDF or CSV, max 10MB)</label>
                <input id="portal-file" type="file" accept=".pdf,.csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
              </div>
              <Button type="submit" variant="primary" disabled={submitting || !org}>
                {submitting ? 'Submitting...' : 'Submit Quality Complaint'}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
