-- ResolveIQ synthetic seed. Replace password hash with bcrypt hash generated locally.
INSERT INTO users (name,email,password_hash,role) VALUES
('Demo Quality Manager','quality@resolveiq.demo','$2b$12$REPLACE_WITH_REAL_BCRYPT_HASH','quality_manager'),
('Demo Reviewer','reviewer@resolveiq.demo','$2b$12$REPLACE_WITH_REAL_BCRYPT_HASH','reviewer'),
('Demo Production Manager','production@resolveiq.demo','$2b$12$REPLACE_WITH_REAL_BCRYPT_HASH','production_manager'),
('Demo Inspection Engineer','inspection@resolveiq.demo','$2b$12$REPLACE_WITH_REAL_BCRYPT_HASH','inspection_engineer');

INSERT INTO cases
(case_number,customer_name,customer_complaint_ref,part_number,batch_number,defect_description,specification,nominal_value,lower_limit,upper_limit,observed_value,measurement_unit,rejected_quantity,severity,status,due_date,created_by)
VALUES
('RQ-2026-0001','Northstar Automotive (Synthetic)','NSTAR-SCAR-204','MB-204','B-204',
 'Hole diameter above upper tolerance','10.00 mm +/- 0.10 mm',10.00000,9.90000,10.10000,10.24000,'mm',120,'high','case_created','2026-12-08 12:00:00.000',1);
-- Demo measurements/documents are synthetic. Upload fixture files through the application to create evidence_files rows.
