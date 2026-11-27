# Queens Model School Management System

A React public school website and a full-stack school portal foundation for Queens Model School. The current build includes public pages and working admissions/contact/newsletter submissions, separate administrator, student, parent and staff dashboards, secured REST API routes, MongoDB models, dashboard workflows for student records, subjects, results, attendance, fees, payment history, announcements, and a session/term-based student subject-registration and administrator approval workflow.

## Requirements

- Node.js 20.19+ (or 22.12+)
- MongoDB local instance or hosted MongoDB connection
- Paystack secret key only when enabling live payment initialization

## Setup

1. Install dependencies from the workspace root: `npm install`.
2. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`, a long random `JWT_SECRET`, and `CLIENT_ORIGIN`. Use a comma-separated list when supporting more than one local browser origin, for example `http://localhost:5173,http://127.0.0.1:5173`.
3. Run the app from the root with `npm run dev`. The React app runs at `http://localhost:5173` and the API at `http://localhost:4000`.
4. Create the first administrator by running `npm run create-admin --workspace server` in an interactive terminal. It prompts for the administrator's name and email and reads the password without displaying it. The password must be at least 12 characters. Alternatively, set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in `server/.env` before running the command. This bootstrap command only works while no administrator account exists.
5. Start the app, open the portal, and sign in using that administrator email and password with the **Administrator** role selected. From **Admissions Management**, approve an applicant and use **Admit & generate admission number** to create the student profile; the API issues unique IDs in the `QMS/YYYY/0001` format. Manual student-profile creation also receives an automatically generated number. Create student/parent portal logins under **User accounts** and link student accounts to existing profiles. Public portal signup sends an access request for school verification; it does not activate an account. Students can sign in with their linked admission number or account email; parents, teachers and administrators use their account email.
6. Run the backend smoke tests with `npm test --workspace server`. These tests check API health and reject invalid login, signup, and account-request input without requiring a database connection.

Subject registration catalogs and initial session-term settings are created automatically when an authenticated student or administrator opens **Subject Registration** for the first time. The development catalog includes JSS and SS subjects. Administrators can edit subjects, class availability, pathway, compulsory status, registration limits, dates, and approval policy from the dashboard. Student class eligibility is taken from the linked student profile and revalidated by the API; it cannot be overridden by client input. Administrators can filter student records by class and level, assign or promote classes, and repair account links without replacing the existing profile. The seeded 2026/2027 session dates and subject limits are sample defaults and should be updated by the school administrator.

For production, set `VITE_API_URL` to the API origin before building the client, use HTTPS, store secrets in the hosting provider's secret manager, restrict CORS to the deployed client, and use a managed MongoDB deployment with backups.

## Current API surface

- `POST /api/auth/login`, `GET /api/auth/me` (students can sign in with their approved account email or admission number; `/api/auth/signup` is retired in favor of verified access requests)
- `GET /api/dashboard/summary`
- `GET|POST /api/students` (role-protected)
- `PATCH /api/students/:id/class`, `POST /api/students/:id/promote`, `PATCH /api/students/:id/account` (administrator class/profile management)
- `POST /api/users` (administrator-provisioned role accounts)
- `GET|POST /api/subjects` (role-protected)
- `GET /api/subject-registration/configuration`, `GET /api/subject-registration/mine`, `POST /api/subject-registration/mine`
- `GET /api/subject-registration/registrations`, `PATCH /api/subject-registration/registrations/:id/decision` (administrator review)
- `POST /api/subject-registration/subjects`, `PATCH|DELETE /api/subject-registration/subjects/:id`, `PATCH /api/subject-registration/sessions/:id` (administrator catalog and policy management)
- `GET|POST /api/results`, `PATCH /api/results/:id/publish`
- `GET|POST /api/fees`, `GET /api/payments`
- `GET /api/enquiries?type=admissions`, `PATCH /api/enquiries/:id/status` (administrator-only admissions enquiry review and decision tracking)
- `POST /api/enquiries/:id/admit` (administrator-only; creates one student profile from an approved admissions enquiry and issues its admission number)
- `GET /api/admissions/config`, `POST /api/admissions/applications`, `GET /api/admissions/applicant/me`
- `GET /api/admissions/applications`, `GET|PATCH /api/admissions/applications/:id` (administrator-only applicant review, status and examination schedule)
- `GET|PATCH /api/admissions/settings` (administrator-only application window, session, number format and default examination settings)
- `POST /api/payments/initialize`, `GET /api/payments/verify/:reference`
- `GET|POST /api/announcements`, `GET /api/activities`
- `GET|POST /api/attendance`
- `POST /api/enquiries`, `POST /api/newsletter`
- `POST /api/account-requests` (public student/parent signup request; no account is activated before verification)
- `GET /api/account-requests`, `PATCH /api/account-requests/:id/status` (administrator only)
- `DELETE /api/account-requests/:id` (administrator only; removes the request record but does not deactivate an account already approved)
- `GET /api/health`

