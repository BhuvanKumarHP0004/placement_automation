# PlaceMe — AI-Powered Voice Mock Interview System

PlaceMe is an end-to-end AI mock interview platform built for technical campus placements. It parses candidate resumes (PDF or raw text) against a target job role, generates personalized 4-pillar interview plans, conducts interactive voice interviews with deterministic vague-answer detection and probing follow-ups, and produces an unbiased 100-point rubric evaluation grounded in direct candidate quotes.

The repository includes **both** the production **n8n workflow suite** (unified 47-node engine + modular exports) and a **standalone FastAPI + Google Gemini backend** (with an intelligent heuristic offline fallback), paired with a browser-based **Web Speech API voice frontend**.

---

## Key Features

- **Personalized Resume & Role Analysis**: Extracts projects, technical skills, and role requirements from uploaded PDF resumes (`PyMuPDF` / n8n PDF extraction) or pasted resume text.
- **4-Pillar Question Planning**: Produces a structured 6-question interview plan spanning:
  - **Projects** (2 questions grounded in the candidate's actual projects)
  - **Technical Knowledge** (2 questions tailored to the target role and listed stack)
  - **Role Requirements** (1 real-world scenario question)
  - **Behavioral Skills** (1 collaboration / ownership / problem-solving question)
- **Voice-First Interactive Interview**:
  - Browser microphone capture via the **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) with live text fallback.
  - Natural interviewer speech via **ElevenLabs TTS** (`/webhook/placeme/tts`) with automatic graceful fallback to browser `window.speechSynthesis`.
  - Visual audio state indicator (`Listening`, `Thinking`, `Speaking`) and live scrolling transcript.
- **Deterministic Vague-Answer Detection & Probing**:
  - Detects overly brief, generic, or metric-free responses (e.g., *"I tested it."*, *"It worked fine."*).
  - Probes with targeted, single-sentence follow-ups asking for concrete metrics, test cases, or trade-offs without giving away the answer (capped per question so the interview keeps moving).
- **Unbiased 100-Point Evaluation & Quote Grounding**:
  - Scores strictly on answer quality while ignoring personal attributes (name, gender, age, college, accent, appearance).
  - Every assessment area is backed by verified direct quotes from the candidate's transcript.
  - Exportable **Mock Interview Report** with one-click browser print / PDF download.
- **1-Click Demo Mode**: Pre-loaded candidate profile and benchmark interaction (`DEMO_SCRIPT.md`) for instant walkthroughs.

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                         Browser Frontend (frontend/)                     │
│  • Web Speech API (Microphone Speech Recognition + Text Fallback)        │
│  • ElevenLabs TTS Client + Browser SpeechSynthesis Fallback              │
│  • Audio Visualizer (Listening / Thinking / Speaking) & Live Transcript  │
│  • Runtime Endpoint Switcher (Local / Public Ngrok) + PDF Report Export  │
└───────────────▲──────────────────────────────────────────┬───────────────┘
                │                                          │ HTTP / Webhooks
                │                                          ▼
┌───────────────┴──────────────────────────────────────────────────────────┐
│                 Option A: n8n Workflow Engine (workflows/)               │
│                                                                          │
│  Unified Workflow: PlaceMe - Unified Mock Interview Engine (47 nodes)    │
│   ├── POST /webhook/placeme/prepare   -> Resume + Gemini 2.5 -> 4-Pillar │
│   ├── POST /webhook/placeme/turn      -> Vague Detector -> Prober/Next   │
│   ├── POST /webhook/placeme/evaluate  -> 100-pt Rubric -> Quote Verifier │
│   └── POST /webhook/placeme/tts       -> ElevenLabs Voice Synthesis      │
│                                                                          │
│  Storage: n8n Data Table `placeme_sessions`                              │
│  Error Handler: `PlaceMe - Errors` (Global Error Trigger)                │
└──────────────────────────────────────────────────────────────────────────┘
                                    OR
┌──────────────────────────────────────────────────────────────────────────┐
│               Option B: Standalone FastAPI Backend (backend/)            │
│                                                                          │
│  • GET  /api/health                 -> Service status                    │
│  • GET  /api/demo & /sample-pdf     -> Demo candidate + generated PDF    │
│  • POST /api/prepare                -> PyMuPDF + Gemini / Heuristic Plan │
│  • POST /api/interview/check-answer -> Vague-answer detector + follow-up │
│  • POST /api/evaluate               -> 100-pt rubric evaluator + quotes  │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 100-Point Evaluation Rubric

Evaluation is strictly demographic-neutral—only the technical substance, reasoning depth, and relevance of the candidate's answers are scored.

| Assessment Area | Max Points | Evaluation Focus |
|---|---|---|
| **Technical Accuracy** | **25** | Correctness of concepts, architectures, frameworks, and metrics |
| **Problem-Solving Depth** | **25** | Articulation of trade-offs, testing methodologies, sample queries, and validation |
| **Relevance to Role** | **20** | Practical alignment with specific target role requirements and edge cases |
| **Communication Clarity** | **15** | Directness, conciseness, and structured technical explanations |
| **Behavioral Responses** | **15** | Ownership, persistence, and collaboration using the STAR framework |
| **Total** | **100** | Strict arithmetic sum of parts (recomputed independently of the LLM) |

