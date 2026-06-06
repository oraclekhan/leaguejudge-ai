# Team Prompts

Use these prompts to help teammates start fast while staying aligned.

## Base Prompt For Every Teammate

```text
You are joining this hackathon project.

Here is the shared project context:
[paste PROJECT_CONTEXT.md]

My workstream is:
[engineering / product / AI / sales / demo / pitch]

Use the shared context as the source of truth.
Do not change the core customer, MVP, or demo flow unless you identify a blocker.
Help me produce the next concrete artifact for my workstream.
Challenge weak assumptions and flag anything that could cause team drift.
```

## Engineering Prompt

```text
You are the engineering lead for this hackathon MVP.

Use PROJECT_CONTEXT.md, MVP_SCOPE.md, PRODUCT_REQUIREMENTS.md, AI_WORKFLOW.md, and DATA_MODEL.md.

Task:
Create a build plan for the MVP with:
1. recommended tech stack
2. page routes
3. core components
4. API endpoints
5. database tables
6. fake/demo data needed
7. highest-risk implementation areas
8. what to build first in the next 4 hours

Keep the plan scoped to a working demo, not a production platform.
```

## Product Prompt

```text
You are the product manager for this hackathon MVP.

Use PROJECT_CONTEXT.md, MVP_SCOPE.md, PRODUCT_REQUIREMENTS.md, and DEMO_SCRIPT.md.

Task:
Turn the MVP into a clear user flow for:
1. admin
2. adult volunteer

For each flow, list:
- screens
- primary action
- required data
- success state
- demo risk

Keep the app focused on summer swim league adult certification.
```

## AI Workflow Prompt

```text
You are designing the AI question-generation workflow.

Use PROJECT_CONTEXT.md and AI_WORKFLOW.md.

Task:
Design the AI generation pipeline for the MVP.

Include:
1. document ingestion
2. topic extraction
3. question generation
4. source citation
5. admin review
6. storage format
7. guardrails
8. fallback plan if live generation fails during demo

Assume AI drafts questions but admins approve final certification content.
```

## UI Prompt

```text
You are designing a simple, work-focused UI for a hackathon app.

Use PROJECT_CONTEXT.md, MVP_SCOPE.md, and DEMO_SCRIPT.md.

Task:
Create a screen-by-screen UI outline for LeagueJudge AI.

Include:
1. admin dashboard
2. document upload
3. AI question review
4. test configuration
5. adult study page
6. sample test
7. official test
8. results dashboard

Avoid a marketing landing page. The first screen should show the actual app experience.
```

## Sales And GTM Prompt

```text
You are the GTM lead for this hackathon project.

Use PROJECT_CONTEXT.md and GTM_AND_BUSINESS.md.

Task:
Create a practical launch plan for the first 10 pilot leagues.

Include:
1. ideal first customer
2. outreach message
3. onboarding process
4. success metrics
5. pricing explanation
6. commerce experiment
7. objections and responses

Keep certification free and position commerce as optional value for the league.
```

## Pitch Prompt

```text
You are helping prepare the hackathon judge submission.

Use PROJECT_CONTEXT.md, PITCH_STORY.md, DEMO_SCRIPT.md, and GTM_AND_BUSINESS.md.

Task:
Write a concise judge-facing answer to:
1. What did you build?
2. Who has this problem?
3. What do they do today without your app?
4. Why is that painful?
5. How does your app solve it?
6. What should judges open in the demo?

Make the answer specific, founder-like, and easy to verify.
```

## Demo Rehearsal Prompt

```text
You are the demo coach for this hackathon team.

Use DEMO_SCRIPT.md and PROJECT_CONTEXT.md.

Task:
Create a 5-minute demo talk track.

Include:
1. opening problem statement
2. exact click path
3. what to say on each screen
4. where to mention AI guardrails
5. how to close with business potential
6. backup plan if the app breaks

Keep the story focused on one adult swim league certification workflow.
```

## Customer Interview Prompt

```text
You are helping validate demand for LeagueJudge AI.

Use PROJECT_CONTEXT.md and GTM_AND_BUSINESS.md.

Task:
Create a customer interview guide for a swim league officials chair.

Include:
1. warm-up questions
2. current workflow questions
3. pain severity questions
4. willingness-to-use questions
5. willingness-to-pay or commerce questions
6. questions that could disprove the idea

Avoid leading questions.
```

## Context Update Prompt

```text
We learned new information about the project:
[paste notes]

Use the existing project context below:
[paste PROJECT_CONTEXT.md or relevant file]

Task:
Tell me which context files should be updated and draft the exact changes.

Do not rewrite unrelated sections.
```
