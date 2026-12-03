

# Clinic Triage & Appointment Agent

An AI-powered clinic front-desk triage and appointment scheduling system built with **Next.js (App Router)**, **TypeScript**, **MongoDB**, **LangChain**, and **LangGraph**, featuring role-based access control for clinic administrators and staff.

> **Project Status:** Backend architecture, database models, authentication middleware, and LangGraph agent workflows are complete. **Frontend UI (Patient Chat & Admin/Staff Dashboard) and full end-to-end integration are coming soon.**

---

## Core Functionality

- **Automated Patient Triage:** Classifies incoming inquiries into service FAQs, appointment bookings, rescheduling/cancellations, or urgent red-flag escalations.
- **Urgent Red-Flag Escalation:** Detects acute/emergency symptoms immediately, bypasses routine scheduling, advises urgent in-person care, and flags the session for priority staff follow-up.
- **Conflict-Free Slot Booking:** Checks real-time slot availability against MongoDB and prevents double-booking using partial unique indexes and validation tools.
- **Role-Based Admin & Staff Panel (Backend Ready):** Secures dashboard and management endpoints using `HttpOnly` JWT cookies (`admin` and `staff` roles) to oversee appointments, triage logs, escalations, and clinic services.

---

## Tech Stack

- **Framework:** Next.js (App Router), TypeScript
- **AI & Orchestration:** LangChain, LangGraph (`Annotation.Root`, conditional routing, structured outputs), OpenRouter (`openai/gpt-4o-mini`)
- **Database & ODM:** MongoDB Atlas, Mongoose
- **Authentication & Validation:** `jose` (JWT), `bcryptjs`, Zod

---

## Backend Project Structure

```text
src/
├── agent/
│   ├── state.ts          # LangGraph state definition (intent, urgency, booking details)
│   ├── tools.ts          # MongoDB tools (lookup services, check slots, book appointment)
│   ├── nodes.ts          # Triage extraction, urgent escalation, tool execution, response nodes
│   └── graph.ts          # Compiled StateGraph workflow
├── app/
│   └── api/
│       ├── auth/         # Login, logout, and current user session endpoints
│       ├── chat/         # Main triage & booking agent endpoint
│       ├── services/     # Clinic services & fee management API
│       ├── appointments/ # Appointment listing & status update API
│       └── triage-logs/  # Triage session history & escalation management API
├── lib/
│   ├── db.ts             # Cached MongoDB connection
│   ├── jwt.ts            # JWT sign & verify helpers
│   ├── llm.ts            # OpenRouter ChatOpenAI client configuration
│   └── seed.ts           # Default admin/staff users & initial clinic services
├── models/
│   ├── User.ts           # Admin & staff user schema
│   ├── Service.ts        # Clinic service schema
│   ├── Appointment.ts    # Appointment schema with active-slot unique index
│   └── TriageLog.ts      # Conversation history & urgency escalation schema
└── middleware.ts         # Route & API protection for dashboard and staff operations