> **Grounding Rule:** Every score must cite at least one direct quote verified to exist in the candidate's actual interview utterances.

---

## Quick Start

### 1. Run the Frontend (`frontend/`)

The frontend (`index.html`, `style.css`, `app.js`, `config.js`) is a lightweight, zero-build web application using native browser APIs.

```bash
cd frontend
python3 -m http.server 3000
```

Open `http://localhost:3000` in Google Chrome or Microsoft Edge (recommended for Web Speech API support).

> **Note:** `frontend/config.js` automatically defaults to `http://localhost:5678` when accessed on `localhost` / `127.0.0.1` / `0.0.0.0` / `file://`, and you can switch between **Local (`localhost:5678`)**, **Public Ngrok**, or custom webhook URLs anytime via the **Endpoints** button in the top-right header.

*(Optional)* A `package.json` and `vite.config.js` are also included in `frontend/` if you want to develop with Vite (`npm install && npm run dev`, which proxies `/api` to `http://localhost:8000`).

---

### 2. Option A — Run with n8n Workflows (`workflows/`)

Import the workflow JSON exports from `workflows/` into your n8n instance:

#### Unified All-in-One Workflow (Recommended)
| Workflow Name | File | Workflow ID | Status | Endpoint Paths |
|---|---|---|---|---|
| **PlaceMe - Unified Mock Interview Engine** | `workflows/placeme_unified.json` | `lzOztYgBo1elmEtW` | Active | • `POST /webhook/placeme/prepare`<br>• `POST /webhook/placeme/turn`<br>• `POST /webhook/placeme/evaluate`<br>• `POST /webhook/placeme/tts` |

*Runs all stages (Prepare, Interview Turn, Evaluate, ElevenLabs Voice) inside a single 47-node workflow wired to the shared `placeme_sessions` Data Table, Google Gemini 2.5 Flash, and ElevenLabs TTS.*

#### Modular & Error Workflows
| Workflow Name | File | Workflow ID | Purpose |
|---|---|---|---|
| **PlaceMe - Errors** | `workflows/placeme_errors.json` | `SSD4Vw6Nd1LNFabe` | Global execution error logger |
| **PlaceMe - Prepare** | `workflows/placeme_prepare.json` | `SzPYEMhVOsOfAi4E` | Modular Stage 1 (`POST /webhook/placeme/prepare`) |
| **PlaceMe - Interview Turn** | `workflows/placeme_interview_turn.json` | `0uVhG4DA1RCCmEJF` | Modular Stage 2 (`POST /webhook/placeme/turn`) |
| **PlaceMe - Evaluate** | `workflows/placeme_evaluate.json` | `gGU7GQYcbQNDFoZm` | Modular Stage 3 (`POST /webhook/placeme/evaluate`) |

#### n8n Prerequisites & Credentials
- **LLM Engine:** Google Gemini (`@n8n/n8n-nodes-langchain.lmChatGoogleGemini`, model `models/gemini-2.5-flash`).
- **Voice Engine:** ElevenLabs TTS (`@elevenlabs/n8n-nodes-elevenlabs.elevenLabs`) with automatic fallback to browser `speechSynthesis`.
- **Session Store:** n8n Data Table named **`placeme_sessions`** (ID: `zXr5T66VIZluW6nu`) with columns:
  `session_id`, `candidate_name`, `target_role`, `profile_json`, `question_plan_json`, `transcript_json`, `turn_count`, `follow_up_count`, `current_question_index`, `status`, `report_json`.

---

### 3. Option B — Run the Standalone FastAPI Backend (`backend/`)

The `backend/` directory provides a self-contained Python REST API built with FastAPI, `pymupdf`, and `google-genai`. If `GEMINI_API_KEY` is omitted or offline, it automatically falls back to deterministic heuristic resume parsing, question generation, vague-answer detection, and rubric evaluation.

#### Setup & Launch
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env and optionally set GEMINI_API_KEY=your_gemini_api_key_here

uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

#### Backend Environment Variables (`backend/.env.example`)
| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | *(optional)* | Google Gemini API key; falls back to local heuristic engine if unset |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model ID used by `google-genai` |
| `PORT` | `8000` | Server port |
| `HOST` | `0.0.0.0` | Server bind host |

