const app = document.querySelector("#app");
const storageKey = "leaguejudge.currentUserId";

let state = null;
let currentUserId = localStorage.getItem(storageKey) || "user-priya";
let questionFilter = "approved";
let busy = false;
let lastMessage = null;

const routes = {
  admin: [
    ["#/admin", "Dashboard"],
    ["#/admin/materials", "Materials"],
    ["#/admin/questions", "Question Bank"],
    ["#/admin/tests", "Tests"]
  ],
  adult_volunteer: [
    ["#/volunteer", "Home"],
    ["#/volunteer/study", "Study"],
    ["#/volunteer/test/sample", "Sample Test"],
    ["#/volunteer/test/official", "Official Test"]
  ]
};

window.addEventListener("hashchange", render);
window.addEventListener("submit", handleSubmit);
window.addEventListener("click", handleClick);
window.addEventListener("change", handleChange);

init();

async function init() {
  await loadState();
  if (!location.hash) location.hash = "#/login";
  render();
}

async function loadState() {
  state = await api("/api/state");
}

function render() {
  if (!state) {
    app.innerHTML = `<div class="loading">Loading LeagueJudge AI...</div>`;
    return;
  }

  const hash = location.hash || "#/login";
  const me = currentUser();

  if (hash === "#/login" || !me) {
    app.innerHTML = renderLogin();
    return;
  }

  app.innerHTML = `
    <div class="app-shell">
      ${renderTopbar(me, hash)}
      <main class="content">
        ${renderMessage()}
        ${renderRoute(hash, me)}
      </main>
    </div>
  `;
}

function renderLogin() {
  const admin = state.users.find((user) => user.role === "admin");
  const volunteer = state.users.find((user) => user.id === "user-michael");

  return `
    <main class="login-screen">
      <section class="login-copy">
        <div class="brand" aria-label="LeagueJudge AI">
          <div class="brand-mark">LJ</div>
          <div>
            <div class="brand-title">LeagueJudge AI</div>
            <div class="brand-subtitle">Adult volunteer certification</div>
          </div>
        </div>
        <div style="height: clamp(40px, 10vh, 96px)"></div>
        <h1>Upload rules. Approve tests. Certify adult volunteers.</h1>
        <p>Local swim leagues can turn existing rule material into source-backed study guides, admin-approved question banks, and official readiness tracking.</p>
      </section>
      <section class="login-panel">
        <div class="login-box">
          <h2>Demo Login</h2>
          <p>No password is needed for this hackathon build. Choose a seeded persona to enter the workflow.</p>
          <div class="persona-grid">
            <button class="persona-card" data-action="select-user" data-user-id="${admin.id}">
              <strong>${escapeHtml(admin.name)}</strong>
              <span>League admin and officials chair</span>
            </button>
            <button class="persona-card" data-action="select-user" data-user-id="${volunteer.id}">
              <strong>${escapeHtml(volunteer.name)}</strong>
              <span>First-year adult parent volunteer</span>
            </button>
          </div>
          <div class="notice" style="margin-top:16px">
            The OpenAI API key stays on the local server. The browser never receives it.
          </div>
        </div>
      </section>
    </main>
  `;
}

function renderTopbar(me, hash) {
  const navRoutes = routes[me.role] || [];
  return `
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">LJ</div>
        <div>
          <div class="brand-title">LeagueJudge AI</div>
          <div class="brand-subtitle">${escapeHtml(league().name)}</div>
        </div>
      </div>
      <nav class="nav" aria-label="Primary">
        ${navRoutes.map(([href, label]) => `<a href="${href}" class="${hash === href ? "active" : ""}">${label}</a>`).join("")}
      </nav>
      <button class="persona-switch" data-action="go-login">${escapeHtml(me.name)} · ${roleLabel(me.role)}</button>
    </header>
  `;
}

