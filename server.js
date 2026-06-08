import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const ROOT = resolve(".");
const PUBLIC_DIR = join(ROOT, "public");
const DATA_DIR = join(ROOT, "data");
const UPLOAD_DIR = join(ROOT, "uploads");
const STATE_FILE = join(DATA_DIR, "state.json");
const PORT = Number(process.env.PORT || loadEnv().PORT || 3000);
const HOST = process.env.HOST || loadEnv().HOST || "127.0.0.1";
const MODEL = process.env.OPENAI_MODEL || loadEnv().OPENAI_MODEL || "gpt-4.1-mini";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8"
};

ensureDirs();

const server = createServer(async (req, res) => {
  try {
    if (req.url.startsWith("/api/")) {
      await handleApi(req, res);
      return;
    }

    serveStatic(req, res);
  } catch (error) {
    console.error(error);
    sendJson(res, 500, {
      error: "Internal server error",
      detail: error.message
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`LeagueJudge AI MVP running at http://${HOST}:${PORT}`);
});

function loadEnv() {
  const env = {};
  for (const fileName of [".env", ".env.local"]) {
    const path = join(ROOT, fileName);
    if (!existsSync(path)) continue;

    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      const [rawKey, ...rest] = trimmed.split("=");
      const key = rawKey.trim();
      const value = rest.join("=").trim().replace(/^['"]|['"]$/g, "");
      env[key] = value;
      if (!process.env[key]) process.env[key] = value;
    }
  }
  return env;
}

function ensureDirs() {
  mkdirSync(DATA_DIR, { recursive: true });
  mkdirSync(UPLOAD_DIR, { recursive: true });
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = resolve(join(PUBLIC_DIR, requested));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  if (!existsSync(filePath)) {
    const indexPath = join(PUBLIC_DIR, "index.html");
    sendBuffer(res, 200, readFileSync(indexPath), "text/html; charset=utf-8");
    return;
  }

  sendBuffer(res, 200, readFileSync(filePath), MIME_TYPES[extname(filePath)] || "application/octet-stream");
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;
  const method = req.method;

  if (method === "GET" && path === "/api/state") {
    sendJson(res, 200, getState());
    return;
  }

  if (method === "POST" && path === "/api/demo/reset") {
    const state = seedState();
    saveState(state);
    sendJson(res, 200, state);
    return;
  }

  if (method === "POST" && path === "/api/admin/documents") {
    const state = getState();
    const upload = await parseMultipart(req);
    const file = upload.files.file;

    if (!file) {
      sendJson(res, 400, { error: "A document file is required." });
      return;
    }

    const title = upload.fields.title || file.filename || "Uploaded rule document";
    const extension = extname(file.filename || "").toLowerCase();
    const id = idFor("doc");
    const storedFileName = `${id}${extension || ".txt"}`;
    const storagePath = join(UPLOAD_DIR, storedFileName);
    writeFileSync(storagePath, file.buffer);

    const document = {
      id,
      leagueId: "league-cedar-ridge",
      title,
      fileName: file.filename || storedFileName,
      fileType: detectFileType(file.filename, file.contentType),
      storagePath,
      version: 1,
      uploadedBy: upload.fields.userId || "user-priya",
      uploadedAt: now(),
      status: "ready"
    };

    const chunks = createChunksFromUpload(document, file.buffer);
    if (document.fileType !== "pdf") {
      for (const chunk of chunks) {
        chunk.topicId = ensureTopic(state, chunk.sectionLabel, `Imported from ${title}`);
      }
    }
    state.documents.push(document);
    state.documentChunks.push(...chunks);
    state.auditLogs.push(audit(upload.fields.userId || "user-priya", "document.uploaded", "document", id, { title }));
    saveState(state);

    sendJson(res, 201, {
      document,
      chunks,
      state
    });
    return;
  }

  if (method === "POST" && path === "/api/admin/questions/generate") {
    const body = await parseJson(req);
    const state = getState();
    const result = await generateQuestions(state, body);
    saveState(result.state);
    sendJson(res, 200, result);
    return;
  }

  const questionStatusMatch = path.match(/^\/api\/admin\/questions\/([^/]+)\/(approve|reject|archive)$/);
  if (method === "POST" && questionStatusMatch) {
    const [, questionId, action] = questionStatusMatch;
    const body = await parseJson(req);
    const state = getState();
    const question = state.questions.find((item) => item.id === questionId);

    if (!question) {
      sendJson(res, 404, { error: "Question not found." });
      return;
    }

    question.status = action === "approve" ? "approved" : action === "reject" ? "rejected" : "archived";
    question.updatedAt = now();
    if (question.status === "approved") {
      question.approvedBy = body.userId || "user-priya";
      question.approvedAt = now();
    }
    state.auditLogs.push(audit(body.userId || "user-priya", `question.${question.status}`, "question", questionId));
    saveState(state);
    sendJson(res, 200, { question, state });
    return;
  }

  const questionPatchMatch = path.match(/^\/api\/admin\/questions\/([^/]+)$/);
  if (method === "PATCH" && questionPatchMatch) {
    const [, questionId] = questionPatchMatch;
    const body = await parseJson(req);
    const state = getState();
    const question = state.questions.find((item) => item.id === questionId);

    if (!question) {
      sendJson(res, 404, { error: "Question not found." });
      return;
    }

    Object.assign(question, pick(body, [
      "questionText",
      "choices",
      "correctChoiceIndex",
      "explanation",
      "topicId",
      "difficulty",
      "sourceLocation"
    ]));
    question.status = question.status === "draft" ? "edited" : question.status;
    question.updatedAt = now();
    state.auditLogs.push(audit(body.userId || "user-priya", "question.edited", "question", questionId));
    saveState(state);
    sendJson(res, 200, { question, state });
    return;
  }

  const startMatch = path.match(/^\/api\/volunteer\/tests\/([^/]+)\/start$/);
  if (method === "POST" && startMatch) {
    const [, testId] = startMatch;
    const body = await parseJson(req);
    const state = getState();
    const result = startAttempt(state, testId, body);

    if (result.error) {
      sendJson(res, result.status || 400, result);
      return;
    }

    saveState(state);
    sendJson(res, 201, {
      attempt: result.attempt,
      state
    });
    return;
  }

  const answerMatch = path.match(/^\/api\/volunteer\/attempts\/([^/]+)\/answers$/);
  if (method === "POST" && answerMatch) {
    const [, attemptId] = answerMatch;
    const body = await parseJson(req);
    const state = getState();
    const attempt = state.attempts.find((item) => item.id === attemptId);

    if (!attempt || attempt.status !== "in_progress") {
      sendJson(res, 404, { error: "Active attempt not found." });
      return;
    }

    const existing = state.answers.find((item) => item.attemptId === attemptId && item.questionId === body.questionId);
    if (existing) {
      existing.selectedChoiceIndex = Number(body.selectedChoiceIndex);
    } else {
      state.answers.push({
        id: idFor("answer"),
        attemptId,
        questionId: body.questionId,
        selectedChoiceIndex: Number(body.selectedChoiceIndex),
        isCorrect: null
      });
    }
    saveState(state);
    sendJson(res, 200, { state });
    return;
  }

  const submitMatch = path.match(/^\/api\/volunteer\/attempts\/([^/]+)\/submit$/);
  if (method === "POST" && submitMatch) {
    const [, attemptId] = submitMatch;
    const state = getState();
    const result = submitAttempt(state, attemptId);

    if (result.error) {
      sendJson(res, result.status || 400, result);
      return;
    }

    saveState(state);
    sendJson(res, 200, {
      attempt: result.attempt,
      state
    });
    return;
  }

  sendJson(res, 404, { error: "API route not found." });
}

function getState() {
  if (!existsSync(STATE_FILE)) {
    const state = seedState();
    saveState(state);
    return state;
  }

  return JSON.parse(readFileSync(STATE_FILE, "utf8"));
}

function saveState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

function seedState() {
  const generatedAt = now();
  const topics = [
    {
      id: "topic-stroke-turn",
      leagueId: "league-cedar-ridge",
      name: "Stroke and Turn Judging",
      description: "MCSL responsibilities for observing strokes, turns, finishes, and when to call a disqualification.",
      parentTopicId: null,
      sortOrder: 1
    },
    {
      id: "topic-false-starts",
      leagueId: "league-cedar-ridge",
      name: "Starts and False Starts",
      description: "MCSL starting protocol, starter responsibilities, and false-start confirmation rules.",
      parentTopicId: null,
      sortOrder: 2
    },
    {
      id: "topic-relays",
      leagueId: "league-cedar-ridge",
      name: "Relay Take-Offs",
      description: "Relay take-off judge responsibilities, dual confirmation, running starts, and relay exchange rules.",
      parentTopicId: null,
      sortOrder: 3
    },
    {
      id: "topic-dq",
      leagueId: "league-cedar-ridge",
      name: "Disqualifications and Protests",
      description: "DQ card requirements, referee review, protest timing, and official record procedures.",
      parentTopicId: null,
      sortOrder: 4
    },
    {
      id: "topic-officials",
      leagueId: "league-cedar-ridge",
      name: "Officials and Certification",
      description: "Team official requirements, certification rules, and role expectations.",
      parentTopicId: null,
      sortOrder: 5
    },
    {
      id: "topic-timing",
      leagueId: "league-cedar-ridge",
      name: "Timing and Scoring",
      description: "Official time rules, timer responsibilities, and scoring procedures.",
      parentTopicId: null,
      sortOrder: 6
    },
    {
      id: "topic-technical-strokes",
      leagueId: "league-cedar-ridge",
      name: "Technical Stroke Rules",
      description: "MCSL technical rules for breaststroke, butterfly, backstroke, freestyle, individual medley, and relays.",
      parentTopicId: null,
      sortOrder: 7
    }
  ];

  const documents = [
    {
      id: "doc-swim-rules",
      leagueId: "league-cedar-ridge",
      title: "2026 MCSL Handbook",
      fileName: "2026MCSLHandbook.pdf",
      fileType: "pdf",
      storagePath: null,
      version: 1,
      uploadedBy: "user-priya",
      uploadedAt: generatedAt,
      status: "ready"
    }
  ];

  const documentChunks = [
    {
      id: "chunk-stroke-turn",
      documentId: "doc-swim-rules",
      topicId: "topic-stroke-turn",
      chunkIndex: 1,
      pageNumber: 71,
      sectionLabel: "Guide for Officials - Stroke and Turn Judges",
      chunkText: "MCSL stroke and turn judges determine whether swimmers perform strokes, turns and finishes in accordance with the prescribed rules. A disqualification for illegal technique should be called whenever the judge observes a rule violation, even if it has no effect on the race outcome. A disqualification should not be called if the judge has reasonable doubt that he or she actually saw the presumed fault. If a disqualification is observed, the judge raises a hand immediately, reports to the referee at the end of the event, and should not discuss a potential disqualification before deciding with anyone except the referee."
    },
    {
      id: "chunk-false-starts",
      documentId: "doc-swim-rules",
      topicId: "topic-false-starts",
      chunkIndex: 2,
      pageNumber: 76,
      sectionLabel: "MCSL Technical Rules - Starts and False Starts",
      chunkText: "On the Starter's command Take Your Marks, swimmers immediately assume their starting position and the starter gives the signal when all swimmers are stationary. A swimmer initiating a start before the signal may be disqualified if the referee independently observes and confirms the starter's observation. If the starting signal has already been given, the race continues without recall and the swimmer is disqualified after completion if confirmed. If the recall signal is activated, no swimmer is charged with a false start and the starter restarts the race upon signal by the referee."
    },
    {
      id: "chunk-relays",
      documentId: "doc-swim-rules",
      topicId: "topic-relays",
      chunkIndex: 3,
      pageNumber: 71,
      sectionLabel: "Guide for Officials - Take-Off Judges",
      chunkText: "MCSL take-off judges determine whether a swimmer in a relay leaves the side of the pool before the prior relay swimmer touches the wall. The outgoing swimmer may lean, be off balance, and be in motion; the requirement is that some portion of the outgoing swimmer's foot remains in contact with the take-off surface when the incoming swimmer touches. Judges write an X through early exchanges on the relay take-off slip, do not raise a hand or otherwise communicate the infraction during the race, record independently in writing, must not confer with each other or timers during the event, and dual confirmation is required to confirm an illegal take-off."
    },
    {
      id: "chunk-dq",
      documentId: "doc-swim-rules",
      topicId: "topic-dq",
      chunkIndex: 4,
      pageNumber: 65,
      sectionLabel: "MCSL Rules - Disqualifications and Protests",
      chunkText: "MCSL prohibits use of video equipment to verify or overturn disqualifications or order of finish. DQ cards must follow the MCSL template. For individual events, the DQ card contains the swimmer name and team; for relay events, it contains the relay swimmer number and team name. The card must be signed by the disqualifying official or officials, the referee, and the swimmer's coach or designated team representative. The referee gets the DQ card to the coach for signature before the next event begins, and the card becomes part of the official meet record. Protests involving judgment decisions by starters, stroke and turn judges, and relay take-off judges must be considered and resolved by the referee at the meet. Only the team representative may present these protests, within 30 minutes after scoring is completed."
    },
    {
      id: "chunk-officials",
      documentId: "doc-swim-rules",
      topicId: "topic-officials",
      chunkIndex: 5,
      pageNumber: 47,
      sectionLabel: "MCSL Rules - Officials and Certification",
      chunkText: "Each MCSL team should have at least two MCSL certified referees, two MCSL certified starters, and two MCSL certified stroke and turn judges. An individual must attend a position-specific MCSL clinic to be certified as a referee, starter or stroke and turn judge. To maintain certification, the official must attend an MCSL clinic in that position once every two years. A referee must also be currently certified as a stroke and turn judge. First-time stroke and turn officials must pass an online test with a grade of 85% or higher."
    },
    {
      id: "chunk-timing",
      documentId: "doc-swim-rules",
      topicId: "topic-timing",
      chunkIndex: 6,
      pageNumber: 50,
      sectionLabel: "MCSL Rules - Official Time",
      chunkText: "The official time for each lane is determined by three lane timers with digital watches. The official time is the time of two watches that agree, or, if none agree, the middle time, recorded to hundredths. If only two valid times are available, the official time is the average of those two times and the assistant head timer and referee initial the lane/time sheet. If only one valid time is available, that time becomes official, with assistant head timer and referee initials. If no valid time is available, the order of finish may be determined by the referee or starter's sweep."
    },
    {
      id: "chunk-technical-strokes",
      documentId: "doc-swim-rules",
      topicId: "topic-technical-strokes",
      chunkIndex: 7,
      pageNumber: 79,
      sectionLabel: "MCSL Technical Rules - Stroke Rules",
      chunkText: "In breaststroke, after the start and after each turn the body shall be kept on the breast and the stroke cycle must be one arm stroke and one leg kick in that order; turns and finishes require both hands separated and simultaneous at, above, or below the water. In backstroke, the swimmer pushes off on the back and continues swimming on the back throughout the race, and must finish by touching the wall while on the back. In individual medley, the order is butterfly, backstroke, breaststroke, then freestyle. In a medley relay, the order is backstroke, breaststroke, butterfly, then freestyle."
    }
  ];

  const questions = [
    q("q-1", "topic-officials", "doc-swim-rules", "chunk-officials", "What certified officials should each MCSL team have at minimum?", ["One referee, one starter, and one timer", "Two certified referees, two certified starters, and two certified stroke and turn judges", "Only a referee if the visiting team agrees", "Two coaches and two team representatives"], 1, "The MCSL officials rule says each team should have at least two certified referees, two certified starters, and two certified stroke and turn judges.", "Page 47, General - Officials", "approved"),
    q("q-2", "topic-officials", "doc-swim-rules", "chunk-officials", "How does an official maintain an MCSL referee, starter, or stroke and turn certification?", ["Attend an MCSL clinic in that position once every two years", "Volunteer at one home meet per season", "Submit a timesheet to the team representative", "Watch one online video each season"], 0, "The handbook states that officials maintain certification by attending an MCSL clinic in that position once every two years.", "Page 48, Certification Requirements", "approved"),
    q("q-3", "topic-officials", "doc-swim-rules", "chunk-officials", "What score must a first-time MCSL stroke and turn official earn on the online test?", ["70% or higher", "75% or higher", "80% or higher", "85% or higher"], 3, "First-time stroke and turn officials must pass the online test with a grade of 85% or higher.", "Page 48, Initial Stroke and Turn Certification", "approved"),
    q("q-4", "topic-timing", "doc-swim-rules", "chunk-timing", "How is the official time determined when three valid watch times are available and no two agree?", ["Use the fastest time", "Use the slowest time", "Use the middle time", "Average all three times"], 2, "MCSL official time is the time of two watches that agree, or if none agree, the middle time.", "Page 50, General - Official Time", "approved"),
    q("q-5", "topic-timing", "doc-swim-rules", "chunk-timing", "What happens if only two valid watch times are available for a lane?", ["The swimmer receives no time", "The two times are averaged and the assistant head timer and referee initial the lane/time sheet", "The faster time becomes official automatically", "The race must be re-swum"], 1, "When only two valid times are available, the official time is their average, and the assistant head timer and referee initial the lane/time sheet.", "Page 50, General - Official Time", "approved"),
    q("q-6", "topic-relays", "doc-swim-rules", "chunk-relays", "What is the key requirement for a legal relay take-off?", ["The outgoing swimmer must be motionless until the incoming swimmer touches", "Some portion of the outgoing swimmer's foot must still be in contact with the take-off surface when the incoming swimmer touches", "The outgoing swimmer must wait for a whistle", "The outgoing swimmer must keep both feet flat on the deck"], 1, "MCSL permits the outgoing swimmer to lean or be in motion, but some portion of the foot must remain in contact when the incoming swimmer touches.", "Page 71, Take-Off Judges", "approved"),
    q("q-7", "topic-relays", "doc-swim-rules", "chunk-relays", "What is required to confirm an illegal relay take-off in MCSL?", ["A coach complaint", "A video replay", "Dual confirmation", "A timer's agreement"], 2, "The handbook states that dual confirmation is required to confirm an illegal take-off.", "Page 71, Take-Off Judges", "approved"),
    q("q-8", "topic-relays", "doc-swim-rules", "chunk-relays", "How should take-off judges record an early relay exchange during the race?", ["Raise a hand immediately", "Signal the swimmer to wait next time", "Write an X through the early exchange on the relay take-off slip without signaling during the race", "Tell the timers so they can warn the referee"], 2, "Take-off judges write an X through early exchanges and do not raise a hand or otherwise communicate the infraction during the race.", "Page 71, Take-Off Judges", "approved"),
    q("q-9", "topic-stroke-turn", "doc-swim-rules", "chunk-stroke-turn", "When should a stroke and turn judge call a disqualification for an illegal technique?", ["Only if the swimmer gains an advantage", "Whenever the judge observes a violation of the rules", "Only after asking the coach", "Only if two judges see the same violation"], 1, "The Guide for Officials says illegal technique should be called whenever a stroke and turn judge observes a rule violation, even if it has no effect on the outcome.", "Page 71, Stroke and Turn Judges", "approved"),
    q("q-10", "topic-stroke-turn", "doc-swim-rules", "chunk-stroke-turn", "What should a stroke and turn judge do if they have reasonable doubt that they saw the presumed fault?", ["Call the DQ and let the referee decide", "Do not call the disqualification", "Ask the nearest timer", "Discuss it with the coach before deciding"], 1, "The handbook says a disqualification should not be called if the judge has reasonable doubt that he or she actually saw the presumed fault.", "Page 71, Stroke and Turn Judges", "approved"),
    q("q-11", "topic-stroke-turn", "doc-swim-rules", "chunk-stroke-turn", "What should a stroke and turn judge do immediately after observing a disqualification?", ["Wait until the race ends before signaling", "Raise a hand immediately", "Notify the team representative first", "Write the DQ only if the swimmer wins"], 1, "If a disqualification is observed, the judge indicates this by raising a hand immediately without waiting for the race to finish.", "Page 71-72, Stroke and Turn Judges", "approved"),
    q("q-12", "topic-false-starts", "doc-swim-rules", "chunk-false-starts", "Who must confirm a swimmer's false start before disqualification?", ["The starter alone", "The referee independently observing and confirming the starter's observation", "The head timer", "Both team representatives"], 1, "MCSL false-start rules require the referee to independently observe and confirm the starter's observation.", "Page 77, False Starts", "approved"),
    q("q-13", "topic-false-starts", "doc-swim-rules", "chunk-false-starts", "If a recall signal is activated after a start, what happens under MCSL false-start rules?", ["The first swimmer to move is disqualified", "No swimmer is charged with a false start and the race is restarted on the referee's signal", "The heat is canceled", "Only swimmers who stopped are allowed to restart"], 1, "The handbook says that if the recall signal is activated, no swimmer is charged with a false start and the starter restarts on the referee's signal.", "Page 77, False Starts", "approved"),
    q("q-14", "topic-dq", "doc-swim-rules", "chunk-dq", "What signatures are required on an MCSL DQ card?", ["Only the referee", "The disqualifying official(s), the referee, and the swimmer's coach or designated team representative", "The head timer and computer operator", "Both team representatives only"], 1, "The DQ documentation rule requires the disqualifying official(s), referee, and the swimmer's coach or designated team representative to sign the card.", "Page 65, Disqualifications - Documentation", "approved"),
    q("q-15", "topic-technical-strokes", "doc-swim-rules", "chunk-technical-strokes", "What is the correct order for an MCSL individual medley?", ["Backstroke, breaststroke, butterfly, freestyle", "Butterfly, backstroke, breaststroke, freestyle", "Freestyle, backstroke, breaststroke, butterfly", "Butterfly, breaststroke, backstroke, freestyle"], 1, "The MCSL technical rules state that individual medley is swum butterfly, then backstroke, then breaststroke, then freestyle.", "Page 81, Individual Medley", "approved")
  ];

  return {
    version: 1,
    generatedAt,
    leagues: [
      {
        id: "league-cedar-ridge",
        name: "MCSL - Montgomery County Swim League",
        sport: "swimming",
        location: "Montgomery County, Maryland",
        season: "Summer 2026",
        joinCode: "MCSL2026",
        adminUserId: "user-priya"
      }
    ],
    users: [
      user("user-priya", "Maria Khaleel", "maria.khaleel@leaguejudge.demo", "admin"),
      user("user-michael", "Michael Davis", "michael.volunteer@leaguejudge.demo", "adult_volunteer"),
      user("user-dana", "Dana Lee", "dana.lee@leaguejudge.demo", "adult_volunteer"),
      user("user-jordan", "Jordan Smith", "jordan.smith@leaguejudge.demo", "adult_volunteer"),
      user("user-avery", "Avery Patel", "avery.patel@leaguejudge.demo", "adult_volunteer"),
      user("user-chris", "Chris Nguyen", "chris.nguyen@leaguejudge.demo", "adult_volunteer")
    ],
    documents,
    documentChunks,
    topics,
    videos: [
      {
        id: "video-stroke",
        leagueId: "league-cedar-ridge",
        topicId: "topic-stroke-turn",
        title: "MCSL Stroke and Turn Clinic",
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        notes: "Placeholder training link for the local demo.",
        createdAt: generatedAt
      },
      {
        id: "video-relay",
        leagueId: "league-cedar-ridge",
        topicId: "topic-relays",
        title: "MCSL Relay Take-Off Judging",
        youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        notes: "Placeholder training link for the local demo.",
        createdAt: generatedAt
      }
    ],
    questions,
    tests: [
      {
        id: "test-sample",
        leagueId: "league-cedar-ridge",
        name: "MCSL Sample Official Practice",
        description: "Practice test for adult volunteers. Does not affect certification.",
        questionCount: 5,
        passingScorePercent: 70,
        oneAttemptPerDay: false,
        isOfficial: false,
        status: "active",
        questionIds: ["q-1", "q-4", "q-7", "q-9", "q-15"],
        createdAt: generatedAt
      },
      {
        id: "test-official",
        leagueId: "league-cedar-ridge",
        name: "2026 MCSL Official Certification",
        description: "Official certification test for adult Montgomery County Swim League volunteers.",
        questionCount: 15,
        passingScorePercent: 75,
        oneAttemptPerDay: true,
        isOfficial: true,
        status: "active",
        questionIds: ["q-1", "q-2", "q-3", "q-4", "q-5", "q-6", "q-7", "q-8", "q-9", "q-10", "q-11", "q-12", "q-13", "q-14", "q-15"],
        createdAt: generatedAt
      }
    ],
    attempts: [
      attempt("attempt-michael-sample", "test-sample", "user-michael", "sample", 80, true, daysAgo(1)),
      attempt("attempt-dana-official", "test-official", "user-dana", "official", 88, true, daysAgo(2)),
      attempt("attempt-jordan-official", "test-official", "user-jordan", "official", 63, false, daysAgo(1)),
      attempt("attempt-chris-sample", "test-sample", "user-chris", "sample", 80, true, daysAgo(1))
    ],
    answers: [
      seededAnswer("attempt-michael-sample", "q-1", 1, true),
      seededAnswer("attempt-michael-sample", "q-4", 2, true),
      seededAnswer("attempt-michael-sample", "q-7", 2, true),
      seededAnswer("attempt-michael-sample", "q-9", 0, false),
      seededAnswer("attempt-michael-sample", "q-15", 1, true),
      seededAnswer("attempt-dana-official", "q-1", 1, true),
      seededAnswer("attempt-dana-official", "q-2", 1, true),
      seededAnswer("attempt-dana-official", "q-3", 0, true),
      seededAnswer("attempt-dana-official", "q-4", 1, true),
      seededAnswer("attempt-dana-official", "q-5", 0, true),
      seededAnswer("attempt-dana-official", "q-6", 1, true),
      seededAnswer("attempt-dana-official", "q-7", 0, true),
      seededAnswer("attempt-dana-official", "q-8", 2, false),
      seededAnswer("attempt-jordan-official", "q-1", 1, true),
      seededAnswer("attempt-jordan-official", "q-2", 0, false),
      seededAnswer("attempt-jordan-official", "q-3", 0, true),
      seededAnswer("attempt-jordan-official", "q-4", 2, false),
      seededAnswer("attempt-jordan-official", "q-5", 0, true),
      seededAnswer("attempt-jordan-official", "q-6", 3, false),
      seededAnswer("attempt-jordan-official", "q-7", 0, true),
      seededAnswer("attempt-jordan-official", "q-8", 3, false)
    ],
    certifications: [
      cert("user-michael", "not_started"),
      cert("user-dana", "passed", daysAgo(2)),
      cert("user-jordan", "failed"),
      cert("user-avery", "not_started"),
      cert("user-chris", "not_started")
    ],
    auditLogs: []
  };
}

function user(id, name, email, role) {
  return {
    id,
    name,
    email,
    role,
    leagueId: "league-cedar-ridge",
    isAdultConfirmed: true,
    createdAt: now()
  };
}

function q(id, topicId, documentId, chunkId, questionText, choices, correctChoiceIndex, explanation, sourceLocation, status) {
  const approved = status === "approved";
  return {
    id,
    leagueId: "league-cedar-ridge",
    topicId,
    documentId,
    documentChunkId: chunkId,
    questionText,
    choices,
    correctChoiceIndex,
    explanation,
    difficulty: "beginner",
    sourceLocation,
    sourceDocument: "2026 MCSL Handbook",
    status,
    createdBy: "ai-seed",
    approvedBy: approved ? "user-priya" : null,
    approvedAt: approved ? now() : null,
    createdAt: now(),
    updatedAt: now()
  };
}

function attempt(id, testId, userId, attemptType, scorePercent, passed, submittedAt) {
  const testQuestionIds = testId === "test-official"
    ? ["q-1", "q-2", "q-3", "q-4", "q-5", "q-6", "q-7", "q-8"]
    : ["q-1", "q-4", "q-7", "q-9", "q-15"];

  return {
    id,
    testId,
    userId,
    startedAt: submittedAt,
    submittedAt,
    scorePercent,
    passed,
    attemptType,
    status: "submitted",
    questionIds: testQuestionIds
  };
}

function seededAnswer(attemptId, questionId, selectedChoiceIndex, isCorrect) {
  return {
    id: idFor("answer"),
    attemptId,
    questionId,
    selectedChoiceIndex,
    isCorrect
  };
}

function cert(userId, status, passedAt = null) {
  return {
    id: idFor("cert"),
    leagueId: "league-cedar-ridge",
    userId,
    testId: "test-official",
    status,
    passedAt: status === "passed" ? passedAt || now() : null,
    expiresAt: null
  };
}

async function generateQuestions(state, body) {
  const document = state.documents.find((item) => item.id === body.documentId);
  if (!document) {
    return {
      error: "Document not found.",
      state
    };
  }

  const count = clamp(Number(body.count || 5), 1, 10);
  const topic = state.topics.find((item) => item.id === body.topicId);
  const chunks = state.documentChunks.filter((chunk) => {
    if (chunk.documentId !== document.id) return false;
    if (topic && chunk.topicId && chunk.topicId !== topic.id) return false;
    return true;
  });

  let aiResult;
  try {
    aiResult = await callOpenAIForQuestions({ document, chunks, topic, count });
  } catch (error) {
    console.error("OpenAI generation failed:", error.message);
    aiResult = {
      usedFallback: true,
      warning: error.message,
      questions: fallbackGeneratedQuestions({ document, chunks, topic, count })
    };
  }

  const created = aiResult.questions.slice(0, count).map((item) => {
    const relatedChunk = chunks.find((chunk) => {
      return topic?.id ? chunk.topicId === topic.id : chunk.sectionLabel && item.source_location?.includes(chunk.sectionLabel);
    }) || chunks[0] || state.documentChunks[0];
    const topicId = topic?.id
      || matchTopicId(state, item.topic)
      || (relatedChunk?.topicId)
      || ensureTopic(state, item.topic || relatedChunk?.sectionLabel || "Uploaded Rules", `Generated from ${document.title}`);
    return {
      id: idFor("question"),
      leagueId: "league-cedar-ridge",
      topicId,
      documentId: document.id,
      documentChunkId: relatedChunk?.id || null,
      questionText: item.question,
      choices: item.choices.slice(0, 4),
      correctChoiceIndex: clamp(Number(item.correct_choice_index), 0, 3),
      explanation: item.explanation,
      difficulty: ["beginner", "intermediate", "advanced"].includes(item.difficulty) ? item.difficulty : "beginner",
      sourceLocation: item.source_location || relatedChunk?.sectionLabel || "Uploaded document",
      sourceDocument: document.title,
      status: "draft",
      createdBy: aiResult.usedFallback ? "ai-fallback" : "ai-live",
      approvedBy: null,
      approvedAt: null,
      createdAt: now(),
      updatedAt: now(),
      aiConfidence: item.confidence || "medium"
    };
  });

  state.questions.unshift(...created);
  state.auditLogs.push(audit(body.userId || "user-priya", "questions.generated", "document", document.id, {
    count: created.length,
    usedFallback: Boolean(aiResult.usedFallback),
    warning: aiResult.warning || null
  }));

  return {
    questions: created,
    usedFallback: Boolean(aiResult.usedFallback),
    warning: aiResult.warning || null,
    state
  };
}

async function callOpenAIForQuestions({ document, chunks, topic, count }) {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not set. Add it to .env.local to use live AI generation.");
  }

  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["questions"],
    properties: {
      questions: {
        type: "array",
        minItems: 1,
        maxItems: 10,
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "question",
            "choices",
            "correct_choice_index",
            "explanation",
            "topic",
            "difficulty",
            "source_location",
            "confidence"
          ],
          properties: {
            question: { type: "string" },
            choices: {
              type: "array",
              minItems: 4,
              maxItems: 4,
              items: { type: "string" }
            },
            correct_choice_index: {
              type: "integer",
              enum: [0, 1, 2, 3]
            },
            explanation: { type: "string" },
            topic: { type: "string" },
            difficulty: {
              type: "string",
              enum: ["beginner", "intermediate", "advanced"]
            },
            source_location: { type: "string" },
            confidence: {
              type: "string",
              enum: ["high", "medium", "low"]
            }
          }
        }
      }
    }
  };

  const sourceText = chunks.map((chunk) => {
    return [
      `Source location: Page ${chunk.pageNumber || "n/a"}, ${chunk.sectionLabel || "Section"}`,
      `Topic: ${topic?.name || chunk.sectionLabel || "Unassigned"}`,
      chunk.chunkText
    ].join("\n");
  }).join("\n\n---\n\n");

  const prompt = [
    `Generate ${count} multiple choice certification questions for adult summer swim league volunteers.`,
    topic ? `Focus topic: ${topic.name}.` : "Use the strongest topics in the source material.",
    "Use only the uploaded/admin-provided source material.",
    "Each question must have exactly four choices and one correct answer.",
    "Questions should be practical, clear, and appropriate for adult parent volunteers.",
    "Every question must include a concise explanation and source_location.",
    "If source support is weak, set confidence to low.",
    "",
    `Source document: ${document.title}`,
    sourceText ? `Source material:\n${sourceText}` : "The source material is in the attached uploaded document."
  ].join("\n");

  const content = [
    {
      type: "input_text",
      text: prompt
    }
  ];

  if (document.storagePath && document.fileType === "pdf") {
    const pdf = readFileSync(document.storagePath);
    content.unshift({
      type: "input_file",
      filename: document.fileName,
      file_data: `data:application/pdf;base64,${pdf.toString("base64")}`
    });
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: MODEL,
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text: "You draft source-backed certification questions. The league admin must approve all questions before official use. Return only JSON that matches the schema."
            }
          ]
        },
        {
          role: "user",
          content
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "leaguejudge_quiz_questions",
          strict: true,
          schema
        }
      }
    })
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI request failed (${response.status}): ${detail.slice(0, 700)}`);
  }

  const data = await response.json();
  const text = extractResponseText(data);
  const parsed = JSON.parse(text);
  return {
    usedFallback: false,
    questions: parsed.questions || []
  };
}

function extractResponseText(data) {
  if (typeof data.output_text === "string") return data.output_text;

  const chunks = [];
  for (const output of data.output || []) {
    for (const content of output.content || []) {
      if (typeof content.text === "string") chunks.push(content.text);
      if (typeof content.output_text === "string") chunks.push(content.output_text);
    }
  }

  if (!chunks.length) {
    throw new Error("OpenAI response did not include output text.");
  }

  return chunks.join("");
}

function fallbackGeneratedQuestions({ document, chunks, topic, count }) {
  const usable = chunks.length ? chunks : [{
    sectionLabel: topic?.name || "Uploaded Document",
    pageNumber: 1,
    chunkText: "Adult volunteers should study uploaded league rules, follow assigned official responsibilities, and report only source-backed observations."
  }];

  return Array.from({ length: count }, (_, index) => {
    const chunk = usable[index % usable.length];
    const label = chunk.sectionLabel || topic?.name || "League Rules";
    return {
      question: `According to ${label}, what should an adult volunteer official rely on when making a certification-related decision?`,
      choices: [
        "The uploaded league rule material and personally observed facts",
        "A guess based on another sport",
        "A social media comment",
        "The loudest spectator's opinion"
      ],
      correct_choice_index: 0,
      explanation: "This fallback question is grounded in the MVP rule that certification questions should be based on uploaded league material and admin-approved guidance.",
      topic: topic?.name || label,
      difficulty: "beginner",
      source_location: `Page ${chunk.pageNumber || index + 1}, ${label}`,
      confidence: "medium"
    };
  });
}

function createChunksFromUpload(document, buffer) {
  if (document.fileType === "pdf") {
    return [{
      id: idFor("chunk"),
      documentId: document.id,
      chunkText: "PDF uploaded for AI analysis. Source-backed generated questions will cite locations returned by the model.",
      pageNumber: 1,
      sectionLabel: "Uploaded PDF",
      topicId: null,
      chunkIndex: 1
    }];
  }

  const text = buffer.toString("utf8").replace(/\0/g, "").trim();
  const sections = splitIntoSections(text);
  return sections.map((section, index) => ({
    id: idFor("chunk"),
    documentId: document.id,
    chunkText: section.text,
    pageNumber: index + 1,
    sectionLabel: section.title || `Section ${index + 1}`,
    topicId: null,
    chunkIndex: index + 1
  }));
}

function splitIntoSections(text) {
  if (!text) {
    return [{
      title: "Uploaded Document",
      text: "No text could be extracted from this file."
    }];
  }

  const lines = text.split(/\r?\n/);
  const sections = [];
  let current = {
    title: "Uploaded Document",
    lines: []
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const heading = trimmed.match(/^(#{1,3}\s+|[A-Z][A-Za-z\s]+:)(.+)?$/);

    if (heading && current.lines.join("\n").trim().length > 200) {
      sections.push({
        title: current.title.replace(/^#+\s*/, "").replace(/:$/, ""),
        text: current.lines.join("\n").trim()
      });
      current = {
        title: trimmed.replace(/^#+\s*/, "").replace(/:$/, ""),
        lines: []
      };
    } else {
      if (heading && current.lines.length === 0) {
        current.title = trimmed.replace(/^#+\s*/, "").replace(/:$/, "");
      } else {
        current.lines.push(line);
      }
    }
  }

  if (current.lines.join("\n").trim()) {
    sections.push({
      title: current.title.replace(/^#+\s*/, "").replace(/:$/, ""),
      text: current.lines.join("\n").trim()
    });
  }

  if (sections.length <= 1 && text.length > 1200) {
    return text.match(/[\s\S]{1,1200}(?:\s|$)/g).map((chunk, index) => ({
      title: `Chunk ${index + 1}`,
      text: chunk.trim()
    })).filter((chunk) => chunk.text);
  }

  return sections.slice(0, 12);
}

function startAttempt(state, testId, body) {
  const test = state.tests.find((item) => item.id === testId && item.status === "active");
  if (!test) return { error: "Active test not found.", status: 404 };

  const userId = body.userId || "user-michael";
  const attemptType = test.isOfficial ? "official" : "sample";

  if (test.isOfficial && test.oneAttemptPerDay) {
    const latestToday = state.attempts.find((attempt) => {
      return attempt.userId === userId
        && attempt.testId === test.id
        && attempt.attemptType === "official"
        && attempt.status === "submitted"
        && isSameLocalDay(attempt.submittedAt, now());
    });

    if (latestToday) {
      return {
        error: "Official attempts are limited to one submitted attempt per day.",
        status: 409,
        attempt: latestToday
      };
    }
  }

  const approvedQuestionIds = test.questionIds
    .map((questionId) => state.questions.find((question) => question.id === questionId))
    .filter((question) => question && question.status === "approved")
    .slice(0, test.questionCount)
    .map((question) => question.id);

  if (approvedQuestionIds.length < Math.min(test.questionCount, test.questionIds.length)) {
    return {
      error: "Not enough approved questions are available for this test.",
      status: 400
    };
  }

  const attempt = {
    id: idFor("attempt"),
    testId: test.id,
    userId,
    startedAt: now(),
    submittedAt: null,
    scorePercent: null,
    passed: null,
    attemptType,
    status: "in_progress",
    questionIds: approvedQuestionIds
  };

  state.attempts.push(attempt);
  if (test.isOfficial) upsertCertification(state, userId, "in_progress");
  return { attempt };
}

function submitAttempt(state, attemptId) {
  const attempt = state.attempts.find((item) => item.id === attemptId);
  if (!attempt || attempt.status !== "in_progress") {
    return { error: "Active attempt not found.", status: 404 };
  }

  const test = state.tests.find((item) => item.id === attempt.testId);
  const answers = state.answers.filter((item) => item.attemptId === attempt.id);
  const missing = attempt.questionIds.filter((questionId) => {
    return !answers.some((answer) => answer.questionId === questionId && Number.isInteger(answer.selectedChoiceIndex));
  });

  if (missing.length) {
    return {
      error: "All questions must be answered before submitting.",
      status: 400,
      missing
    };
  }

  let correct = 0;
  for (const answer of answers) {
    if (!attempt.questionIds.includes(answer.questionId)) continue;
    const question = state.questions.find((item) => item.id === answer.questionId);
    answer.isCorrect = question && answer.selectedChoiceIndex === question.correctChoiceIndex;
    if (answer.isCorrect) correct += 1;
  }

  const scorePercent = Math.round((correct / attempt.questionIds.length) * 100);
  const passed = scorePercent >= test.passingScorePercent;

  attempt.submittedAt = now();
  attempt.scorePercent = scorePercent;
  attempt.passed = passed;
  attempt.status = "submitted";

  if (test.isOfficial) {
    upsertCertification(state, attempt.userId, passed ? "passed" : "failed", passed ? attempt.submittedAt : null);
  }

  return { attempt };
}

function upsertCertification(state, userId, status, passedAt = null) {
  let certification = state.certifications.find((item) => {
    return item.userId === userId && item.testId === "test-official";
  });

  if (!certification) {
    certification = cert(userId, "not_started");
    state.certifications.push(certification);
  }

  certification.status = status;
  certification.passedAt = passedAt;
}

async function parseMultipart(req) {
  const contentType = req.headers["content-type"] || "";
  const boundary = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.[1] || contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/)?.[2];

  if (!boundary) {
    throw new Error("Multipart boundary missing.");
  }

  const buffer = await readRaw(req);
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  const parts = [];
  let start = buffer.indexOf(boundaryBuffer) + boundaryBuffer.length + 2;

  while (start > boundaryBuffer.length) {
    const next = buffer.indexOf(boundaryBuffer, start);
    if (next === -1) break;
    const part = buffer.subarray(start, next - 2);
    if (part.length) parts.push(part);
    start = next + boundaryBuffer.length + 2;
  }

  const fields = {};
  const files = {};

  for (const part of parts) {
    const divider = part.indexOf(Buffer.from("\r\n\r\n"));
    if (divider === -1) continue;

    const headerText = part.subarray(0, divider).toString("utf8");
    const body = part.subarray(divider + 4);
    const name = headerText.match(/name="([^"]+)"/)?.[1];
    const filename = headerText.match(/filename="([^"]*)"/)?.[1];
    const contentTypeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i)?.[1];

    if (!name) continue;

    if (filename) {
      files[name] = {
        filename,
        contentType: contentTypeMatch || "application/octet-stream",
        buffer: body
      };
    } else {
      fields[name] = body.toString("utf8");
    }
  }

  return { fields, files };
}

async function parseJson(req) {
  const raw = await readRaw(req);
  if (!raw.length) return {};
  return JSON.parse(raw.toString("utf8"));
}

function readRaw(req) {
  return new Promise((resolveRead, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolveRead(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function detectFileType(fileName = "", contentType = "") {
  const extension = extname(fileName).toLowerCase();
  if (extension === ".pdf" || contentType.includes("pdf")) return "pdf";
  if (extension === ".md" || contentType.includes("markdown")) return "markdown";
  return "text";
}

function matchTopicId(state, topicName = "") {
  const normalized = topicName.toLowerCase();
  return state.topics.find((topic) => {
    return normalized.includes(topic.name.toLowerCase())
      || topic.name.toLowerCase().includes(normalized);
  })?.id;
}

function ensureTopic(state, name = "Uploaded Rules", description = "") {
  const cleanName = toTitle(String(name || "Uploaded Rules").replace(/^#+\s*/, "").replace(/:$/, "").trim() || "Uploaded Rules");
  const existing = state.topics.find((topic) => topic.name.toLowerCase() === cleanName.toLowerCase());
  if (existing) return existing.id;

  const topic = {
    id: idFor("topic"),
    leagueId: "league-cedar-ridge",
    name: cleanName,
    description,
    parentTopicId: null,
    sortOrder: state.topics.length + 1
  };
  state.topics.push(topic);
  return topic.id;
}

function toTitle(value) {
  return String(value)
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function audit(actorUserId, action, entityType, entityId, metadata = {}) {
  return {
    id: idFor("audit"),
    leagueId: "league-cedar-ridge",
    actorUserId,
    action,
    entityType,
    entityId,
    createdAt: now(),
    metadata
  };
}

function pick(source, keys) {
  const result = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      result[key] = source[key];
    }
  }
  return result;
}

function idFor(prefix) {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

function now() {
  return new Date().toISOString();
}

function daysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

function isSameLocalDay(left, right) {
  const a = new Date(left);
  const b = new Date(right);
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function sendJson(res, status, payload) {
  sendBuffer(res, status, Buffer.from(JSON.stringify(payload, null, 2)), "application/json; charset=utf-8");
}

function sendText(res, status, text) {
  sendBuffer(res, status, Buffer.from(text), "text/plain; charset=utf-8");
}

function sendBuffer(res, status, buffer, contentType) {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store"
  });
  res.end(buffer);
}
