# Technical Build Plan

## Goal

Build the hackathon MVP around one complete demo loop:

Admin uploads swim rules -> AI drafts source-backed questions -> admin approves -> adult volunteer studies and tests -> admin sees readiness.

The MVP should optimize for demo clarity, traceability, and a believable path to production. Do not build minor accounts, commerce, multi-sport flows, or fully automated certification.

## Stack

### Recommended Hackathon Stack

- Web app: Next.js App Router with TypeScript.
- UI: Tailwind CSS plus a small component layer such as shadcn/ui.
- Database: Supabase Postgres.
- Authentication: no real authentication for the hackathon. Use a pass-through login page that lets the judge choose a seeded demo persona.
- Demo session: store the selected `demo_user_id` in a cookie or local storage value. Server routes can read this value to choose the current seeded user.
- File storage: Supabase Storage for uploaded rule PDFs and text files.
- AI: OpenAI API for topic extraction and question generation.
- Document extraction:
  - MVP path: support `.txt`, `.md`, and a demo PDF with server-side text extraction.
  - Fastest reliable fallback: seed extracted text for the demo document.
- ORM/query layer: Prisma or Supabase server client. Pick one; for speed, Supabase client is enough.
- Deployment: Vercel for the app, Supabase hosted project for database and storage.

### Why This Stack

- Next.js keeps admin, volunteer, and API routes in one project.
- Supabase gives Postgres and file storage without building infrastructure.
- Postgres is strong enough for auditability, attempt enforcement, and future reporting.
- The AI workflow can run in server actions or route handlers without exposing API keys.
- Skipping real authentication removes setup risk and keeps the hackathon demo focused on the certification workflow.

## App Routes

### Public And Demo Login

- `/`
  - Simple role-aware redirect page.
  - If no demo user is selected, redirect to `/login`.
- `/login`
  - Pass-through demo selector.
  - Buttons:
    - Continue as `Priya Sharma`, league admin.
    - Continue as `Michael Davis`, adult volunteer.
  - Sets the selected demo user in cookie or local storage and redirects to `/admin` or `/volunteer`.
- `/register`
  - Optional no-password adult volunteer profile form.
  - For the core demo, this can be skipped in favor of seeded adult volunteers.
  - If shown, it only collects name, email, adult confirmation, and league code.
- `/join/[leagueCode]`
  - Adult volunteer joins or previews the demo league.
  - Can be mocked with a fixed demo league code.

### Admin

- `/admin`
  - Readiness dashboard.
  - Shows volunteers, certification status, attempt count, last attempt date, latest score, and pass/fail.
- `/admin/league`
  - League profile and season settings.
  - For MVP, mostly seeded and editable name/location only.
- `/admin/materials`
  - Upload documents.
  - View extracted topics, document status, and topic-linked videos.
- `/admin/materials/[documentId]`
  - Document detail with chunks, source references, and generated topics.
- `/admin/topics`
  - Topic and sub-topic management.
  - Add YouTube links to topics.
- `/admin/questions`
  - Draft, approved, rejected, archived question bank.
  - Filters by status, topic, difficulty, and source document.
- `/admin/questions/[questionId]`
  - Review/edit one question.
  - Approve, reject, archive, or save edited version.
- `/admin/generate`
  - Select source document/topic and number of questions.
  - Trigger AI generation.
  - Show generated draft questions.
- `/admin/tests`
  - List tests and current official certification test.
- `/admin/tests/[testId]/configure`
  - Test name, question count, passing score, official/sample flag, and one-attempt-per-day toggle.
- `/admin/attempts`
  - Attempt history and export-ready table.

### Adult Volunteer

- `/volunteer`
  - Volunteer home showing study progress, sample test entry, official test entry, and certification status.
- `/volunteer/study`
  - Topic-based study view.
  - Shows document excerpts, source labels, and video links.
- `/volunteer/study/[topicId]`
  - Topic detail with source chunks and videos.
- `/volunteer/test/sample`
  - Start or resume a sample test.
  - Does not affect certification.
- `/volunteer/test/official`
  - Start official test.
  - Enforces one official submitted attempt per user per day.
- `/volunteer/attempts/[attemptId]`
  - Test-taking page for active attempt.
