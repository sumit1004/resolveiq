import crypto from 'node:crypto';

export function createPhase3FullMockDb() {
  const users = new Map();
  const sessions = new Map();
  const cases = new Map();
  const caseSequences = new Map();
  const evidenceFiles = new Map();
  const extractions = new Map();
  const chunks = [];
  const triageResults = [];
  const investigationVersions = [];
  const findings = [];
  const findingSources = [];
  const evidenceRequests = [];
  const rcaVersions = [];
  const rcaFiveWhys = [];
  const rcaFishboneCauses = [];
  const rcaCauseCandidates = [];
  const rcaEvidenceRefs = [];
  const validationVersions = [];
  const candidateValidations = [];
  const humanReviews = [];
  const actionPlans = [];
  const actionPlanVersions = [];
  const correctiveActions = [];
  const actionEvidence = [];
  const actionVerifications = [];
  const approvalReviews = [];
  const assignmentHistory = [];
  const progressUpdates = [];
  const completionEvidence = [];
  const verificationRecords = [];
  const eightDReports = [];
  const agentRuns = new Map();
  const agentLogs = [];
  const activities = [];
  let forceNextTxError = false;

  async function execute(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q.includes('FROM users WHERE email = ?')) {
      const u = Array.from(users.values()).find((item) => item.email === params[0]);
      return [u ? [u] : []];
    }
    if (q.includes('FROM users WHERE id = ?')) {
      const u = users.get(params[0]);
      return [u ? [u] : []];
    }
    if (q.startsWith('UPDATE users SET last_login_at')) return [{ affectedRows: 1 }];
    if (q.startsWith('INSERT INTO sessions')) {
      const [id, user_id, session_token_hash, csrf_token_hash, expires_at] = params;
      sessions.set(id, { id, user_id, session_token_hash, csrf_token_hash, expires_at, revoked_at: null });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM sessions s INNER JOIN users u')) {
      const s = Array.from(sessions.values()).find((item) => item.session_token_hash === params[0]);
      if (!s) return [[]];
      const u = users.get(s.user_id);
      return u
        ? [[{
            session_id: s.id, user_id: s.user_id, csrf_token_hash: s.csrf_token_hash,
            expires_at: s.expires_at, revoked_at: s.revoked_at, u_id: u.id,
            full_name: u.full_name, email: u.email, role: u.role, status: u.status
          }]]
        : [[]];
    }
    if (q.startsWith('UPDATE sessions') || q.startsWith('DELETE FROM sessions')) return [{ affectedRows: 1 }];

    if (q.startsWith('INSERT INTO case_sequences')) {
      const yr = params[0];
      caseSequences.set(yr, (caseSequences.get(yr) || 0) + 1);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT current_value FROM case_sequences')) return [[{ current_value: caseSequences.get(params[0]) || 1 }]];
    if (q.startsWith('INSERT INTO cases')) {
      const [
        id, case_number, customer_name, supplier_name, part_number, part_description,
        batch_number, defect_category, defect_description, rejected_quantity, inspected_quantity,
        measurement_value, measurement_unit, tolerance_min, tolerance_max,
        complaint_reference, complaint_date, response_deadline, severity, status,
        assigned_to, created_by, additional_notes
      ] = params;
      cases.set(id, {
        id, case_number, customer_name, supplier_name, part_number, part_description,
        batch_number, defect_category, defect_description, rejected_quantity, inspected_quantity,
        measurement_value, measurement_unit, tolerance_min, tolerance_max,
        complaint_reference, complaint_date, response_deadline, severity, status,
        assigned_to, created_by, additional_notes, created_at: new Date(), updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM cases c') && q.includes('WHERE c.id = ?')) {
      const c = cases.get(params[0]);
      return [c ? [{ ...c, owner_name: 'Owner', assignee_name: c.assigned_to ? 'Assignee' : null, creator_name: 'Creator' }] : []];
    }
    if (q.includes('FROM cases WHERE id = ?')) {
      const c = cases.get(params[0]);
      return [c ? [c] : []];
    }
    if (q.includes('FROM cases WHERE id <> ?')) return [[]];
    if (q.startsWith('UPDATE cases SET assigned_to = ?')) {
      const c = cases.get(params[1]);
      if (c) c.assigned_to = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE cases SET status = ?, updated_at')) {
      const c = cases.get(params[1]);
      if (c) c.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE cases SET status = ? WHERE id = ?')) {
      const c = cases.get(params[1]);
      if (c) c.status = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO case_activities')) {
      activities.push({ id: params[0], case_id: params[1], event_type: params[3], description: params[4], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM case_activities')) {
      return [activities.filter((a) => a.case_id === params[0])];
    }

    // Evidence
    if (q.startsWith('SELECT id FROM evidence_files WHERE case_id = ? AND file_hash = ?')) {
      const e = Array.from(evidenceFiles.values()).find(
        (item) => item.case_id === params[0] && item.file_hash === params[1] && !item.archived_at
      );
      return [e ? [{ id: e.id }] : []];
    }
    if (q.startsWith('INSERT INTO evidence_files')) {
      const [id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension, file_size, file_hash, document_type, uploaded_by] = params;
      evidenceFiles.set(id, {
        id, case_id, original_filename, stored_filename, storage_path, mime_type, file_extension,
        file_size, file_hash, document_type, processing_status: 'uploaded', uploaded_by,
        archived_at: null, created_at: new Date(), updated_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, original_filename, document_type, processing_status FROM evidence_files')) {
      return [Array.from(evidenceFiles.values()).filter((f) => f.case_id === params[0] && !f.archived_at)];
    }
    if (q.includes('FROM evidence_files e') && q.includes('WHERE e.case_id = ?')) {
      return [Array.from(evidenceFiles.values()).filter((f) => f.case_id === params[0] && !f.archived_at)];
    }
    if (q.includes('FROM evidence_files e') && q.includes('WHERE e.id = ?')) {
      const f = evidenceFiles.get(params[0]);
      return [f && !f.archived_at ? [f] : []];
    }
    if (q.includes('FROM evidence_files WHERE id = ? AND archived_at IS NULL')) {
      const f = evidenceFiles.get(params[0]);
      return [f && !f.archived_at ? [f] : []];
    }
    if (q.startsWith('SELECT id FROM evidence_files WHERE id = ? AND case_id = ? AND archived_at IS NULL')) {
      const f = evidenceFiles.get(params[0]);
      return [f && f.case_id === params[1] && !f.archived_at ? [{ id: f.id }] : []];
    }
    if (q.startsWith('UPDATE evidence_files SET processing_status = \'processing\'')) return [{ affectedRows: 1 }];
    if (q.startsWith('UPDATE evidence_files SET processing_status = \'failed\'')) {
      const f = evidenceFiles.get(params[1]);
      if (f) { f.processing_status = 'failed'; f.extraction_error = params[0]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE evidence_files SET processing_status = ?, parser_version = ?')) {
      const [status, parser_version, page_or_row_count, id] = params;
      const f = evidenceFiles.get(id);
      if (f) Object.assign(f, { processing_status: status, parser_version, page_or_row_count });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM evidence_extractions')) return [{ affectedRows: 0 }];
    if (q.startsWith('INSERT INTO evidence_extractions')) {
      const [id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows] = params;
      extractions.set(evidence_id, { id, evidence_id, case_id, document_format, parser_version, extraction_status, total_pages, total_rows, extracted_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM evidence_extraction_chunks')) return [{ affectedRows: 0 }];
    if (q.startsWith('INSERT INTO evidence_extraction_chunks')) {
      const [id, extraction_id, evidence_id, case_id, reference_number, content_text, structured_json] = params;
      chunks.push({ id, extraction_id, evidence_id, case_id, chunk_type: q.includes("'page'") ? 'page' : 'row', reference_number, content_text, structured_json });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_extractions WHERE evidence_id = ?')) {
      const ext = extractions.get(params[0]);
      return [ext ? [ext] : []];
    }
    if (q.includes('FROM evidence_extraction_chunks WHERE evidence_id = ?')) return [chunks.filter((c) => c.evidence_id === params[0])];

    // Triage & Investigation
    if (q.includes('SELECT COALESCE(MAX(version), 0) AS max_ver FROM case_triage_results')) {
      return [[{ max_ver: triageResults.reduce((m, r) => Math.max(m, r.version), 0) }]];
    }
    if (q.startsWith('INSERT INTO case_triage_results')) {
      triageResults.push({ id: params[0], case_id: params[1], version: params[3], recommended_severity: params[8], suggested_role: params[12] });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM case_triage_results')) return [triageResults.slice().reverse()];
    if (q.includes('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM investigation_versions')) {
      return [[{ max_ver: investigationVersions.filter((v) => v.case_id === params[0]).reduce((m, v) => Math.max(m, v.version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO investigation_versions')) {
      investigationVersions.push({ id: params[0], case_id: params[1], version_number: params[3], trigger_type: params[4], summary: params[5], evidence_inventory_json: params[6], contradictions_json: params[7], observations_json: params[8], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM investigation_versions WHERE case_id = ?')) return [investigationVersions.filter((v) => v.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    if (q.startsWith('INSERT INTO evidence_findings')) {
      findings.push({ id: params[0], case_id: params[1], investigation_version_id: params[2], finding_title: params[4], finding_status: params[7], finding_category: params[6], confidence: params[10] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO finding_sources')) {
      findingSources.push({ id: params[0], finding_id: params[1], evidence_id: params[2], reference_type: params[3], reference_number: params[4], excerpt: params[5] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM evidence_findings WHERE case_id = ?')) return [findings.filter((f) => f.case_id === params[0])];
    if (q.includes('FROM finding_sources fs')) {
      const fIds = new Set(findings.filter((f) => f.case_id === params[0]).map((f) => f.id));
      return [findingSources.filter((s) => fIds.has(s.finding_id)).map((s) => ({ ...s, original_filename: evidenceFiles.get(s.evidence_id)?.original_filename || 'doc' }))];
    }
    if (q.startsWith('SELECT * FROM evidence_requests WHERE case_id = ?')) return [evidenceRequests.filter((r) => r.case_id === params[0])];
    if (q.startsWith('INSERT INTO evidence_requests')) {
      evidenceRequests.push({ id: params[0], case_id: params[1], status: 'open' });
      return [{ affectedRows: 1 }];
    }

    // RCA & Validation
    if (q.startsWith('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM rca_versions')) {
      return [[{ max_ver: rcaVersions.filter((v) => v.case_id === params[0]).reduce((m, v) => Math.max(m, v.version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO rca_versions')) {
      rcaVersions.push({
        id: params[0], case_id: params[1], investigation_version_id: params[2], agent_run_id: params[3],
        version_number: params[4], trigger_type: params[5], analysis_status: params[6],
        problem_statement: params[7], summary: params[8], overall_confidence: params[9],
        observed_facts_json: params[10], assumptions_json: params[11], missing_information_json: params[12],
        causal_paths_json: params[13], created_by: params[14], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_five_whys')) {
      rcaFiveWhys.push({ id: params[0], rca_version_id: params[1], case_id: params[2], path_label: params[3], sequence_number: params[4], question: params[5], proposed_answer: params[6], explanation: params[7], confidence: params[8], validation_status: params[9], is_hypothesis: params[10], missing_information_json: params[11], supporting_evidence_json: params[12], contradicting_evidence_json: params[13] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_fishbone_causes')) {
      rcaFishboneCauses.push({ id: params[0], rca_version_id: params[1], case_id: params[2], category: params[3], cause_description: params[4], reasoning: params[5], confidence: params[6], validation_status: params[7], is_direct_evidence: params[8], supporting_evidence_json: params[9], contradicting_evidence_json: params[10], required_additional_evidence_json: params[11] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_cause_candidates')) {
      rcaCauseCandidates.push({ id: params[0], rca_version_id: params[1], case_id: params[2], cause_track: params[3], title: params[4], description: params[5], reasoning: params[6], grounding_type: params[7], confidence: params[8], validation_status: params[9], supporting_evidence_json: params[10], contradicting_evidence_json: params[11], evidence_gaps_json: params[12] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_evidence_references')) {
      rcaEvidenceRefs.push({ id: params[0], rca_version_id: params[1], evidence_id: params[6] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, case_id, investigation_version_id, agent_run_id, version_number') && q.includes('FROM rca_versions')) {
      return [rcaVersions.filter((v) => v.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];
    }
    if (q.startsWith('SELECT * FROM rca_versions WHERE case_id = ? AND version_number = ?')) {
      const v = rcaVersions.find((item) => item.case_id === params[0] && item.version_number === params[1]);
      return [v ? [v] : []];
    }
    if (q.includes('FROM rca_five_whys WHERE rca_version_id = ?')) return [rcaFiveWhys.filter((w) => w.rca_version_id === params[0])];
    if (q.includes('FROM rca_fishbone_causes WHERE rca_version_id = ?')) return [rcaFishboneCauses.filter((c) => c.rca_version_id === params[0])];
    if (q.includes('FROM rca_cause_candidates WHERE rca_version_id = ?')) return [rcaCauseCandidates.filter((c) => c.rca_version_id === params[0])];
    if (q.startsWith('SELECT COALESCE(MAX(validation_version_number), 0) AS max_ver FROM rca_validation_versions')) {
      return [[{ max_ver: validationVersions.filter((v) => v.rca_version_id === params[0]).reduce((m, v) => Math.max(m, v.validation_version_number), 0) }]];
    }
    if (q.startsWith('INSERT INTO rca_validation_versions')) {
      validationVersions.push({ id: params[0], case_id: params[1], rca_version_id: params[2], rca_version_number: params[3], validation_version_number: params[4], agent_run_id: params[5], overall_status: params[6], summary: params[7], created_by: params[8], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO rca_candidate_validations')) {
      candidateValidations.push({ id: params[0], validation_version_id: params[1], case_id: params[2], rca_version_id: params[3], candidate_id: params[4], cause_track: params[5], validation_status: params[6], confidence: params[7], confidence_reasoning: params[8], supporting_evidence_count: params[9], contradicting_evidence_count: params[10], missing_evidence_count: params[11], major_uncertainty: params[12], evidence_coverage: params[13], validation_reasoning: params[14], evaluation_dimensions_json: params[15], supporting_evidence_json: params[16], contradicting_evidence_json: params[17], missing_evidence_json: params[18], required_investigation_json: params[19], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM rca_validation_versions WHERE id = ?')) return [validationVersions.filter((v) => v.id === params[0])];
    if (q.startsWith('SELECT * FROM rca_validation_versions WHERE rca_version_id = ?')) return [validationVersions.filter((v) => v.rca_version_id === params[0]).sort((a, b) => b.validation_version_number - a.validation_version_number)];
    if (q.startsWith('SELECT id FROM rca_validation_versions WHERE id = ? AND rca_version_id = ?')) return [validationVersions.filter((v) => v.id === params[0] && v.rca_version_id === params[1])];
    if (q.startsWith('SELECT * FROM rca_candidate_validations WHERE validation_version_id = ?')) return [candidateValidations.filter((c) => c.validation_version_id === params[0])];
    if (q.startsWith('INSERT INTO rca_human_reviews')) {
      humanReviews.push({ id: params[0], case_id: params[1], rca_version_id: params[2], candidate_id: params[3], validation_version_id: params[4], decision: params[5], justification: params[6], reviewed_by: params[7], reviewed_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.includes('FROM rca_human_reviews r')) return [humanReviews.filter((r) => r.rca_version_id === params[0]).slice().reverse().map((r) => ({ ...r, reviewer_name: users.get(r.reviewed_by)?.full_name || null, reviewer_role: users.get(r.reviewed_by)?.role || null }))];

    // Action Plans, Approvals & Execution
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? AND rca_version_id = ?')) return [actionPlans.filter((p) => p.case_id === params[0] && p.rca_version_id === params[1])];
    if (q.startsWith('INSERT INTO action_plans')) {
      actionPlans.push({ id: params[0], case_id: params[1], rca_version_id: params[2], rca_version_number: params[3], validation_version_id: params[4], current_version_number: params[5], plan_status: params[6], is_draft_only: params[7], eligibility_json: params[8], generation_summary: params[9], generated_by_agent: params[10], created_by: params[11], created_at: new Date(), updated_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET validation_version_id = ?')) {
      const p = actionPlans.find((item) => item.id === params[6]);
      if (p) Object.assign(p, { validation_version_id: params[0], current_version_number: params[1], plan_status: params[2], is_draft_only: params[3], eligibility_json: params[4], generation_summary: params[5] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'pending_approval\'')) {
      const p = actionPlans.find((item) => item.id === params[1]);
      if (p) p.plan_status = 'pending_approval';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'approved\'')) {
      const p = actionPlans.find((item) => item.id === params[0]);
      if (p) { p.plan_status = 'approved'; p.is_draft_only = false; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = \'rejected\'')) {
      const p = actionPlans.find((item) => item.id === params[0]);
      if (p) p.plan_status = 'rejected';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET current_version_number = ?')) {
      const p = actionPlans.find((item) => item.id === params[1]);
      if (p) { p.current_version_number = params[0]; p.plan_status = 'draft'; p.is_draft_only = true; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plans SET plan_status = ?, is_draft_only = ?')) {
      const p = actionPlans.find((item) => item.id === params[2]);
      if (p) { p.plan_status = params[0]; p.is_draft_only = params[1]; }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_plan_versions')) {
      const isClone = q.includes('change_summary');
      actionPlanVersions.push({
        id: params[0], action_plan_id: params[1], case_id: params[2], rca_version_id: params[3],
        version_number: params[4], agent_run_id: isClone ? null : params[5],
        plan_status: isClone ? 'draft' : params[6], is_draft_only: isClone ? true : params[7],
        eligibility_json: isClone ? params[5] : params[8], plan_summary: isClone ? params[6] : params[9],
        missing_information_json: isClone ? params[7] : params[10], assumptions_json: isClone ? params[8] : params[11],
        limitations_json: isClone ? params[9] : params[12], change_summary: isClone ? params[10] : null,
        created_by: isClone ? params[11] : params[13], created_at: new Date()
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'pending_approval\'')) { const v = actionPlanVersions.find((i) => i.id === params[0]); if (v) v.plan_status = 'pending_approval'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'approved\'')) { const v = actionPlanVersions.find((i) => i.id === params[0]); if (v) { v.plan_status = 'approved'; v.is_draft_only = false; } return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'rejected\'')) { const v = actionPlanVersions.find((i) => i.id === params[0]); if (v) v.plan_status = 'rejected'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = \'changes_requested\'')) { const v = actionPlanVersions.find((i) => i.id === params[0]); if (v) v.plan_status = 'changes_requested'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE action_plan_versions SET plan_status = ?, is_draft_only = ?')) { const v = actionPlanVersions.find((i) => i.id === params[2]); if (v) { v.plan_status = params[0]; v.is_draft_only = params[1]; } return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO corrective_actions')) {
      correctiveActions.push({ id: params[0], action_plan_id: params[1], plan_version_id: params[2], case_id: params[3], source_cause_id: params[4], cause_track: params[5], action_type: params[6], title: params[7], description: params[8], cause_relationship: params[9], expected_outcome: params[10], priority: params[11], suggested_owner_role: params[12], assigned_user_id: null, suggested_duration_days: params[13], target_date: null, completion_criteria: params[14], required_evidence: params[15], status: 'draft', evidence_backed_flag: params[16], missing_evidence_json: params[17], limitations_json: params[18], latest_progress_note: null, latest_progress_category: null, self_reported_progress_pct: null, created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE corrective_actions SET status = \'pending_approval\'')) { for (const a of correctiveActions) if (a.plan_version_id === params[0] && a.status === 'draft') a.status = 'pending_approval'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = \'approved\'')) { for (const a of correctiveActions) if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'approved'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = \'rejected\'')) { for (const a of correctiveActions) if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'rejected'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = \'changes_requested\'')) { for (const a of correctiveActions) if (a.plan_version_id === params[0] && ['pending_approval', 'draft'].includes(a.status)) a.status = 'changes_requested'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = ? WHERE id = ?')) { const a = correctiveActions.find((i) => i.id === params[1]); if (a) a.status = params[0]; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET assigned_user_id = ?')) { const a = correctiveActions.find((i) => i.id === params[4]); if (a) { a.assigned_user_id = params[0]; a.target_date = params[1]; a.status = 'assigned'; } return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = \'in_progress\', started_at')) { const a = correctiveActions.find((i) => i.id === params[0]); if (a) a.status = 'in_progress'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = ?, latest_progress_note = ?')) { const a = correctiveActions.find((i) => i.id === params[4]); if (a) { a.status = params[0]; a.latest_progress_note = params[1]; a.latest_progress_category = params[2]; } return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = \'submitted_for_verification\'')) { const a = correctiveActions.find((i) => i.id === params[1]); if (a) a.status = 'submitted_for_verification'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE corrective_actions SET status = ?, verified_by =')) { const a = correctiveActions.find((i) => i.id === params[4]); if (a) a.status = params[0]; return [{ affectedRows: 1 }]; }

    if (q.startsWith('INSERT INTO action_evidence')) { actionEvidence.push({ id: params[0], action_id: params[1], evidence_id: params.length === 8 ? params[4] : params[3] }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO action_verifications')) { actionVerifications.push({ id: params[0], action_id: params[1], plan_version_id: params[2], case_id: params[3], verification_method: params[4], required_record: params[5], acceptance_criteria: params[6], observation_period_or_sample: params[7], verification_owner_role: params[8], failure_condition: params[9], escalation_recommendation: params[10] }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO action_approval_reviews')) {
      if (forceNextTxError) { forceNextTxError = false; throw new Error('Simulated DB error'); }
      approvalReviews.push({ id: params[0], entity_type: q.includes("'corrective_action'") ? 'corrective_action' : 'action_plan', entity_id: params[1], case_id: params[2], action_plan_id: params[3], plan_version_number: params[4], reviewer_user_id: params[5], decision: params[6], justification: params[7], previous_status: params[8], new_status: params[9], created_at: new Date() });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO action_assignment_history')) { assignmentHistory.push({ id: params[0], action_id: params[1], created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO action_progress_updates')) { progressUpdates.push({ id: params[0], action_id: params[1], created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO action_completion_evidence')) { completionEvidence.push({ id: params[0], action_id: params[1], case_id: params[2], evidence_id: params[3], description: params[4], uploaded_by: params[5], created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO action_verification_records')) { verificationRecords.push({ id: params[0], action_id: params[1], case_id: params[2], verification_result: params[3], verification_notes: params[4], created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM eight_d_reports')) return [[{ max_ver: eightDReports.filter((r) => r.case_id === params[0]).reduce((m, r) => Math.max(m, r.version_number), 0) }]];
    if (q.startsWith('INSERT INTO eight_d_reports')) { eightDReports.push({ id: params[0], case_id: params[1], version_number: params[2], report_status: params[3], sections_json: params[4], incomplete_sections_json: params[5], prepared_by: params[6], created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE eight_d_reports SET report_status = \'approved\'')) { for (const r of eightDReports) if (r.case_id === params[1]) r.report_status = 'approved'; return [{ affectedRows: 1 }]; }
    if (q.startsWith('SELECT * FROM eight_d_reports WHERE case_id = ?')) return [eightDReports.filter((r) => r.case_id === params[0]).sort((a, b) => b.version_number - a.version_number)];

    if (q.includes('FROM action_approval_reviews r')) return [approvalReviews.filter((r) => r.action_plan_id === params[0]).slice().reverse().map((r) => ({ ...r, reviewer_name: users.get(r.reviewer_user_id)?.full_name || null, reviewer_role: users.get(r.reviewer_user_id)?.role || null }))];
    if (q.startsWith('SELECT * FROM action_plans WHERE case_id = ? ORDER BY created_at DESC')) return [actionPlans.filter((p) => p.case_id === params[0])];
    if (q.startsWith('SELECT * FROM action_plans WHERE id = ? AND case_id = ?')) return [actionPlans.filter((p) => p.id === params[0] && p.case_id === params[1])];
    if (q.startsWith('SELECT * FROM action_plans WHERE id = ? FOR UPDATE')) return [actionPlans.filter((p) => p.id === params[0])];
    if (q.startsWith('SELECT id, action_plan_id, case_id, rca_version_id, version_number') && q.includes('FROM action_plan_versions')) return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1]).sort((a, b) => b.version_number - a.version_number)];
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND case_id = ? AND version_number = ?')) return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.case_id === params[1] && v.version_number === params[2])];
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE action_plan_id = ? AND version_number = ?')) return [actionPlanVersions.filter((v) => v.action_plan_id === params[0] && v.version_number === params[1])];
    if (q.startsWith('SELECT * FROM action_plan_versions WHERE id = ?')) return [actionPlanVersions.filter((v) => v.id === params[0])];
    if (q.startsWith('SELECT * FROM corrective_actions WHERE id = ? AND case_id = ?')) return [correctiveActions.filter((a) => a.id === params[0] && a.case_id === params[1])];
    if (q.startsWith('SELECT id FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0]).map((a) => ({ id: a.id }))];
    if (q.startsWith('SELECT id, status FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0]).map((a) => ({ id: a.id, status: a.status }))];
    if (q.startsWith('SELECT * FROM corrective_actions WHERE plan_version_id = ?')) return [correctiveActions.filter((a) => a.plan_version_id === params[0])];
    if (q.startsWith('SELECT * FROM action_evidence WHERE action_id = ?')) return [actionEvidence.filter((e) => e.action_id === params[0])];
    if (q.startsWith('SELECT * FROM action_evidence WHERE action_id IN')) return [actionEvidence.filter((e) => params.includes(e.action_id))];
    if (q.startsWith('SELECT * FROM action_verifications WHERE action_id = ?')) return [actionVerifications.filter((v) => v.action_id === params[0])];
    if (q.startsWith('SELECT * FROM action_verifications WHERE plan_version_id = ?')) return [actionVerifications.filter((v) => v.plan_version_id === params[0])];
    if (q.includes('FROM action_assignment_history h')) return [assignmentHistory.filter((h) => h.action_id === params[0])];
    if (q.includes('FROM action_progress_updates p')) return [progressUpdates.filter((p) => p.action_id === params[0])];
    if (q.includes('FROM action_completion_evidence ace')) return [completionEvidence.filter((e) => e.action_id === params[0]).map((e) => ({ ...e, original_filename: evidenceFiles.get(e.evidence_id)?.original_filename || 'file', file_extension: 'csv', file_size: 100 }))];
    if (q.startsWith('SELECT id FROM action_completion_evidence WHERE action_id = ?')) return [completionEvidence.filter((e) => e.action_id === params[0]).map((e) => ({ id: e.id }))];
    if (q.startsWith('SELECT action_id, evidence_id, description FROM action_completion_evidence WHERE case_id = ?')) return [completionEvidence.filter((e) => e.case_id === params[0])];
    if (q.startsWith('SELECT action_id FROM action_completion_evidence WHERE case_id = ?')) return [completionEvidence.filter((e) => e.case_id === params[0])];
    if (q.includes('FROM action_verification_records vr')) return [verificationRecords.filter((v) => v.action_id === params[0])];

    // Agent runs & logs
    if (q.includes('FROM agent_runs WHERE case_id = ? AND agent_name = ? AND status IN')) {
      const active = Array.from(agentRuns.values()).find(
        (r) => r.case_id === params[0] && r.agent_name === params[1] && ['queued', 'running'].includes(r.status)
      );
      return [active ? [{ id: active.id }] : []];
    }
    if (q.startsWith('INSERT INTO agent_runs')) { agentRuns.set(params[0], { id: params[0], case_id: params[1], agent_name: params[2], run_type: params[3], status: 'running', created_at: new Date() }); return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE agent_runs SET status = ?, output_json')) { const r = agentRuns.get(params[params.length - 1]); if (r) { r.status = params[0]; r.output_json = params[1]; } return [{ affectedRows: 1 }]; }
    if (q.startsWith('UPDATE agent_runs SET status = ?, error_code')) { const r = agentRuns.get(params[params.length - 1]); if (r) { r.status = params[0]; r.error_code = params[1]; r.error_message = params[2]; } return [{ affectedRows: 1 }]; }
    if (q.startsWith('INSERT INTO agent_logs')) { agentLogs.push({ id: params[0], run_id: params[1], tool_name: params[3] }); return [{ affectedRows: 1 }]; }
    if (q.includes('FROM agent_runs r') && q.includes('WHERE r.id = ?')) {
      const r = agentRuns.get(params[0]);
      if (!r) return [[]];
      return [[{ ...r, output_json: typeof r.output_json === 'string' ? JSON.parse(r.output_json) : r.output_json, case_number: cases.get(r.case_id)?.case_number, triggered_by_name: 'QM' }]];
    }

    throw new Error(`Unhandled mock SQL: ${q}`);
  }

  return {
    users, sessions, cases, evidenceFiles, agentRuns, rcaVersions, validationVersions,
    actionPlans, actionPlanVersions, correctiveActions, activities,
    setForceNextTxError(val) { forceNextTxError = val; },
    query: execute,
    async getConnection() {
      let snapshot = null;
      return {
        query: execute,
        async beginTransaction() {
          snapshot = {
            plans: structuredClone(actionPlans),
            versions: structuredClone(actionPlanVersions),
            actions: structuredClone(correctiveActions),
            reviews: structuredClone(approvalReviews)
          };
        },
        async commit() { snapshot = null; },
        async rollback() {
          if (snapshot) {
            actionPlans.splice(0, actionPlans.length, ...snapshot.plans);
            actionPlanVersions.splice(0, actionPlanVersions.length, ...snapshot.versions);
            correctiveActions.splice(0, correctiveActions.length, ...snapshot.actions);
            approvalReviews.splice(0, approvalReviews.length, ...snapshot.reviews);
          }
        },
        release() {}
      };
    }
  };
}
