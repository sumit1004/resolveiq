import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer.jsx';
import { Card } from '../components/common/Card.jsx';
import { Button } from '../components/common/Button.jsx';
import { Input } from '../components/forms/Input.jsx';
import { Select } from '../components/forms/Select.jsx';
import { Textarea } from '../components/forms/Textarea.jsx';
import { useToast } from '../hooks/useToast.js';
import { createCaseRequest } from '../services/case.service.js';
import { uploadCaseEvidenceRequest } from '../services/evidence.service.js';

const SEVERITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' }
];

const UNIT_OPTIONS = [
  { value: 'mm', label: 'mm' },
  { value: 'um', label: 'µm' },
  { value: 'in', label: 'in' },
  { value: 'kg', label: 'kg' },
  { value: 'pcs', label: 'pcs' }
];

export function ComplaintIntake() {
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [form, setForm] = useState({
    customer_name: '',
    supplier_name: '',
    complaint_reference: '',
    part_number: '',
    part_description: '',
    batch_number: '',
    defect_category: '',
    defect_description: '',
    rejected_quantity: '',
    inspected_quantity: '',
    measurement_value: '',
    measurement_unit: 'mm',
    tolerance_min: '',
    tolerance_max: '',
    complaint_date: '',
    response_deadline: '',
    severity: 'medium',
    additional_notes: ''
  });
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.part_number.trim()) nextErrors.part_number = 'Part number is required.';
    if (!form.batch_number.trim()) nextErrors.batch_number = 'Batch number is required.';
    if (!form.defect_description.trim()) {
      nextErrors.defect_description = 'Defect description is required.';
    }

    const numericFields = [
      'rejected_quantity',
      'inspected_quantity',
      'measurement_value',
      'tolerance_min',
      'tolerance_max'
    ];
    for (const field of numericFields) {
      if (form[field] !== '' && Number.isNaN(Number(form[field]))) {
        nextErrors[field] = 'Must be a valid number.';
      }
    }

    if (
      form.rejected_quantity !== '' &&
      Number(form.rejected_quantity) < 0
    ) {
      nextErrors.rejected_quantity = 'Rejected quantity cannot be negative.';
    }

    if (
      form.tolerance_min !== '' &&
      form.tolerance_max !== '' &&
      Number(form.tolerance_min) > Number(form.tolerance_max)
    ) {
      nextErrors.tolerance_max = 'Upper tolerance must be greater than or equal to lower tolerance.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) {
      addToast({
        title: 'Validation Error',
        message: 'Please fix the highlighted fields before submitting.',
        variant: 'error'
      });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        rejected_quantity: form.rejected_quantity ? Number(form.rejected_quantity) : 0,
        inspected_quantity: form.inspected_quantity ? Number(form.inspected_quantity) : null,
        measurement_value: form.measurement_value ? Number(form.measurement_value) : null,
        tolerance_min: form.tolerance_min ? Number(form.tolerance_min) : null,
        tolerance_max: form.tolerance_max ? Number(form.tolerance_max) : null
      };
      const createdRes = await createCaseRequest(payload);
      const createdCase = createdRes.data?.case;

      if (createdCase?.id && files.length > 0) {
        for (const file of files) {
          try {
            await uploadCaseEvidenceRequest(createdCase.id, file);
          } catch (uploadErr) {
            addToast({
              title: `Attachment Warning (${file.name})`,
              message: uploadErr.message || 'File upload failed.',
              variant: 'warning'
            });
          }
        }
      }

      addToast({
        title: 'Complaint Created',
        message: `Case ${createdCase?.case_number || ''} has been saved.`,
        variant: 'success'
      });
      navigate(createdCase?.id ? `/cases/${createdCase.id}` : '/complaints');
    } catch (err) {
      addToast({
        title: 'Submission Failed',
        message: err.message || 'Failed to save complaint.',
        variant: 'error'
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer
      title="Complaint Intake"
      subtitle="Log a new supplier quality complaint with part, batch, defect, and measurement specifications."
      breadcrumbs={[
        { label: 'Overview', to: '/dashboard' },
        { label: 'Complaints', to: '/complaints' },
        { label: 'New Complaint' }
      ]}
    >
      <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <Card title="1. Customer & Supplier Information">
          <div className="form-grid-3">
            <Input
              label="Customer Name"
              name="customer_name"
              placeholder="e.g. Northstar Automotive"
              value={form.customer_name}
              onChange={(e) => updateField('customer_name', e.target.value)}
            />
            <Input
              label="Supplier Name"
              name="supplier_name"
              placeholder="e.g. Apex Precision Machining"
              value={form.supplier_name}
              onChange={(e) => updateField('supplier_name', e.target.value)}
            />
            <Input
              label="Customer Complaint Reference"
              name="complaint_reference"
              placeholder="e.g. NSTAR-SCAR-204"
              value={form.complaint_reference}
              onChange={(e) => updateField('complaint_reference', e.target.value)}
            />
          </div>
        </Card>

        <Card title="2. Part & Batch Information">
          <div className="form-grid-3">
            <Input
              label="Part Number"
              name="part_number"
              required
              placeholder="e.g. MB-204"
              value={form.part_number}
              onChange={(e) => updateField('part_number', e.target.value)}
              error={errors.part_number}
            />
            <Input
              label="Part Description"
              name="part_description"
              placeholder="e.g. Mounting Bracket"
              value={form.part_description}
              onChange={(e) => updateField('part_description', e.target.value)}
            />
            <Input
              label="Batch / Lot Number"
              name="batch_number"
              required
              placeholder="e.g. B-204"
              value={form.batch_number}
              onChange={(e) => updateField('batch_number', e.target.value)}
              error={errors.batch_number}
            />
          </div>
        </Card>

        <Card title="3. Defect Details">
          <div className="form-grid-2">
            <Input
              label="Defect Category"
              name="defect_category"
              placeholder="e.g. Dimensional Out-of-Tolerance"
              value={form.defect_category}
              onChange={(e) => updateField('defect_category', e.target.value)}
            />
            <Select
              label="Severity"
              name="severity"
              options={SEVERITY_OPTIONS}
              value={form.severity}
              onChange={(e) => updateField('severity', e.target.value)}
            />
          </div>
          <Textarea
            label="Defect Description"
            name="defect_description"
            required
            rows={3}
            placeholder="Describe the observed non-conformance..."
            value={form.defect_description}
            onChange={(e) => updateField('defect_description', e.target.value)}
            error={errors.defect_description}
          />
          <div className="form-grid-2">
            <Input
              label="Rejected Quantity"
              name="rejected_quantity"
              type="number"
              min="0"
              value={form.rejected_quantity}
              onChange={(e) => updateField('rejected_quantity', e.target.value)}
              error={errors.rejected_quantity}
            />
            <Input
              label="Inspected Quantity"
              name="inspected_quantity"
              type="number"
              min="0"
              value={form.inspected_quantity}
              onChange={(e) => updateField('inspected_quantity', e.target.value)}
              error={errors.inspected_quantity}
            />
          </div>
        </Card>

        <Card title="4. Measurement Information">
          <div className="form-grid-3">
            <Input
              label="Observed Measurement"
              name="measurement_value"
              type="number"
              step="any"
              placeholder="e.g. 10.24"
              value={form.measurement_value}
              onChange={(e) => updateField('measurement_value', e.target.value)}
              error={errors.measurement_value}
            />
            <Select
              label="Unit"
              name="measurement_unit"
              options={UNIT_OPTIONS}
              value={form.measurement_unit}
              onChange={(e) => updateField('measurement_unit', e.target.value)}
            />
            <div />
          </div>
          <div className="form-grid-2">
            <Input
              label="Lower Tolerance Limit"
              name="tolerance_min"
              type="number"
              step="any"
              placeholder="e.g. 9.90"
              value={form.tolerance_min}
              onChange={(e) => updateField('tolerance_min', e.target.value)}
              error={errors.tolerance_min}
            />
            <Input
              label="Upper Tolerance Limit"
              name="tolerance_max"
              type="number"
              step="any"
              placeholder="e.g. 10.10"
              value={form.tolerance_max}
              onChange={(e) => updateField('tolerance_max', e.target.value)}
              error={errors.tolerance_max}
            />
          </div>
        </Card>

        <Card title="5. Complaint Dates & Deadlines">
          <div className="form-grid-2">
            <Input
              label="Complaint Received Date"
              name="complaint_date"
              type="date"
              value={form.complaint_date}
              onChange={(e) => updateField('complaint_date', e.target.value)}
            />
            <Input
              label="Response Deadline"
              name="response_deadline"
              type="datetime-local"
              value={form.response_deadline}
              onChange={(e) => updateField('response_deadline', e.target.value)}
            />
          </div>
        </Card>

        <Card title="6. File Attachments">
          <div className="form-field">
            <label className="form-label" htmlFor="complaint-files">
              Supporting Documents (PDF, CSV)
            </label>
            <input
              id="complaint-files"
              type="file"
              multiple
              accept=".pdf,.csv"
              className="form-control"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
            />
            <span className="form-hint">
              {files.length > 0
                ? `${files.length} file(s) selected: ${files.map((f) => f.name).join(', ')}`
                : 'File upload processing will be connected in Phase 2.'}
            </span>
          </div>
        </Card>

        <Card title="7. Additional Notes">
          <Textarea
            label="Internal Notes"
            name="additional_notes"
            rows={3}
            placeholder="Any containment context or supplier communication notes..."
            value={form.additional_notes}
            onChange={(e) => updateField('additional_notes', e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <Button variant="secondary" onClick={() => navigate('/complaints')} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Complaint'}
            </Button>
          </div>
        </Card>
      </form>
    </PageContainer>
  );
}