- `/volunteer/results/[attemptId]`
  - Score, pass/fail result, explanations, and missed topics.

## Database Schema

Use UUID primary keys for all tables. Include `created_at` and `updated_at` on mutable tables. Keep JSON columns only where the MVP benefits from speed, such as choices and metadata.

### `leagues`

- `id uuid primary key`
- `name text not null`
- `sport text not null default 'swimming'`
- `location text`
- `season text`
- `join_code text unique`
- `admin_user_id uuid`
- `created_at timestamptz not null default now()`

### `users`

- `id uuid primary key`
- `name text not null`
- `email text not null unique`
- `role text not null check (role in ('admin', 'adult_volunteer'))`
- `league_id uuid references leagues(id)`
- `is_adult_confirmed boolean not null default false`
- `created_at timestamptz not null default now()`

### `documents`

- `id uuid primary key`
- `league_id uuid not null references leagues(id)`
- `title text not null`
- `file_name text not null`
- `file_type text not null`
- `storage_path text`
- `version integer not null default 1`
- `uploaded_by uuid references users(id)`
- `uploaded_at timestamptz not null default now()`
- `status text not null check (status in ('uploaded', 'processing', 'ready', 'failed', 'archived'))`

### `document_chunks`

- `id uuid primary key`
- `document_id uuid not null references documents(id)`
- `chunk_text text not null`
- `page_number integer`
- `section_label text`
- `topic_id uuid references topics(id)`
- `chunk_index integer not null`

### `topics`

- `id uuid primary key`
- `league_id uuid not null references leagues(id)`
- `name text not null`
- `description text`
- `parent_topic_id uuid references topics(id)`
- `sort_order integer not null default 0`

### `videos`

- `id uuid primary key`
- `league_id uuid not null references leagues(id)`
- `topic_id uuid references topics(id)`
- `title text not null`
- `youtube_url text not null`
- `notes text`
- `created_at timestamptz not null default now()`

### `questions`

- `id uuid primary key`
- `league_id uuid not null references leagues(id)`
- `topic_id uuid references topics(id)`
- `document_id uuid references documents(id)`
- `document_chunk_id uuid references document_chunks(id)`
- `question_text text not null`
- `choices_json jsonb not null`
- `correct_choice_index integer not null check (correct_choice_index between 0 and 3)`
- `explanation text not null`
- `difficulty text not null check (difficulty in ('beginner', 'intermediate', 'advanced'))`
- `source_location text`
- `status text not null check (status in ('draft', 'approved', 'edited', 'rejected', 'archived'))`
- `created_by uuid references users(id)`
- `approved_by uuid references users(id)`
- `approved_at timestamptz`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

### `tests`

- `id uuid primary key`
- `league_id uuid not null references leagues(id)`
- `name text not null`
- `description text`
- `question_count integer not null`
- `passing_score_percent integer not null`
- `one_attempt_per_day boolean not null default true`
- `is_official boolean not null default false`
- `status text not null check (status in ('draft', 'active', 'archived'))`
- `created_at timestamptz not null default now()`

### `test_questions`

- `id uuid primary key`
- `test_id uuid not null references tests(id)`
- `question_id uuid not null references questions(id)`
- `position integer`
- unique `test_id, question_id`

### `attempts`

- `id uuid primary key`
- `test_id uuid not null references tests(id)`
- `user_id uuid not null references users(id)`
- `started_at timestamptz not null default now()`
- `submitted_at timestamptz`
- `score_percent numeric(5,2)`
- `passed boolean`
- `attempt_type text not null check (attempt_type in ('sample', 'official'))`
- `status text not null check (status in ('in_progress', 'submitted', 'abandoned'))`

Recommended index for the daily official attempt rule:

- index on `attempts(user_id, test_id, attempt_type, submitted_at desc)`

### `answers`

- `id uuid primary key`
- `attempt_id uuid not null references attempts(id)`
- `question_id uuid not null references questions(id)`
- `selected_choice_index integer check (selected_choice_index between 0 and 3)`
- `is_correct boolean`
- unique `attempt_id, question_id`

### `certifications`

