

# Clinic Triage & Appointment Booking System

A full-stack clinic triage chat, patient appointment booking, and admin queue management application built with **Next.js (App Router, TypeScript)**, **MongoDB / Mongoose**, **Tailwind CSS**, and **Lucide React**. It combines symptom/service guidance, automated email notifications, serial & reporting-time assignment, and role-based access control.

## Key Features & Workflows

- **Authentication & Session Management:** User registration (`name`, `email`, `phone`, `password`) and sign-in with session/token handling (`JWT_SECRET`, `AUTH_SECRET`, `jose` / auth helpers) and HTTP-only cookies, keeping user details such as `phone` synced across the UI.
- **Role-Based Routing & Session Guards:**
  - Authenticated `admin` users are routed to `/admin`, while standard/patient users are routed to `/`.
  - Unauthenticated requests or logout actions redirect cleanly to `/login`.
- **Triage Chat & Appointment Booking:** Authenticated users can explore clinic services, interact with the triage/booking assistant (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `LLM_MODEL`), and submit appointment requests with date, service selection, and notes.
- **Automated Email Notifications:** Supports SMTP-based email delivery (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`) for booking/confirmation updates.
- **Admin Appointment Desk:** Admins can review incoming booking requests, assign reporting times, track serial numbers, confirm or cancel appointments, and refresh live queue data.
- **Clean Clinical UI:** Built with a `zinc` + `teal` interface and `lucide-react` iconography, with Next.js dev indicators disabled (`devIndicators: false`).

## Tech Stack

- **Frontend & Full-Stack Framework:** Next.js (App Router), React, TypeScript
- **Styling & Icons:** Tailwind CSS, Lucide React
- **Database & ODM:** MongoDB, Mongoose
- **AI & Messaging:** OpenAI-compatible LLM integration, Nodemailer / SMTP email notifications
- **Authentication:** JWT (`jose`), custom auth/encryption helpers, cookie-backed sessions

## Project Structure Overview

- `src/app/` — App Router pages (`login`, `register`, `admin`, main booking/triage view) and API route handlers (`/api/auth/*`, `/api/admin/appointments/*`, chat/booking routes)
- `src/lib/` — Database connection, authentication helpers, JWT/session utilities, and email/service helpers
- `next.config.ts` — Next.js configuration (`devIndicators: false`, Turbopack/CSS setup)

## Getting Started Locally

1. **Install dependencies:**

       npm install

2. **Set up environment variables:**
   Create a `.env.local` file in the project root with your environment variables:

       MONGODB_URI=your_mongodb_connection_string
       JWT_SECRET=your_jwt_secret
       AUTH_SECRET=your_auth_secret
       OPENAI_API_KEY=your_api_key
       OPENAI_BASE_URL=https://openrouter.ai/api/v1
       LLM_MODEL=your_selected_model

       # Email Notifications (SMTP)
       SMTP_HOST=smtp.gmail.com
       SMTP_PORT=587
       SMTP_USER=your_email@example.com
       SMTP_PASS=your_app_password
       SMTP_FROM="Clinic Desk <your_email@example.com>"

   > Never commit `.env` or `.env.local` files to version control.

3. **Run in development mode:**

       npm run dev

   Open `http://localhost:3000` in your browser.

4. **Build and run for production:**

       npm run build
       npm start

## Engineering Roadmap & Problems to Solve

- **Prevent Double-Booking & Slot Conflicts:** Enforce atomic slot checks or per-day/per-service capacity limits on the backend so concurrent requests cannot overbook a slot.
- **Server-Side Route & API Hardening:** Pair client checks with Next.js middleware and strict server-side role verification on every protected route and mutation endpoint.
- **Delivery Reliability & Retry Queue for Emails:** Handle transient SMTP failures gracefully with retry logic or status logging so booking confirmations aren't silently missed.
- **Audit Trail & Status History:** Record timestamps, status transitions, and acting admin identifiers for accountability across multi-staff shifts.
- **Input Validation & Edge-Case Resilience:** Add strict schema validation (phone number format, past-date blocking, reporting-time format) and clear user-facing recovery states for network or DB errors.