function renderRoute(hash, me) {
  if (me.role === "admin") {
    if (hash === "#/admin") return renderAdminDashboard();
    if (hash === "#/admin/materials") return renderMaterials();
    if (hash === "#/admin/questions") return renderQuestions();
    if (hash === "#/admin/tests") return renderTests();
    return renderNotFound("#/admin");
  }

  if (hash === "#/volunteer") return renderVolunteerHome(me);
  if (hash === "#/volunteer/study") return renderStudy();
  if (hash === "#/volunteer/test/sample") return renderTestIntro("test-sample");
  if (hash === "#/volunteer/test/official") return renderTestIntro("test-official");
  if (hash.startsWith("#/volunteer/attempt/")) return renderAttempt(hash.split("/").pop());
  if (hash.startsWith("#/volunteer/results/")) return renderResults(hash.split("/").pop());
  return renderNotFound("#/volunteer");
}

function renderAdminDashboard() {
  const summary = dashboardSummary();
  const rows = volunteerRows();

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Readiness Dashboard</h1>
        <p class="page-description">Track adult volunteer certification before the next meet. The demo data includes seeded volunteers plus live attempts from this browser.</p>
      </div>
      <div class="button-row">
        <button class="btn" data-action="reset-demo">Reset Demo Data</button>
        <a class="btn primary" href="#/admin/materials">Upload Rules</a>
      </div>
    </section>

    <section class="grid four">
      ${metric("Registered adults", summary.total)}
      ${metric("Certified", summary.passed)}
      ${metric("Not started", summary.notStarted)}
      ${metric("Latest pass rate", `${summary.passRate}%`)}
    </section>

    <section class="panel" style="margin-top:18px">
      <h2 class="section-title">Volunteer Status</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Status</th>
              <th>Attempts</th>
              <th>Last Attempt</th>
              <th>Latest Score</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((row) => `
              <tr>
                <td><strong>${escapeHtml(row.name)}</strong></td>
                <td>${escapeHtml(row.email)}</td>
                <td>${status(row.certificationStatus)}</td>
                <td>${row.attemptCount}</td>
                <td>${row.lastAttempt ? formatDate(row.lastAttempt.submittedAt || row.lastAttempt.startedAt) : "None"}</td>
                <td>${row.latestScore == null ? "Not scored" : `${row.latestScore}%`}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderMaterials() {
  const documents = state.documents;
  const topics = state.topics;

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Rule Materials</h1>
        <p class="page-description">Upload league rules, review extracted chunks, and generate source-backed draft quiz questions.</p>
      </div>
      <a class="btn" href="#/admin/questions">Review Questions</a>
    </section>

    <section class="grid two">
      <form class="form-panel" id="uploadForm">
        <h2 class="section-title">Upload Document</h2>
        <div class="field">
          <label for="docTitle">Document title</label>
          <input class="input" id="docTitle" name="title" value="Uploaded Swim Rules" required>
        </div>
        <div class="field">
          <label for="docFile">Rules file</label>
          <input class="input" id="docFile" name="file" type="file" accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf" required>
        </div>
        <button class="btn primary" type="submit" ${busy ? "disabled" : ""}>Upload Material</button>
        <p class="muted small">Text and Markdown are chunked locally. PDFs are sent to OpenAI as file input during generation.</p>
      </form>

      <form class="form-panel" id="generateForm">
        <h2 class="section-title">Generate AI Questions</h2>
        <div class="field">
          <label for="documentId">Source document</label>
          <select id="documentId" name="documentId" required>
            ${documents.map((doc) => `<option value="${doc.id}">${escapeHtml(doc.title)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="topicId">Focus topic</label>
          <select id="topicId" name="topicId">
            <option value="">Let AI choose from source</option>
            ${topics.map((topic) => `<option value="${topic.id}">${escapeHtml(topic.name)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label for="count">Number of questions</label>
          <input class="input" id="count" name="count" type="number" min="1" max="10" value="5">
        </div>
        <button class="btn primary" type="submit" ${busy ? "disabled" : ""}>Generate Draft Questions</button>
        <p class="muted small">Generated questions enter draft status and are not used in official tests until approved.</p>
      </form>
    </section>

    <section class="panel" style="margin-top:18px">
      <h2 class="section-title">Uploaded Documents</h2>
      ${documents.map((doc) => renderDocumentRow(doc)).join("")}
    </section>

    <section class="panel" style="margin-top:18px">
      <h2 class="section-title">Topics And Training Links</h2>
      <div class="grid two">
        ${topics.map((topic) => renderTopicRow(topic)).join("")}
      </div>
    </section>
  `;
}

function renderDocumentRow(doc) {
  const chunks = state.documentChunks.filter((chunk) => chunk.documentId === doc.id);
  return `
    <div class="document-row">
      <div class="row-head">
        <div>
          <strong>${escapeHtml(doc.title)}</strong>
          <div class="muted small">${escapeHtml(doc.fileName)} · ${escapeHtml(doc.fileType)} · ${chunks.length} source chunk${chunks.length === 1 ? "" : "s"}</div>
        </div>
        ${status(doc.status)}
      </div>
      <div class="grid two">
        ${chunks.slice(0, 4).map((chunk) => `
          <div class="notice">
            <strong>${escapeHtml(chunk.sectionLabel || "Section")}</strong>
            <p class="small">${escapeHtml(truncate(chunk.chunkText, 190))}</p>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function renderTopicRow(topic) {
  const questionCount = state.questions.filter((question) => question.topicId === topic.id).length;
  const videos = state.videos.filter((video) => video.topicId === topic.id);

  return `
    <div class="topic-row">
      <div class="row-head">
        <div>
          <strong>${escapeHtml(topic.name)}</strong>
          <div class="muted small">${questionCount} questions · ${videos.length} videos</div>
        </div>
      </div>
      <p class="small muted">${escapeHtml(topic.description || "")}</p>
      ${videos.map((video) => `<a class="small" href="${escapeAttr(video.youtubeUrl)}" target="_blank" rel="noreferrer">${escapeHtml(video.title)}</a>`).join("")}
    </div>
  `;
}

function renderQuestions() {
  const counts = countBy(state.questions, "status");
  const filtered = state.questions.filter((question) => questionFilter === "all" || question.status === questionFilter);

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Question Bank</h1>
        <p class="page-description">AI drafts are never official until the league admin approves them. Review choices, explanations, source references, and status.</p>
      </div>
      <a class="btn primary" href="#/admin/materials">Generate More</a>
    </section>

    <div class="toolbar">
      <div class="tabs">
        ${["draft", "approved", "edited", "rejected", "archived", "all"].map((filter) => `
          <button class="tab ${questionFilter === filter ? "active" : ""}" data-action="set-filter" data-filter="${filter}">
            ${titleCase(filter)} ${filter === "all" ? state.questions.length : counts[filter] || 0}
          </button>
        `).join("")}
      </div>
    </div>

    <section class="grid">
      ${filtered.length ? filtered.map(renderQuestionCard).join("") : `<div class="empty-state">No questions match this filter.</div>`}
    </section>
  `;
}

function renderQuestionCard(question) {
  const topic = state.topics.find((item) => item.id === question.topicId);
  const doc = state.documents.find((item) => item.id === question.documentId);

  return `
    <article class="question-card">
      <div class="row-head">
        <div>
          <span class="source">${escapeHtml(topic?.name || "No topic")}</span>
          <span class="source">${escapeHtml(question.sourceLocation || "No source")}</span>
        </div>
        ${status(question.status)}
      </div>
      <h2 class="section-title">${escapeHtml(question.questionText)}</h2>
      <div class="choice-list">
        ${question.choices.map((choice, index) => `
          <div class="choice ${index === question.correctChoiceIndex ? "correct" : ""}">
            <strong>${String.fromCharCode(65 + index)}</strong>
            <span>${escapeHtml(choice)}</span>
          </div>
        `).join("")}
      </div>
      <p><strong>Explanation:</strong> ${escapeHtml(question.explanation)}</p>
      <p class="muted small">Source document: ${escapeHtml(doc?.title || question.sourceDocument || "Unknown")} · Difficulty: ${escapeHtml(question.difficulty)}</p>
      <div class="button-row">
        <button class="btn primary" data-action="approve-question" data-question-id="${question.id}" ${question.status === "approved" ? "disabled" : ""}>Approve</button>
        <button class="btn" data-action="reject-question" data-question-id="${question.id}" ${question.status === "rejected" ? "disabled" : ""}>Reject</button>
        <button class="btn" data-action="archive-question" data-question-id="${question.id}" ${question.status === "archived" ? "disabled" : ""}>Archive</button>
        <button class="btn ghost" data-action="edit-question" data-question-id="${question.id}">Quick Edit</button>
      </div>
    </article>
  `;
}

function renderTests() {
  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Tests</h1>
        <p class="page-description">Official tests use approved questions only. Sample tests do not affect certification.</p>
      </div>
    </section>
    <section class="grid two">
      ${state.tests.map((test) => {
        const approved = test.questionIds
          .map((id) => state.questions.find((question) => question.id === id))
          .filter((question) => question?.status === "approved");
        return `
          <article class="card">
            <div class="row-head">
              <h2 class="section-title">${escapeHtml(test.name)}</h2>
              ${status(test.isOfficial ? "official" : "sample")}
            </div>
            <p class="muted">${escapeHtml(test.description)}</p>
            <div class="split-line"></div>
            <p><strong>${test.questionCount}</strong> questions · <strong>${test.passingScorePercent}%</strong> passing score</p>
            <p class="muted small">${approved.length} approved questions available. ${test.oneAttemptPerDay ? "One official attempt per day is enabled." : "Attempts are unrestricted."}</p>
          </article>
        `;
      }).join("")}
    </section>
  `;
}

function renderVolunteerHome(me) {
  const certification = certificationFor(me.id);
  const attempts = attemptsForUser(me.id);
  const official = state.tests.find((test) => test.id === "test-official");
  const latest = latestSubmittedAttempt(me.id);

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Volunteer Home</h1>
        <p class="page-description">Study the league rules, take a practice test, then complete the official adult swim official certification.</p>
      </div>
      ${status(certification?.status || "not_started")}
    </section>

    <section class="grid three">
      ${metric("Certification", titleCase(certification?.status || "not_started"))}
      ${metric("Attempts", attempts.length)}
      ${metric("Latest score", latest?.scorePercent == null ? "None" : `${latest.scorePercent}%`)}
    </section>

    <section class="grid two" style="margin-top:18px">
      <article class="panel">
        <h2 class="section-title">Study Material</h2>
        <p class="muted">Review source chunks and training links organized by topic.</p>
        <a class="btn primary" href="#/volunteer/study">Open Study View</a>
      </article>
      <article class="panel">
        <h2 class="section-title">Official Test</h2>
        <p class="muted">${escapeHtml(official.description)} Passing score is ${official.passingScorePercent}%.</p>
        <div class="button-row">
          <a class="btn" href="#/volunteer/test/sample">Take Sample</a>
          <a class="btn primary" href="#/volunteer/test/official">Take Official</a>
        </div>
      </article>
    </section>
  `;
}

function renderStudy() {
  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">Study Material</h1>
        <p class="page-description">Source-backed material from the league admin. Official test questions are drawn from approved items tied to these topics.</p>
      </div>
      <a class="btn primary" href="#/volunteer/test/sample">Take Sample Test</a>
    </section>

    <section class="grid">
      ${state.topics.map((topic) => {
        const chunks = state.documentChunks.filter((chunk) => chunk.topicId === topic.id);
        const videos = state.videos.filter((video) => video.topicId === topic.id);
        return `
          <article class="panel">
            <div class="row-head">
              <div>
                <h2 class="section-title">${escapeHtml(topic.name)}</h2>
                <p class="muted">${escapeHtml(topic.description || "")}</p>
              </div>
              <span class="source">${chunks.length} source chunk${chunks.length === 1 ? "" : "s"}</span>
            </div>
            ${chunks.map((chunk) => `
              <div class="notice" style="margin-top:10px">
                <strong>${escapeHtml(chunk.sectionLabel || "Section")}</strong>
                <p>${escapeHtml(chunk.chunkText)}</p>
              </div>
            `).join("") || `<div class="notice" style="margin-top:10px">No source chunks are assigned to this topic yet.</div>`}
            ${videos.length ? `
              <div class="split-line"></div>
              <strong>Training videos</strong>
              <div class="grid two" style="margin-top:10px">
                ${videos.map((video) => `
                  <a class="notice" href="${escapeAttr(video.youtubeUrl)}" target="_blank" rel="noreferrer">
                    <strong>${escapeHtml(video.title)}</strong>
                    <div class="small muted">${escapeHtml(video.notes || "Open training link")}</div>
                  </a>
                `).join("")}
              </div>
            ` : ""}
          </article>
        `;
      }).join("")}
    </section>
  `;
}

function renderTestIntro(testId) {
  const test = state.tests.find((item) => item.id === testId);
  const me = currentUser();
  const todayOfficial = test.isOfficial ? state.attempts.find((attempt) => {
    return attempt.userId === me.id
      && attempt.testId === test.id
      && attempt.status === "submitted"
      && sameDay(attempt.submittedAt, new Date().toISOString());
  }) : null;

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">${escapeHtml(test.name)}</h1>
        <p class="page-description">${escapeHtml(test.description)}</p>
      </div>
      ${status(test.isOfficial ? "official" : "sample")}
    </section>

    <section class="panel">
      <div class="grid three">
        ${metric("Questions", test.questionCount)}
        ${metric("Passing score", `${test.passingScorePercent}%`)}
        ${metric("Attempt rule", test.oneAttemptPerDay ? "1 per day" : "Unlimited")}
      </div>
      <div class="split-line"></div>
      ${todayOfficial ? `
        <div class="notice warn">
          You already submitted the official test today. The MVP enforces one official attempt per adult volunteer per day.
        </div>
        <div class="button-row" style="margin-top:14px">
          <a class="btn primary" href="#/volunteer/results/${todayOfficial.id}">View Today's Result</a>
          <a class="btn" href="#/volunteer/study">Return to Study</a>
        </div>
      ` : `
        <p class="muted">Questions are multiple choice. Submit when every question is answered.</p>
        <button class="btn primary" data-action="start-test" data-test-id="${test.id}" ${busy ? "disabled" : ""}>Start ${test.isOfficial ? "Official Test" : "Sample Test"}</button>
      `}
    </section>
  `;
}

function renderAttempt(attemptId) {
  const attempt = state.attempts.find((item) => item.id === attemptId);
  if (!attempt) return renderNotFound("#/volunteer");

  const test = state.tests.find((item) => item.id === attempt.testId);
  if (attempt.status === "submitted") return renderResults(attempt.id);

  const answers = state.answers.filter((answer) => answer.attemptId === attempt.id);
  const answeredIds = new Set(answers.map((answer) => answer.questionId));
  const complete = attempt.questionIds.every((questionId) => answeredIds.has(questionId));

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">${escapeHtml(test.name)}</h1>
        <p class="page-description">Answer every question before submitting. Correct answers are shown after submission.</p>
      </div>
      <span class="status in_progress">In progress</span>
    </section>

    <section class="attempt-layout">
      <div class="grid">
        ${attempt.questionIds.map((questionId, index) => {
          const question = state.questions.find((item) => item.id === questionId);
          const answer = answers.find((item) => item.questionId === questionId);
          return renderAttemptQuestion(question, answer, index + 1, attempt.id);
        }).join("")}
      </div>
      <aside class="panel attempt-nav">
        <h2 class="section-title">Progress</h2>
        <div class="progress-list">
          ${attempt.questionIds.map((questionId, index) => `<button class="progress-dot ${answeredIds.has(questionId) ? "done" : ""}" type="button">${index + 1}</button>`).join("")}
        </div>
        <div class="split-line"></div>
        <p class="muted small">${answeredIds.size} of ${attempt.questionIds.length} answered</p>
        <button class="btn primary" style="width:100%" data-action="submit-attempt" data-attempt-id="${attempt.id}" ${complete && !busy ? "" : "disabled"}>Submit Test</button>
      </aside>
    </section>
  `;
}

function renderAttemptQuestion(question, answer, number, attemptId) {
  return `
    <article class="panel">
      <div class="row-head">
        <span class="question-number">${number}</span>
        <span class="source">${escapeHtml(question.sourceLocation || "Source")}</span>
      </div>
      <h2 class="section-title" style="margin-top:12px">${escapeHtml(question.questionText)}</h2>
      <div class="choice-list">
        ${question.choices.map((choice, index) => `
          <label class="choice">
            <input type="radio" name="${question.id}" value="${index}" data-action="save-answer" data-attempt-id="${attemptId}" data-question-id="${question.id}" ${answer?.selectedChoiceIndex === index ? "checked" : ""}>
            <span>${escapeHtml(choice)}</span>
          </label>
        `).join("")}
      </div>
    </article>
  `;
}

function renderResults(attemptId) {
  const attempt = state.attempts.find((item) => item.id === attemptId);
  if (!attempt) return renderNotFound("#/volunteer");

  const test = state.tests.find((item) => item.id === attempt.testId);
  const answers = state.answers.filter((answer) => answer.attemptId === attempt.id);

  return `
    <section class="page-header">
      <div>
        <h1 class="page-title">${attempt.passed ? "Passed" : "Result"}</h1>
        <p class="page-description">${escapeHtml(test.name)} submitted ${attempt.submittedAt ? formatDate(attempt.submittedAt) : ""}.</p>
      </div>
      ${status(attempt.passed ? "passed" : "failed")}
    </section>

    <section class="grid three">
      ${metric("Score", `${attempt.scorePercent}%`)}
      ${metric("Passing score", `${test.passingScorePercent}%`)}
      ${metric("Attempt type", titleCase(attempt.attemptType))}
    </section>

    <section class="panel" style="margin-top:18px">
      <h2 class="section-title">Review</h2>
      ${attempt.questionIds.map((questionId, index) => {
        const question = state.questions.find((item) => item.id === questionId);
        const answer = answers.find((item) => item.questionId === questionId);
        return renderResultRow(question, answer, index + 1);
      }).join("")}
      <div class="button-row" style="margin-top:16px">
        <a class="btn" href="#/volunteer/study">Study Again</a>
        <a class="btn primary" href="#/volunteer">Volunteer Home</a>
      </div>
    </section>
  `;
}

function renderResultRow(question, answer, number) {
  return `
    <article class="result-row">
      <div class="row-head">
        <strong>${number}. ${escapeHtml(question.questionText)}</strong>
        ${status(answer?.isCorrect ? "correct" : "missed")}
      </div>
      <div class="choice-list">
        ${question.choices.map((choice, index) => {
          const isCorrect = index === question.correctChoiceIndex;
          const wasSelected = answer?.selectedChoiceIndex === index;
          return `
            <div class="choice ${isCorrect ? "correct" : wasSelected ? "incorrect" : ""}">
              <strong>${String.fromCharCode(65 + index)}</strong>
              <span>${escapeHtml(choice)}${wasSelected ? " · selected" : ""}${isCorrect ? " · correct" : ""}</span>
            </div>
          `;
        }).join("")}
      </div>
      <p><strong>Explanation:</strong> ${escapeHtml(question.explanation)}</p>
      <span class="source">${escapeHtml(question.sourceLocation || "Source")}</span>
    </article>
  `;
}

function renderNotFound(fallback) {
  return `
    <section class="empty-state">
      <h1 class="section-title">Page not found</h1>
      <p>The route is not part of this hackathon MVP.</p>
      <a class="btn primary" href="${fallback}">Return</a>
    </section>
  `;
}

function renderMessage() {
  if (!lastMessage) return "";
  return `<div class="notice ${lastMessage.type || ""}" style="margin-bottom:18px">${escapeHtml(lastMessage.text)}</div>`;
}

async function handleSubmit(event) {
  if (event.target.id === "uploadForm") {
    event.preventDefault();
    await uploadDocument(event.target);
  }

  if (event.target.id === "generateForm") {
    event.preventDefault();
    await generateQuestions(event.target);
  }
}

async function handleClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target) return;

  const action = target.dataset.action;

  if (action === "select-user") {
    currentUserId = target.dataset.userId;
    localStorage.setItem(storageKey, currentUserId);
    const user = currentUser();
    location.hash = user.role === "admin" ? "#/admin" : "#/volunteer";
    return;
  }

  if (action === "go-login") {
    location.hash = "#/login";
    return;
  }

  if (action === "reset-demo") {
    if (!confirm("Reset the local demo data? Uploaded/generated content and attempts will be replaced with the seed dataset.")) return;
    await mutate(() => api("/api/demo/reset", { method: "POST" }), "Demo data reset.");
    return;
  }

  if (action === "set-filter") {
    questionFilter = target.dataset.filter;
    render();
    return;
  }

  if (action === "approve-question") {
    await updateQuestionStatus(target.dataset.questionId, "approve");
    return;
  }

  if (action === "reject-question") {
    await updateQuestionStatus(target.dataset.questionId, "reject");
    return;
  }

  if (action === "archive-question") {
    await updateQuestionStatus(target.dataset.questionId, "archive");
    return;
  }

  if (action === "edit-question") {
    await quickEditQuestion(target.dataset.questionId);
    return;
  }

  if (action === "start-test") {
    await startTest(target.dataset.testId);
    return;
  }

  if (action === "submit-attempt") {
    await submitAttempt(target.dataset.attemptId);
  }
}

async function handleChange(event) {
  const target = event.target;
  if (target.dataset.action !== "save-answer") return;

  await api(`/api/volunteer/attempts/${target.dataset.attemptId}/answers`, {
    method: "POST",
    body: {
      questionId: target.dataset.questionId,
      selectedChoiceIndex: Number(target.value)
    }
  }).then(updateStateFromResponse);
  render();
}

async function uploadDocument(form) {
  busy = true;
  lastMessage = { type: "", text: "Uploading document..." };
  render();

  try {
    const formData = new FormData(form);
    formData.append("userId", currentUserId);
    const response = await fetch("/api/admin/documents", {
      method: "POST",
      body: formData
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Upload failed.");
    state = result.state;
    lastMessage = { type: "ok", text: `Uploaded ${result.document.title}.` };
  } catch (error) {
    lastMessage = { type: "warn", text: error.message };
  } finally {
    busy = false;
    render();
  }
}

async function generateQuestions(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  busy = true;
  lastMessage = { type: "", text: "Generating draft questions with AI..." };
  render();

  try {
    const result = await api("/api/admin/questions/generate", {
      method: "POST",
      body: {
        documentId: data.documentId,
        topicId: data.topicId || null,
        count: Number(data.count || 5),
        userId: currentUserId
      }
    });
    updateStateFromResponse(result);
    questionFilter = "draft";
    location.hash = "#/admin/questions";
    lastMessage = {
      type: result.usedFallback ? "warn" : "ok",
      text: result.usedFallback
        ? `Generated ${result.questions.length} fallback draft questions. ${result.warning || ""}`.trim()
        : `Generated ${result.questions.length} AI draft questions.`
    };
  } catch (error) {
    lastMessage = { type: "warn", text: error.message };
  } finally {
    busy = false;
    render();
  }
}

async function updateQuestionStatus(questionId, action) {
  await mutate(() => api(`/api/admin/questions/${questionId}/${action}`, {
    method: "POST",
    body: { userId: currentUserId }
  }), `Question ${action === "approve" ? "approved" : action === "reject" ? "rejected" : "archived"}.`);
}

async function quickEditQuestion(questionId) {
  const question = state.questions.find((item) => item.id === questionId);
  const text = prompt("Edit question text", question.questionText);
  if (!text || text === question.questionText) return;

  await mutate(() => api(`/api/admin/questions/${questionId}`, {
    method: "PATCH",
    body: {
      userId: currentUserId,
      questionText: text
    }
  }), "Question edited.");
}

async function startTest(testId) {
  busy = true;
  lastMessage = null;
  render();

  try {
    const result = await api(`/api/volunteer/tests/${testId}/start`, {
      method: "POST",
      body: { userId: currentUserId }
    });
    updateStateFromResponse(result);
    location.hash = `#/volunteer/attempt/${result.attempt.id}`;
  } catch (error) {
    lastMessage = { type: "warn", text: error.message };
  } finally {
    busy = false;
    render();
  }
}

async function submitAttempt(attemptId) {
  await mutate(async () => {
    const result = await api(`/api/volunteer/attempts/${attemptId}/submit`, { method: "POST" });
    location.hash = `#/volunteer/results/${attemptId}`;
    return result;
  }, "Test submitted.");
}

async function mutate(callback, message) {
  busy = true;
  lastMessage = null;
  render();
  try {
    const result = await callback();
    updateStateFromResponse(result);
    lastMessage = { type: "ok", text: message };
  } catch (error) {
    lastMessage = { type: "warn", text: error.message };
  } finally {
    busy = false;
    render();
  }
}

async function api(path, options = {}) {
  const fetchOptions = {
    method: options.method || "GET",
    headers: {}
  };

  if (options.body) {
    fetchOptions.headers["Content-Type"] = "application/json";
    fetchOptions.body = JSON.stringify(options.body);
  }

  const response = await fetch(path, fetchOptions);
  const result = await response.json();

  if (!response.ok || result.error) {
    throw new Error(result.error || `Request failed with status ${response.status}`);
  }

  return result;
}

function updateStateFromResponse(result) {
  if (result.state) state = result.state;
  else if (result.version && result.leagues) state = result;
}

function currentUser() {
  return state.users.find((user) => user.id === currentUserId);
}

function league() {
  return state.leagues[0];
}

function dashboardSummary() {
  const rows = volunteerRows();
  const total = rows.length;
  const passed = rows.filter((row) => row.certificationStatus === "passed").length;
  const notStarted = rows.filter((row) => row.certificationStatus === "not_started").length;
  const submitted = rows.filter((row) => row.latestScore != null);
  const passRate = submitted.length ? Math.round((rows.filter((row) => row.latestPassed).length / submitted.length) * 100) : 0;

  return {
    total,
    passed,
    notStarted,
    passRate
  };
}

function volunteerRows() {
  return state.users
    .filter((user) => user.role === "adult_volunteer")
    .map((user) => {
      const attempts = attemptsForUser(user.id).filter((attempt) => attempt.status === "submitted");
      const lastAttempt = attempts.toSorted((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))[0] || null;
      const certification = certificationFor(user.id);
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        certificationStatus: certification?.status || "not_started",
        attemptCount: attempts.length,
        lastAttempt,
        latestScore: lastAttempt?.scorePercent ?? null,
        latestPassed: Boolean(lastAttempt?.passed)
      };
    });
}

function attemptsForUser(userId) {
  return state.attempts.filter((attempt) => attempt.userId === userId);
}

function latestSubmittedAttempt(userId) {
  return attemptsForUser(userId)
    .filter((attempt) => attempt.status === "submitted")
    .toSorted((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))[0] || null;
}

function certificationFor(userId) {
  return state.certifications.find((item) => item.userId === userId && item.testId === "test-official");
}

function metric(label, value) {
  return `
    <article class="card metric">
      <div class="metric-label">${escapeHtml(label)}</div>
      <div class="metric-value">${escapeHtml(String(value))}</div>
    </article>
  `;
}

function status(value) {
  const label = titleCase(String(value || "unknown"));
  const className = String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "_");
  return `<span class="status ${className}">${escapeHtml(label)}</span>`;
}

function countBy(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + 1;
    return acc;
  }, {});
}

function roleLabel(role) {
  return role === "admin" ? "Admin" : "Volunteer";
}

function titleCase(value) {
  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function sameDay(left, right) {
  const a = new Date(left);
  const b = new Date(right);
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function truncate(value, max) {
  return value.length > max ? `${value.slice(0, max - 1)}...` : value;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}