- `id uuid primary key`
- `league_id uuid not null references leagues(id)`
- `user_id uuid not null references users(id)`
- `test_id uuid not null references tests(id)`
- `status text not null check (status in ('not_started', 'in_progress', 'passed', 'failed', 'expired'))`
- `passed_at timestamptz`
- `expires_at timestamptz`
- unique `league_id, user_id, test_id`

### `audit_logs`

- `id uuid primary key`
- `league_id uuid references leagues(id)`
- `actor_user_id uuid references users(id)`
- `action text not null`
- `entity_type text not null`
- `entity_id uuid`
- `created_at timestamptz not null default now()`
- `metadata_json jsonb`

## API Endpoints

Use route handlers under `/api`. Server actions are also acceptable for form submissions, but these endpoint boundaries make the MVP easier to test.

### Demo Session And League

- `POST /api/demo/select-user`
  - Body: `user_id` or `persona_key`.
  - Sets the selected seeded user for the browser session.
- `GET /api/demo/me`
  - Returns selected user, role, league, and certification summary.
- `POST /api/demo/register-volunteer`
  - Optional no-password volunteer profile creation for the adult confirmation screen.
  - Can be skipped if the demo uses only seeded users.
- `POST /api/demo/reset`
  - Optional local/demo endpoint that restores seed data for repeated judging runs.
- `POST /api/leagues/join`
  - Joins a league by `join_code`.

### Admin Documents And Topics

- `GET /api/admin/documents`
  - Lists league documents.
- `POST /api/admin/documents`
  - Uploads or registers a document, stores file, extracts text, creates chunks.
- `GET /api/admin/documents/:documentId`
  - Returns document metadata and chunks.
- `POST /api/admin/documents/:documentId/extract-topics`
  - Runs AI topic extraction or applies seeded topic extraction.
- `GET /api/admin/topics`
  - Lists topics with video counts and question counts.
- `POST /api/admin/topics`
  - Creates a topic.
- `PATCH /api/admin/topics/:topicId`
  - Updates topic name, description, or parent.
- `POST /api/admin/topics/:topicId/videos`
  - Adds a YouTube link.
- `DELETE /api/admin/videos/:videoId`
  - Removes a video link.

### AI Generation And Question Bank

- `POST /api/admin/questions/generate`
  - Body: `document_id`, optional `topic_id`, `count`.
  - Selects source chunks, calls AI, validates JSON, stores draft questions.
- `GET /api/admin/questions`
  - Query filters: `status`, `topic_id`, `document_id`.
- `GET /api/admin/questions/:questionId`
  - Returns one question.
- `PATCH /api/admin/questions/:questionId`
  - Edits question text, choices, correct answer, explanation, difficulty, topic, or source.
- `POST /api/admin/questions/:questionId/approve`
  - Sets status to `approved`, records approver and timestamp.
- `POST /api/admin/questions/:questionId/reject`
  - Sets status to `rejected`.
- `POST /api/admin/questions/:questionId/archive`
  - Sets status to `archived`.

### Test Configuration

- `GET /api/admin/tests`
  - Lists tests.
- `POST /api/admin/tests`
  - Creates a sample or official test config.
- `PATCH /api/admin/tests/:testId`
  - Updates question count, passing score, status, and attempt rule.
- `POST /api/admin/tests/:testId/questions`
  - Adds approved questions to the test.
- `DELETE /api/admin/tests/:testId/questions/:questionId`
  - Removes a question from a test.

### Volunteer Study And Testing

- `GET /api/volunteer/study`
  - Returns topics, document chunks, and videos for the volunteer's league.
- `GET /api/volunteer/tests`
  - Returns sample and official test availability.
- `POST /api/volunteer/tests/:testId/start`
  - Creates an attempt.
  - Blocks official attempts if the user has a submitted official attempt for that test on the current league day.
- `GET /api/volunteer/attempts/:attemptId`
  - Returns attempt questions without correct answers.
- `POST /api/volunteer/attempts/:attemptId/answers`
  - Saves or updates one answer.
- `POST /api/volunteer/attempts/:attemptId/submit`
  - Scores the attempt, stores answer correctness, writes certification status for official tests.
- `GET /api/volunteer/attempts/:attemptId/results`
  - Returns score, pass/fail, explanations, and missed topics.