All operational endpoints require a valid bearer token except health, login, public enquiry/newsletter/account-request/admission-application submissions, and public admission form configuration. Applicant dashboard access is restricted to the application linked to that authenticated account. Only administrators can search, edit, schedule, export, or change application status. Portal signup submits an access request only; an administrator must verify identity and provision an account before access is granted. Teachers are constrained to assigned subjects/classes, including result entry and attendance. Students can view only their own published results and linked fee records; parents can view records for linked children. Fee records are initialized unpaid and payment balances are only incremented after server-side Paystack verification. Payments remain unavailable until a server-side `PAYSTACK_SECRET_KEY` is configured.

## Important production work

This is an initial implementation, not a fully deployed school information system. Configure and review real school details, admission policies, academic dates, grading rules, user provisioning, privacy/retention policies, cloud document storage, password reset delivery, formal receipt generation, backups, audit retention, security review and payment webhook handling before production. Public site school statistics, dates, stories, address and contact information are illustrative content and should be replaced with verified school information. The map is a stylized placeholder and not a live Google Maps integration. Administrators provision accounts without public sign-up; teacher-subject assignments must be provisioned by a trusted administrator. The academic calendar and grading thresholds shown in the UI are illustrative pending an administrator-configurable school policy.

The public `/signup` portal request form lets a student or parent choose a strong password. The API stores only a bcrypt hash while the request is pending. An administrator reviews the identity and existing active student admission number(s), then selects **Approve sign-in** under **Access requests**; the account is created and the pending password hash is removed. New requests can be approved directly from the pending queue or marked in review first. Students can sign in with their approved password and admission number; a student profile that already has an account or a pending/approved request cannot receive a second access grant through another request. Student accounts link to the matching existing student profile, and parent accounts link to verified student profiles. Older requests without a submitted password must be provisioned through **User accounts**. Separately, **Admissions Management** tracks public admissions enquiries; approving an enquiry does not itself admit or create a student account.

## Online admission applications

Prospective students can apply at `/admissions/apply` using the public **Apply now** link. The form validates the student's and guardian's contact details, class, address, and Nigeria state/LGA selection on both the client and API. Applicants set a strong password at submission; the server stores only its bcrypt hash, allocates a unique `QMS/ADM/YYYY/NNNN` applicant/examination number using an atomic MongoDB counter and unique indexes, creates the linked `applicant` account, and issues a sign-in token. Successful submission redirects to `/applicant/dashboard`. Applicants may also sign in at `/portal` by selecting **Applicant** and using their application email and password. Their protected dashboard shows profile, application status/history and the printable examination slip; unpublished exam date/time/venue are shown as **Not Yet Announced**.

Administrators and super administrators open **Admission Applications** from the administration sidebar to search/filter applicants, identify likely duplicates, view/print/edit records, update status and individual examination schedules, export a CSV, and configure the number prefix/year, admission session, application window, and default exam schedule/instructions. **Admissions Management** remains available for the existing enquiry-to-student admission workflow; it is separate from the new online application register. Full multi-applicant flow checks run only when `MONGODB_TEST_URI` targets a disposable database whose name ends in `_test`; they never drop the configured school database.
