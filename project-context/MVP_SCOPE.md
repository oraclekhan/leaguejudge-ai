# MVP Scope

## MVP Goal

Prove that a volunteer-run youth sports league can turn its existing rule material into an adult certification workflow that is easier to administer and easier for parents to complete.

## MVP Sport

Summer swim league officials.

Do not build every sport in the first version. Design the data model so other sports can be added later, but keep the demo and product flow focused on swimming.

## In Scope

### Admin

- Create or select a league.
- Upload rule documents and training material.
- Add topic and sub-topic labels.
- Add YouTube video links for a topic or sub-topic.
- Ask AI to generate draft quiz questions.
- Choose number of questions to generate.
- Choose multiple choice question format for MVP.
- Review AI-generated questions.
- Edit, approve, reject, or archive questions.
- Configure a test from approved questions.
- Set passing score.
- Restrict official attempts to one per user per day.
- View adult volunteer registrations.
- View pass/fail status, attempt count, and readiness dashboard.

### Adult Volunteer

- Register as an adult user.
- Select or join a league.
- View study material uploaded by the admin.
- View YouTube videos attached to each topic.
- Take a sample test.
- Take the official certification test.
- See pass/fail result and explanation after completion.

### AI

- Extract topics from uploaded documents.
- Draft multiple choice questions.
- Provide correct answer and explanation.
- Attach source document and page or section reference when available.
- Suggest difficulty and topic.
- Avoid using questions that are not grounded in uploaded material.

## Optional MVP Stretch

- Add simple video knowledge checks after selected timestamps.
- Let admins define video pause points manually.
- Let AI suggest knowledge-check questions from the linked topic material.
- Export results to CSV.
- Email reminders to adult volunteers who have not passed.

## Out Of Scope For Hackathon MVP

- Accounts for minors.
- Fully automated certification without admin approval.
- Multi-sport certification workflows.
- Payments and commerce checkout.
- Advertising inventory management.
- Vendor marketplace.
- Deep integrations with TeamSnap, SportsEngine, SwimTopia, or other league systems.
- Proctored exams.
- Complex question types beyond multiple choice.
- Live YouTube video control if it slows down the demo.

## MVP Success Criteria

The demo is successful if judges can see:

- A league admin upload or select rule material.
- AI generate draft questions with explanations and source references.
- Admin approve questions.
- Adult volunteer study and take a test.
- Admin view certification status and attempt history.

## Product Promise

Upload rules -> approve test -> certify adult volunteers.