### Admin Dashboard

- `GET /api/admin/dashboard`
  - Returns readiness summary, volunteer rows, latest attempts, attempt counts, and pass/fail status.
- `GET /api/admin/attempts`
  - Returns attempt history.
- `GET /api/admin/export/attempts.csv`
  - Stretch endpoint for CSV export.

## Demo Data

Seed a complete swim league so the demo is not dependent on live setup.

### League

- Name: `Cedar Ridge Summer Swim League`
- Sport: `swimming`
- Location: `Northern Virginia`
- Season: `Summer 2026`
- Join code: `CEDAR2026`

### Demo Users

- Admin:
  - Name: `Priya Sharma`
  - Email: `priya.admin@leaguejudge.demo`
  - Role: `admin`
  - Adult confirmed: `true`
- Adult volunteer:
  - Name: `Michael Davis`
  - Email: `michael.volunteer@leaguejudge.demo`
  - Role: `adult_volunteer`
  - Adult confirmed: `true`

### Demo Topics

- `Stroke and Turn Basics`
- `False Starts`
- `Relay Takeoffs`
- `Disqualification Reporting`

### Demo Videos

- `Stroke and Turn Overview`
  - Attach to `Stroke and Turn Basics`.
  - Use any safe public YouTube training URL or a placeholder URL in local demo mode.
- `Relay Takeoff Judging`
  - Attach to `Relay Takeoffs`.
  - Use any safe public YouTube training URL or a placeholder URL in local demo mode.

### Demo Document

- Title: `Cedar Ridge Swim Officials Quick Rules`
- File name: `cedar-ridge-swim-rules-demo.pdf`
- Store both the original file and extracted chunks.
- Include short sections for the four demo topics, with page or section labels so source citations can display cleanly.

### Demo Questions

Seed at least 16 questions:

- 8 approved questions for official tests.
- 4 draft questions for the AI review screen.
- 2 rejected questions to show admin quality control.
- 2 archived or edited questions to show audit/history depth.

Each question should include:

- Four choices.
- One correct answer.
- Explanation.
- Topic.
- Difficulty.
- Source document.
- Source location such as `Page 2, False Starts`.

### Demo Tests

- Sample test:
  - Name: `Sample Swim Official Practice`
  - 5 questions.
  - Passing score: 70%.
  - Official: `false`.
- Official test:
  - Name: `2026 Swim Official Certification`
  - 8 questions.
  - Passing score: 75%.
  - Official: `true`.
  - One attempt per day: `true`.

### Demo Attempts

Seed enough rows for the admin dashboard:

- Michael Davis:
  - One sample attempt, submitted, 80%, passed.
  - Optionally leave official attempt not started before the live demo.
- Additional adult volunteers:
  - `Dana Lee`: official passed, 88%, 1 attempt.
  - `Jordan Smith`: official failed, 63%, 1 attempt.
  - `Avery Patel`: not started.
  - `Chris Nguyen`: sample passed, official not started.

## Build Order

### Phase 1: Project And Data Foundation

1. Scaffold Next.js, TypeScript, Tailwind, and component primitives.
2. Create Supabase project and environment variables for database and storage.
3. Create database schema and seed script.
4. Seed demo league, users, topics, document chunks, questions, tests, and attempts.
5. Build `/login` as a pass-through demo persona selector.
6. Add role-aware layout based on selected seeded user.

Exit criteria:

- Priya and Michael can be selected from `/login` and load different dashboards from seeded data.

### Phase 2: Volunteer Test Loop

1. Build volunteer study page from seeded topics/chunks/videos.
2. Build sample and official test start flow.
3. Build attempt page with multiple choice answers.
4. Build submit/scoring logic.
5. Enforce one submitted official attempt per user per test per day.
6. Update certification after official submit.
7. Build result page with explanations.

Exit criteria:

- Michael can study, take an official test, see pass/fail, and create attempt/answer/certification records.

### Phase 3: Admin Dashboard And Review

1. Build admin readiness dashboard.
2. Build question bank list with status filters.
3. Build question review/edit page.
4. Implement approve, reject, archive, and edit actions.
5. Build basic test configuration page.

