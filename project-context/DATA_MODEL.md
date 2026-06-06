# Data Model

This is a starter model for the MVP. It can be simplified for a hackathon demo, but the concepts should stay intact.

## Core Entities

### League

- `id`
- `name`
- `sport`
- `location`
- `season`
- `admin_user_id`

### User

- `id`
- `name`
- `email`
- `role`
- `league_id`
- `is_adult_confirmed`
- `created_at`

Roles:

- `admin`
- `adult_volunteer`

### Document

- `id`
- `league_id`
- `title`
- `file_name`
- `file_type`
- `version`
- `uploaded_by`
- `uploaded_at`
- `status`

### DocumentChunk

- `id`
- `document_id`
- `chunk_text`
- `page_number`
- `section_label`
- `topic_id`

### Topic

- `id`
- `league_id`
- `name`
- `description`
- `parent_topic_id`

### Video

- `id`
- `league_id`
- `topic_id`
- `title`
- `youtube_url`
- `notes`

### KnowledgeCheck

- `id`
- `video_id`
- `topic_id`
- `timestamp_seconds`
- `question_id`
- `created_by`

For MVP, knowledge checks can be manually placed by admins. AI-suggested video checks can be a stretch.

### Question

- `id`
- `league_id`
- `topic_id`
- `document_id`
- `document_chunk_id`
- `question_text`
- `choices_json`
- `correct_choice_index`
- `explanation`
- `difficulty`
- `source_location`
- `status`
- `created_by`
- `approved_by`
- `approved_at`
- `created_at`

Statuses:

- `draft`
- `approved`
- `edited`
- `rejected`
- `archived`

### Test

- `id`
- `league_id`
- `name`
- `description`
- `question_count`
- `passing_score_percent`
- `one_attempt_per_day`
- `is_official`
- `status`

### TestQuestion

- `id`
- `test_id`
- `question_id`
- `position`

### Attempt

- `id`
- `test_id`
- `user_id`
- `started_at`
- `submitted_at`
- `score_percent`
- `passed`
- `attempt_type`

Attempt types:

- `sample`
- `official`

### Answer

- `id`
- `attempt_id`
- `question_id`
- `selected_choice_index`
- `is_correct`

### Certification

- `id`
- `league_id`
- `user_id`
- `test_id`
- `status`
- `passed_at`
- `expires_at`

Statuses:

- `not_started`
- `in_progress`
- `passed`
- `failed`
- `expired`

### AuditLog

- `id`
- `league_id`
- `actor_user_id`
- `action`
- `entity_type`
- `entity_id`
- `created_at`
- `metadata_json`

## Key Relationships

- One league has many users.
- One league has many documents.
- One document has many chunks.
- One league has many topics.
- One topic has many videos.
- One topic has many questions.
- One test has many approved questions.
- One user has many attempts.
- One official passed attempt creates or updates one certification.

## MVP Query Examples

### Admin Dashboard

Show each adult volunteer with:

- name
- email
- certification status
- last attempt date
- attempt count
- latest score

### Attempt Restriction

Before starting an official test:

1. Find the user's latest official attempt for the test.
2. If the attempt was submitted today, block the test.
3. Allow sample tests at any time.

### Question Eligibility

Official tests should only use questions where:

- `status = approved`
- `league_id` matches the test league
- source document is active or accepted for the current season
