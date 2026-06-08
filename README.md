# LeagueJudge AI MVP

Local hackathon MVP for adult swim league volunteer certification.

## Run Locally

1. Copy the env template:

   ```bash
   cp .env.example .env.local
   ```

2. Add your OpenAI key to `.env.local`:

   ```bash
   OPENAI_API_KEY=sk-your-key-here
   ```

3. Start the app:

   ```bash
   npm run dev
   ```

4. Open:

   ```text
   http://localhost:3000
   ```

## Demo Flow

- Continue as Maria Khaleel to use the admin workflow.
- Upload a `.txt`, `.md`, or `.pdf` rule document under Admin -> Materials.
- Click Generate AI Questions to create draft quiz questions.
- Approve draft questions in Admin -> Question Bank.
- Switch to Michael Davis to study and take the sample or official test.

## Notes

- No real authentication is used. The login page is a pass-through persona selector.
- State is stored in `data/state.json`.
- Uploaded files are stored in `uploads/`.
- If `OPENAI_API_KEY` is missing or the API call fails, the generator inserts fallback draft questions so the demo can continue.
