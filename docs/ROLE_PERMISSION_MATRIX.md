# ResolveIQ — Role Permission Matrix

Source of truth: [permissions.js](file:///c:/Users/sumit/Desktop/ResolveIQ/backend/src/config/permissions.js)

| Permission | `admin` | `quality_manager` | `production_manager` | `inspection_engineer` |
|---|:---:|:---:|:---:|:---:|
| `dashboard.view` | ✅ | ✅ | ✅ | ✅ |
| `users.view / create / update / deactivate` | ✅ | ❌ | ❌ | ❌ |
| `cases.view` | ✅ (all in org) | ✅ (all in org) | ✅ (assigned/created) | ✅ (assigned/created) |
| `cases.create / update / assign` | ✅ | ✅ | ❌ | ❌ |
| `evidence.view` | ✅ | ✅ | ✅ (assigned cases) | ✅ (assigned cases) |
| `evidence.upload` | ✅ | ✅ | ❌ | ✅ |
| `investigation.run` | ❌ | ✅ | ❌ | ❌ |
| `rca.view` | ✅ | ✅ | ✅ | ✅ |
| `rca.review` | ❌ | ✅ | ❌ | ❌ |
| `actions.view` | ✅ | ✅ | ✅ | ✅ |
| `actions.create / assign` | ❌ | ✅ | ❌ | ❌ |
| `actions.approve` | ✅ | ✅ *(no self-approve)* | ❌ | ❌ |
| `actions.verify` | ❌ | ✅ | ✅ | ✅ |
| `reports.view` | ✅ | ✅ | ❌ | ❌ |
| `reports.generate` | ❌ | ✅ | ❌ | ❌ |
| `reports.approve` | ✅ | ✅ | ❌ | ❌ |
| `cases.close` | ✅ | ✅ | ❌ | ❌ |
