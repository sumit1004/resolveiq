# ResolveIQ — Supplier Quality Recovery System

ResolveIQ is an AI-powered Supplier Quality Recovery System for manufacturing companies to investigate supplier quality complaints, organize evidence, identify root causes, manage corrective actions, and prepare 8D reports.

> **Phase 1A Status:** Establishes the monorepo structure, React + Vite frontend shell, Node.js + Express backend foundation, MySQL UUID schema, migration runner, and seed scripts. AI agents will be implemented in later phases.

## Technology Stack

- **Frontend:** React.js, Vite, JavaScript (ES modules), React Router, Pure Standard CSS, Fetch API
- **Backend:** Node.js, Express.js, JavaScript (ES modules), `mysql2`, `dotenv`, `cors`, `helmet`, `express-rate-limit`, `zod`, `bcryptjs`
- **Database:** MySQL 8+ (InnoDB, `utf8mb4`, `CHAR(36)` UUID primary keys)

## Prerequisites

- Node.js v20+ (tested on v24.15.0)
- npm v10+
- MySQL Server 8.0+

## Installation

1. Install backend dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Install frontend dependencies:
   ```bash
   cd ../frontend
   npm install
   ```

## Environment Setup

1. Copy `.env.example` to `.env` in the repository root:
   ```bash
   cp .env.example .env
   ```
2. Update `.env` with your local MySQL credentials and a strong `SESSION_SECRET` (at least 16 characters).

## Database Creation, Migrations & Seeding

1. Create an empty MySQL database matching `DB_NAME` (default `resolveiq`):
   ```sql
   CREATE DATABASE IF NOT EXISTS resolveiq CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Check database connectivity:
   ```bash
   cd backend
   npm run db:check
   ```
3. Run migrations:
   ```bash
   npm run db:migrate
   ```
4. Seed demo data (generates real bcrypt hashes for demo users and inserts synthetic case `RQ-2026-0001`):
   ```bash
   npm run db:seed
   ```

## Running the Application

- **Backend** (default `http://localhost:5000`):
  ```bash
  cd backend
  npm run dev
  ```
- **Frontend** (default `http://localhost:5173`):
  ```bash
  cd frontend
  npm run dev
  ```
- **Health Check:** `GET http://localhost:5000/api/health`

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Conventions](docs/api-conventions.md)
- Pre-development blueprint deliverables are preserved in `docs/01_*.md` through `docs/10_*.md`.

## Troubleshooting

- **Startup fails with environment validation error:** Ensure `.env` exists at the repository root and all variables from `.env.example` are set.
- **Health endpoint returns `503` (`database: disconnected`):** Verify MySQL 8 is running and `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `.env` are accurate.
- **Migration checksum mismatch:** Do not edit already-applied SQL migration files; create a new numbered migration file instead.
