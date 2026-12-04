import crypto from 'node:crypto';
import { hashPassword } from '../../backend/src/utils/password.js';

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'ResolveIQ@2026!';

export async function seedDemoData(connection) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const demoUsers = [
    {
      id: crypto.randomUUID(),
      full_name: 'Demo Workspace Admin',
      email: 'admin@resolveiq.demo',
      role: 'admin',
      department: 'Operations',
      designation: 'Workspace Administrator'
    },
    {
      id: crypto.randomUUID(),
      full_name: 'Demo Quality Manager',
      email: 'quality@resolveiq.demo',
      role: 'quality_manager',
      department: 'Supplier Quality',
      designation: 'Supplier Quality Manager'
    },
    {
      id: crypto.randomUUID(),
      full_name: 'Demo Production Manager',
      email: 'production@resolveiq.demo',
      role: 'production_manager',
      department: 'Machining Operations',
      designation: 'Production Manager'
    },
    {
      id: crypto.randomUUID(),
      full_name: 'Demo Inspection Engineer',
      email: 'inspection@resolveiq.demo',
      role: 'inspection_engineer',
      department: 'Metrology Lab',
      designation: 'Inspection Engineer'
    }
  ];

  for (const user of demoUsers) {
    await connection.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, department, designation, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
       ON DUPLICATE KEY UPDATE
         full_name = VALUES(full_name),
         role = VALUES(role),
         department = VALUES(department),
         designation = VALUES(designation)`,
      [
        user.id,
        user.full_name,
        user.email,
        passwordHash,
        user.role,
        user.department,
        user.designation
      ]
    );
  }

  const [qualityUserRows] = await connection.query(
    'SELECT id FROM users WHERE email = ? LIMIT 1',
    ['quality@resolveiq.demo']
  );
  const creatorId = qualityUserRows[0]?.id || null;

  const caseId = crypto.randomUUID();
  await connection.query(
    `INSERT INTO cases (
      id, case_number, customer_name, supplier_name, part_number, part_description,
      batch_number, defect_category, defect_description, rejected_quantity, inspected_quantity,
      measurement_value, measurement_unit, tolerance_min, tolerance_max,
      complaint_reference, complaint_date, response_deadline, severity, status,
      assigned_to, created_by, additional_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      customer_name = VALUES(customer_name),
      defect_description = VALUES(defect_description),
      updated_at = CURRENT_TIMESTAMP(3)`,
    [
      caseId,
      'RIQ-2026-000001',
      'Northstar Automotive (Synthetic)',
      'Apex Precision Machining (Synthetic)',
      'MB-204',
      'Mounting Bracket - Bore Assembly',
      'B-204',
      'Dimensional Out-of-Tolerance',
      'Hole diameter above upper tolerance limit (10.00 mm +/- 0.10 mm)',
      120,
      500,
      10.24,
      'mm',
      9.9,
      10.1,
      'NSTAR-SCAR-204',
      '2026-12-01',
      '2026-12-08 12:00:00.000',
      'high',
      'new',
      creatorId,
      creatorId,
      'Synthetic demo case for verification. Do not treat as real customer data.'
    ]
  );

  await connection.query(
    `INSERT INTO case_sequences (seq_year, current_value) VALUES (2026, 1)
     ON DUPLICATE KEY UPDATE current_value = GREATEST(current_value, 1)`
  );

  console.log('✅ Seeded demo users (with bcrypt hashes) and synthetic case RQ-2026-0001.');
}
