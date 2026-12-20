# TractorOps — Full-Stack Multi-Branch Dealership Anti-Fraud System

Cleanly separated **`frontend/`** (React + Vite + Tailwind + Router) and **`backend/`** (Express + MongoDB/Mongoose + JWT RBAC) with **separate logins & dashboards** for **Owner/Admin** and **Office Staff**.

## Project Structure
- `backend/` — Express REST API, MongoDB Mongoose models, server-side fraud detection engine, JWT auth, RBAC field stripping, immutable audit trail, and seed script.
- `frontend/` — React SPA with separate portals:
  - `/` — Portal Selector
  - `/owner/login` → `/owner/dashboard` — **Owner / Admin Command Center** (Dark Executive Theme, Profit/Margins, Bank Recon, Approvals, Staff Management, Audit Log, Day-1 Checklist)
  - `/office/login` → `/office/dashboard` — **Office Staff Operations Desk** (Sky-Blue Operations Theme, Role & Branch locked, NO Profit/Purchase Cost/Audit/Approvals)

## Default Demo Logins (Seeded into MongoDB `tractorops`)
| Portal | Role | Email | Password |
| :--- | :--- | :--- | :--- |
| `/owner/login` | Owner (Admin) | `owner@tractorops.in` | `owner123` |
| `/office/login` | Showroom Manager | `manager@tractorops.in` | `office123` |
| `/office/login` | Accountant | `accountant@tractorops.in` | `office123` |
| `/office/login` | Branch 1 Storekeeper | `store1@tractorops.in` | `office123` |
| `/office/login` | Workshop Mechanic | `mechanic@tractorops.in` | `office123` |

## Commands
```bash
# 1. Seed MongoDB
cd backend && npm run seed

# 2. Run Backend (http://localhost:5000)
cd backend && npm run dev

# 3. Run Frontend (http://localhost:5173)
cd frontend && npm run dev
```
