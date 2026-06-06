# Product Requirements

## Personas

### League Admin

The adult volunteer responsible for training and certifying other adult volunteers.

Common titles:

- Officials chair
- Volunteer coordinator
- Meet director
- League board member

### Adult Volunteer

The adult parent or adult league volunteer who needs to learn the rules and pass certification.

## Core Workflows

### Admin Workflow

1. Log in as admin.
2. Create or select a league.
3. Upload rule material.
4. Add or review topics.
5. Add YouTube links for topics.
6. Generate AI draft questions.
7. Review and approve the question bank.
8. Configure the official test.
9. Invite adult volunteers.
10. Monitor readiness and results.

### Adult Volunteer Workflow

1. Register as an adult volunteer.
2. Join the league or accept invite.
3. Review study material.
4. Watch topic videos.
5. Take sample test.
6. Take official test.
7. View certification result.

## Functional Requirements

### Authentication

- Support admin and adult volunteer roles.
- MVP can use simple email/password or magic-link style login.
- Every user must confirm they are an adult.

### Study Material

- Admin can upload PDFs or text-based documents.
- Admin can organize material by topic.
- User can view the material by topic.

### Videos

- Admin can attach YouTube links to topics.
- User can view video links from the study page.
- Stretch: video pauses at admin-defined points and displays a knowledge-check question.

### AI Question Generation

- Admin chooses source material and number of questions.
- AI generates multiple choice questions.
- Every question includes correct answer, explanation, topic, difficulty, and source reference where possible.
- Generated questions enter draft status.
- Draft questions cannot appear on official tests until approved.

### Test Configuration

- Admin can set:
  - Test name
  - Number of questions
  - Passing score
  - Question pool
  - Official attempt rule

- MVP rule: one official attempt per adult volunteer per day.

### Testing

- Sample tests can be taken without affecting official certification.
- Official tests create an attempt record.
- Each answer is saved.
- Result is pass or fail.

### Admin Dashboard

- Show registered adult volunteers.
- Show certification status.
- Show number of attempts.
- Show last attempt date.
- Show pass/fail result.
- Show readiness summary.

## Non-Functional Requirements

- Keep the UI simple and work-focused.
- Prioritize demo clarity over broad feature count.
- Keep generated questions traceable to source material.
- Keep test-taking free from commerce, ads, or distractions.
- Preserve audit history for approved questions and attempts.

## Acceptance Criteria

The MVP is acceptable when:

- Admin can generate and approve at least 10 questions from sample swim rules.
- Adult volunteer can complete a sample test and an official test.
- Official test attempts are limited to one per day.
- Admin dashboard reflects the user result.
- At least one generated question shows a source-backed explanation.
