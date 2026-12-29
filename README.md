![StudentERP — Mobile Academic ERP](./studenterp_banner.jpg)



# StudentERP

StudentERP is a role-based, mobile-first academic ERP for students, faculty, administrators, Examination Cell staff, Accounts staff, and institutional heads. It is an Expo/React Native application backed by Supabase Auth, PostgreSQL, Row Level Security (RLS), database functions, and Edge Functions.

The current mobile scope focuses on academic operations, basic account identity, session-aware fees, and formal receipts. Extended student-information modules will be designed separately for the future web ERP.

## Technology stack

| Layer | Technology | Use |
| --- | --- | --- |
| Mobile app | Expo SDK 57, React 19, React Native 0.86 | Android, iOS, and web client. |
| Navigation | React Navigation 7 native stack | Role-specific screen flows. |
| Backend | Supabase | Authentication, PostgreSQL, RLS, RPCs, Edge Functions, and local development. |
| Client data/auth | `@supabase/supabase-js` | Database, authentication, and Edge Function access. |
| Session persistence | AsyncStorage | Keeps the authenticated session on device. |
| Server functions | TypeScript on Deno | Privileged administrator-only operations. |
| Schema | PostgreSQL SQL migrations | Data model, RLS policies, audit helpers, and courses. |

## Project structure

```text
StudentERP/
+-- App.js                         # authentication gate and role router
+-- index.js                       # Expo entry point
+-- screens/                       # role-specific mobile screens
+-- lib/
|   +-- supabaseClient.js           # Supabase client and persisted auth
|   +-- db.js                       # shared query/error wrapper
|   `-- SafeIndicator.js            # loading indicator wrapper
+-- backend/supabase/
|   +-- migrations/                 # schema, RLS, and RPC migrations
|   +-- functions/                  # privileged Deno Edge Functions
|   `-- config.toml                 # local Supabase configuration
+-- assets/                         # app icons and splash assets
`-- package.json                    # dependencies and commands
```

## Roles and utilities

| Role | Current responsibility |
| --- | --- |
| Student | View dashboard, active academic information, attendance, published results, fee status/history, and basic profile information. |
| Faculty | Work in assigned departments; manage syllabus and routine, mark attendance, inspect attendance history, and view subject results. |
| Administrator | Manage departments, sessions, accounts, roles, activation/reset state, student admission data, department allocation, and course allocation. |
| Examination Cell | Enter, publish, and correct results. Corrections to published results require a reason and create audit records. |
| Accounts | Maintain semester fee records, record payment state, view reports/audit trail, and issue formal payment receipts. |
| Head | View cross-department student/faculty directories and aggregate attendance, result, and fee analytics. |

## Authentication and application flow

```mermaid
flowchart TD
    A[Open app] --> B{Persisted Supabase session?}
    B -- No --> C[Login]
    C --> D[Supabase Auth]
    B -- Yes --> E[Load profile and role]
    D --> E
    E --> F{Password reset required?}
    F -- Yes --> G[Blocking password reset]
    G --> E
    F -- No --> H{Resolved role}
    H --> I[Student screens]
    H --> J[Faculty screens]
    H --> K[Admin screens]
    H --> L[Exam Cell screens]
    H --> M[Accounts screens]
    H --> N[Head dashboard]
    I & J & K & L & M & N --> O[Supabase API protected by RLS]
```

`App.js` keeps the reset-password gate above React Navigation. This prevents a required reset from being bypassed with a back gesture or hardware back button. It also avoids duplicate profile requests and protects state from stale asynchronous responses.

## Core academic model

```text
auth.users --1:1-- profiles --*-- user_roles --*-- roles
                     |
          +----------+----------+
          |                     |
     students                faculty
          |                     |
 student_sessions      faculty_departments
          |                     |
          +---- department + session ---- syllabus / routines
                                              |
                         attendance ----------+

students --*-- courses
students + session --- results / fees --- audit_log
```

### Student mobile profile scope

The mobile profile is deliberately limited to:

- Full name, organisation/enrollment identifier, organisation email, and phone number
- Course, degree, department, active session, and academic semester when available
- Account status and password-reset state

The web ERP will introduce any extended student-information modules separately, with their own consent, retention, and access rules.

## Course and semester fee model

The project has a `courses` lookup table containing a course name, degree, duration in semesters, total course fee, and standard fee per semester. Each student references one course through `students.course_id`; their department and progression history remain in `student_sessions`.

For this release, fees are intentionally simple: one fee record per student and academic session. No item-level fee-component model is required.

```text
courses
  id, name, degree, duration_semesters, total_fees, fees_per_sem
        |
students.course_id
        |
student_sessions (student, department, session, roll number)
        |
fees (student, session, amount_due, amount_paid, status)
        |
