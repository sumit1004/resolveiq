# ResolveIQ — API Conventions (Phase 1A)

## 1. Base URL & Versioning

All backend endpoints are mounted under `/api` (e.g., `GET /api/health`).

## 2. Standard Response Format

### Success Response
```json
{
  "success": true,
  "message": "Service is healthy",
  "data": {
    "status": "ok"
  },
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```
Optional `meta` object is included for paginated or summary endpoints.

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": [
      {
        "field": "part_number",
        "message": "Required"
      }
    ]
  },
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

## 3. HTTP Status Codes

- `200 OK`: Request succeeded.
- `201 Created`: Resource created.
- `400 Bad Request`: Validation error or malformed JSON.
- `401 Unauthorized`: Missing or invalid authentication.
- `403 Forbidden`: Authenticated user lacks required role/permission.
- `404 Not Found`: Route or resource does not exist.
- `429 Too Many Requests`: Rate limit exceeded.
- `500 Internal Server Error`: Unexpected server failure (no stack traces or secrets exposed).
- `503 Service Unavailable`: Dependency (e.g., MySQL) unavailable during health check.

## 4. Request Validation

All `params`, `query`, and `body` payloads are validated using `zod` via `validateRequest({ params, query, body })` middleware before reaching controllers.

## 5. Authentication Expectations (Phase 1B+)

- Passwords are hashed using `bcryptjs` (cost factor 12).
- Future authenticated routes will require a valid session/JWT token and enforce role-based access control (`admin`, `quality_manager`, `production_manager`, `inspection_engineer`, `reviewer`).
- Every request carries an `X-Request-Id` header for end-to-end correlation.