#### FastAPI Endpoints
| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/demo` | Pre-loaded demo candidate metadata and sample interaction |
| `GET` | `/api/demo/sample-pdf` | Generates and downloads a sample candidate PDF resume (`Candidate_Resume.pdf`) |
| `POST` | `/api/prepare` | Multipart form (`candidate_name`, `target_role`, optional `resume_file`, `is_demo_mode`) returning a 6-question `InterviewPlan` |
| `POST` | `/api/interview/check-answer` | Checks `student_answer` for vagueness and returns a targeted `follow_up` (max 2 per question) or `advance_to_next: true` |
| `POST` | `/api/evaluate` | Evaluates the complete `{candidate_name, target_role, transcript}` against the 100-point rubric |

---

## Environment Configuration (`.env.example`)

Copy `.env.example` to `.env` at the project root if you want to track your n8n webhook URLs locally:

```env
N8N_BASE_URL=http://localhost:5678
PREPARE_WEBHOOK_URL=http://localhost:5678/webhook/placeme/prepare
TURN_WEBHOOK_URL=http://localhost:5678/webhook/placeme/turn
EVALUATE_WEBHOOK_URL=http://localhost:5678/webhook/placeme/evaluate
```

*(Never commit `.env` or API keys to version control—both `.env` and `backend/.env` are excluded in `.gitignore`.)*

---

## Testing Webhooks with cURL

Replace `http://localhost:5678` with your public n8n tunnel URL if testing remotely.

### 1. Stage 1 — Prepare
```bash
curl -X POST http://localhost:5678/webhook/placeme/prepare \
  -H "Content-Type: application/json" \
  -d '{
    "candidate": "Alex Rivera",
    "role": "AI Engineer Intern",
    "resume_text": "Alex Rivera - Computer Science graduate. Projects: 1) Python-based college helpdesk chatbot using FastAPI, FAISS, and LangChain for retrieval. Evaluated with 20 sample test queries against expected answers. 2) PyTorch image classification pipeline on CIFAR-10 with data augmentation achieving 92% validation accuracy. Skills: Python, PyTorch, FastAPI, Docker, SQL, Git."
  }'
```

### 2. Stage 2 — Interview Turn (Vague Response)
```bash
curl -X POST http://localhost:5678/webhook/placeme/turn \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "<YOUR_SESSION_ID>",
    "student_answer": "I tested it."
  }'
```
*Expected Reply:* Targeted follow-up asking for specific test cases or metrics without giving away the answer.

### 3. Stage 2 — Interview Turn (Substantive Response)
```bash
curl -X POST http://localhost:5678/webhook/placeme/turn \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "<YOUR_SESSION_ID>",
    "student_answer": "I checked 20 sample queries against expected answers to calculate retrieval precision and relevance."
  }'
```
*Expected Reply:* Advances to Question 2 from the personalized plan.

### 4. Stage 3 — Evaluate
```bash
curl -X POST http://localhost:5678/webhook/placeme/evaluate \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "<YOUR_SESSION_ID>"
  }'
```
*Expected Reply:* 100-point rubric breakdown, verified evidence quotes, and actionable improvement recommendations.

---

## Demo Walkthrough

See [DEMO_SCRIPT.md](DEMO_SCRIPT.md) for a step-by-step live demo script covering:
1. Auto-Fill Demo Mode & 4-pillar plan generation
2. Voice opening question playback
3. Vague answer detection (`"I tested it."`) and targeted probing follow-up
4. Substantive answer progression with concrete metrics
5. Full 100-point report evaluation and PDF export

---

## Repository Structure

```text
placement_ai/
├── .env.example                    # Example n8n webhook URL configuration
├── .gitignore                      # Excludes .env files, node_modules, venv, __pycache__
├── README.md                       # Complete system documentation
├── DEMO_SCRIPT.md                  # Step-by-step end-to-end demo script
├── backend/                        # Standalone FastAPI backend + offline heuristic fallback
│   ├── .env.example                # Backend environment template (Gemini key, model, host/port)
│   ├── requirements.txt            # Python dependencies (FastAPI, PyMuPDF, google-genai, etc.)
│   ├── main.py                     # FastAPI REST endpoints & optional static dist serving
│   ├── pdf_parser.py               # PyMuPDF resume text extraction & sample PDF generator
│   ├── interviewer_engine.py       # 4-pillar question planner & vague-answer follow-up engine
│   ├── evaluator_engine.py         # Unbiased 100-point rubric evaluator & quote verifier
│   └── demo_data.py                # Pre-loaded demo candidate & benchmark interaction
├── frontend/                       # Browser voice interview UI
│   ├── index.html                  # Main 3-stage UI (Setup -> Live Interview -> Score Report)
│   ├── style.css                   # Responsive styling + print-friendly PDF report styles
│   ├── app.js                      # Web Speech API recognition, TTS, state & webhook calls
│   ├── config.js                   # Local/public webhook endpoints & demo profile config
│   ├── package.json                # Frontend package manifest
│   ├── package-lock.json           # Locked npm dependencies
│   └── vite.config.js              # Optional Vite dev proxy configuration (/api -> :8000)
└── workflows/                      # n8n workflow JSON exports
    ├── placeme_unified.json        # Unified 47-node all-in-one production workflow
    ├── placeme_prepare.json        # Modular Stage 1: Resume parsing & plan generation
    ├── placeme_interview_turn.json # Modular Stage 2: Vague detection & probing turn handler
    ├── placeme_evaluate.json       # Modular Stage 3: 100-pt rubric evaluation & report
    └── placeme_errors.json         # Global error trigger logger
```