audit_log
```

### Fee rules

1. The administrator assigns a course, department, admission session, and roll number while creating a student account.
2. The active session determines the current semester charge for eligible students. A course duration of eight means eight semester obligations at most; a six-semester course stops after semester six.
3. Accounts creates or confirms one `fees` record for each applicable student/session using the course's `fees_per_sem` as the default `amount_due`.
4. `amount_paid` may be lower than `amount_due`, allowing a partial payment.
5. Fee status is calculated server-side:

| Condition | Status |
| --- | --- |
| `amount_paid = 0` and the session is current | `due` |
| `0 < amount_paid < amount_due` | `partial` |
| `amount_paid >= amount_due` | `paid` |
| Balance remains when that session is no longer active | `overdue` |

6. When the institution changes the one active session, a secure backend routine should create/prepare the new fee records, mark unpaid prior-session balances as `overdue`, and create notification records for affected students.
7. The student fee view shows total course fee, standard semester fee, all session dues, total paid, outstanding balance, and the next expected semester fee.

Fee changes and audited corrections must go through the existing database RPC/audit pattern, rather than direct unrestricted client updates.

## Formal receipt structure

The fee receipt retains the classic institutional layout from the reference document. It is not reduced to a summary card. On a mobile device it is shown as a scrollable, zoomable document preview and can be shared or exported as a PDF/printable document.

Every receipt includes:

- Institution logo/name and official-copy label
- Receipt number, receipt date, academic year, session/semester, fee type, and payment mode
- Student name, enrollment number, registration number when available, department, course/program, and degree
- A complete fee summary: total course fee, standard semester fee, current-session payable amount, paid amount, and outstanding balance
- Total payable, amount paid, amount in words, and payment status
- Transaction/DD/cheque/reference number, payment date, issuing bank/provider, and remarks
- Created-by, print timestamp, and authorised-signatory area

The current simple fee model does not include admission, caution, tuition, or term-fee component rows. The receipt instead presents the full session-level fee as one line item, for example: `Semester Fee - Spring 2026`. Componentised charging can be added only in a future finance release without changing the receipt's formal presentation.

Receipt numbers must be generated server-side, unique, and immutable. A receipt represents a recorded payment; unpaid records are fee statements, not payment receipts. Any correction should create an audited adjustment/reversal rather than rewriting an issued receipt.

## Role-specific process flow

1. **Admin:** creates identity and role through `create-account`; student accounts then receive department/session allocation through `assign-student-department` and a course allocation; faculty accounts receive one or more department assignments through `assign-faculty-departments`.
2. **Faculty:** creates session/department syllabus and routines, then records attendance against a scheduled period.
3. **Examination Cell:** enters and publishes results. Students can access only their published results under RLS.
4. **Accounts:** reviews student/session fees, posts paid or partial amounts, uses audited correction logic where required, and generates the formal receipt.
5. **Student:** views only their scoped academic and financial records, including current/overdue status and receipt history.
6. **Head:** reads aggregate reporting across departments and sessions, including collection and outstanding amounts.

## Run locally

Prerequisites: Node.js compatible with Expo SDK 57, npm, Expo Go or a simulator/device. Backend development also requires the Supabase CLI and Docker.

```bash
cd StudentERP
npm install
npm start
```

```bash
npm run android
npm run ios
npm run web
```

For local Supabase development:

```bash
cd backend/supabase
supabase start
supabase db reset
supabase functions serve create-account
```

Deploy the privileged Edge Functions after setting `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as Supabase project secrets:

```bash
supabase functions deploy create-account
supabase functions deploy assign-student-department
supabase functions deploy assign-faculty-departments
```

## Security design

- Supabase Auth uses persisted device sessions through AsyncStorage.
- A mandatory first-password reset blocks all role navigation until completed.
- RLS is the data-access boundary for every client query.
- Edge Functions validate the caller's bearer token and admin role before using service privileges.
- The service-role key must remain server-side; it is never included in the mobile app.
- Audited operations capture actor, reason, before/after values, target record, and time.

## Suggested next improvements

1. **Add a server-side session-rollover function.** It should advance eligible students, create current-session fee records, mark older unpaid balances overdue, and queue notifications atomically.
2. **Add a dedicated notification module.** Students need fee-due, partial-payment, overdue, and payment-receipt alerts; Accounts needs overdue work queues.
3. **Make course allocation atomic.** Move the direct `students.course_id` update into the administrator-only student-assignment Edge Function or a database RPC, so account, department, and course allocation cannot partially succeed.
4. **Finish the mobile navigation shell.** Implement the proposed Home, Profile, Academics, and Notifications tabs while retaining role-specific stacks underneath.
5. **Replace mock profile values with scoped database fields only.** The mobile profile must not fall back to invented personal data.
6. **Introduce receipt PDF generation and server-issued receipt identifiers.** Preserve the formal layout and enable share/print without allowing history to be modified.
7. **Add quality controls.** Configure linting, unit tests, RLS/Edge Function integration tests, migration tests, and end-to-end tests for each role.
8. **Use environment configuration for Supabase.** Keep the anon key configurable per environment and rotate the currently committed key during the move.
9. **Clarify multi-role accounts.** The schema supports several roles while the app selects one; add a role chooser or enforce a single primary role.

## Current implementation notes

- The mobile app is JavaScript-first; Edge Functions are TypeScript.
- Expo configuration supports portrait orientation, Android adaptive icons, iOS tablets, and web.
- The interface currently uses a dark in-app theme while `app.json` declares a light system UI style; align them during UI polish.