Exit criteria:

- Priya can approve draft questions and see Michael's latest result on the dashboard.

### Phase 4: AI Generation Demo

1. Implement document upload registration and storage.
2. Implement text extraction for `.txt` and the demo PDF path.
3. Implement chunking by page/section/topic.
4. Implement `/api/admin/questions/generate`.
5. Validate AI JSON before insert.
6. Add fallback button or flag to insert pre-generated draft questions if the AI call fails.

Exit criteria:

- Admin can request draft questions and see source-backed drafts appear in the review queue.

### Phase 5: Demo Polish

1. Add clear loading, empty, error, and fallback states.
2. Add persistent demo persona switcher so judges can move between admin and volunteer views.
3. Tune dashboard metrics for a 5 to 7 minute walkthrough.
4. Add seed reset command for repeatable demos.
5. Run through the demo script end to end twice.

Exit criteria:

- The demo works even if live AI generation is slow.

## What Can Be Mocked

- Authentication should be mocked entirely with the pass-through `/login` page and seeded users.
- Authorization can be lightweight role checks against the selected seeded user. This is demo control, not production security.
- Uploaded PDF extraction can be mocked by pre-seeding chunks for the demo document.
- AI generation can have a live path plus a deterministic seeded fallback.
- Topic extraction can be mocked with the four demo swim topics.
- YouTube videos can be plain links or embedded iframes; no timestamp pause logic is needed.
- Email invites and reminders can be represented by a copied join link.
- CSV export is optional and can be a static generated export from current dashboard rows.
- League creation can be seeded; admin can edit the demo league name if needed.
- Document versioning can be represented by a `version` field without full diff UI.
- Audit logs can be written for approvals and attempts, but the audit viewer can be skipped.

## Highest-Risk Features

### AI Grounding And JSON Reliability

Risk:

- The model may return invalid JSON or questions without strong source support.

Mitigation:

- Use strict JSON validation.
- Generate from selected chunks only.
- Require `source_document` and `source_location`.
- Keep pre-generated fallback drafts ready for the demo.

### Document Text Extraction

Risk:

- PDF parsing can fail or produce messy text during the live demo.

Mitigation:

- Support text upload first.
- Pre-seed extracted chunks for the demo PDF.
- Treat full PDF parsing as a production follow-up unless it is trivial.

### Official Attempt Enforcement

Risk:

- Time zone and partial attempts can make the one-per-day rule ambiguous.

Mitigation:

- Enforce against submitted official attempts using the league's configured day boundary.
- For MVP, use America/New_York if no league timezone exists.
- Allow in-progress resume but block a second submitted official attempt on the same day.

### Question Eligibility

Risk:

- Draft or rejected questions might accidentally appear on official tests.

Mitigation:

- Filter official test pools by `questions.status = 'approved'`.
- Re-check eligibility at test start, not just during admin configuration.

### Demo State Drift

Risk:

- Repeated demo runs can leave Michael already blocked from the official test.

Mitigation:

- Add a seed reset command.
- Or use multiple seeded volunteers and make the live volunteer account easy to reset.

### Role Separation

Risk:

- The demo persona selector could allow judges or teammates to switch roles freely.
- That is acceptable for the hackathon, but admin-only actions should still not appear in the volunteer UI.

Mitigation:

- Read the selected seeded user's role in shared demo-session helpers.
- Use role-aware layouts and redirects so each persona sees the right workflow.
- Add simple server-side role checks for admin mutation endpoints to keep app behavior coherent during the demo.

### Scoring And Certification Updates

Risk:

- Attempt answers, score, and certification status can get out of sync.

Mitigation:

- Score and certification update should happen in one server-side transaction.
- Keep result calculation deterministic from saved answers.

## Production Follow-Ups

- Robust PDF extraction with page mapping.
- Real authentication with Supabase Auth, Clerk, Auth.js, or the team's preferred provider.
- Production authorization and row-level security policies for multi-league use.
- League timezone settings.
- Document version diffing and stale-question warnings.
- Better audit log viewer.
- Email invitations and reminders.
- CSV export.
- Admin-defined video knowledge checks.
- Question quality metrics: accepted, edited, rejected, volunteer miss rate by topic.
