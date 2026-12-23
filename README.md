# 🕵️ Multi-Agent Startup Intelligence Orchestrator

![Python](https://img.shields.io/badge/Python-blue?logo=python&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?logo=langgraph&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-f55036)

Enter a startup name, watch four research agents run in parallel, then get a verified report with source links.

---

## ✨ Features

- **Four agents in parallel**: research, market, competitor and funding
- **Verification step** that flags unsupported claims, conflicts and duplicate sources
- **Real source links**: the LLM cites source numbers, so it can't invent a URL
- **Resume**: rerun only the agents that didn't finish
- **Budgets** for API calls and tokens
- **Prompt-injection filtering** on retrieved text

---

## 🧠 How It Works

```
            ┌──────── plan (supervisor) ────────┐
            ▼            ▼           ▼          ▼
        research      market    competitor   funding      (parallel LangGraph fan-out)
            └────────────┴─────┬─────┴──────────┘
                             gate ── no agent succeeded ──► END (status: failed)
                               │
                            verify  (deterministic checks)
                               │
                            synth   (report) ──► END
```

- **Supervisor**: a LangGraph `StateGraph`. `plan` fans out to 4 agents; `gate` is the conditional router.
- **State**: LangGraph state carries the job id; the full job (agent status, outputs, tools called, events, budget) lives in a dict persisted to SQLite after every event.
- **Resume / inspect**: `GET /api/jobs/{id}` returns everything; `POST /api/jobs/{id}/resume` reruns only agents that are not `done`.
- **Agents** share one pipeline: Tavily search → (optional Wikipedia / HN Algolia) → sanitize → Groq extracts JSON citing source numbers → numbers are mapped back to real URLs. The LLM cannot invent a URL; invalid ids are dropped and the claim is flagged unsupported.
- **Verification agent** (no LLM): unsupported claims, undated market claims, conflicting funding amounts for the same round, duplicate sources, injection flags.

### Budgets

`MAX_API_CALLS` (counts every HTTP attempt) and `MAX_TOKENS` (from Groq usage). When exhausted, remaining agents are marked `skipped` and the job ends `partial`.

### Prompt-injection defence

Retrieved text is stripped of instruction-like sentences (and flagged in the UI), wrapped in `<untrusted>` tags, and the system prompt says to treat it as data. The LLM has no tools, so it cannot act on injected text. This is a heuristic filter, not a guarantee.

---

## 💡 Example

Set `SIMULATE_FAILURE=1`: the first Tavily call times out, the retry log shows in the UI, and the job still completes. Run it for two real startups (e.g. "Zepto", "Razorpay") and export each report with the button in the dashboard.

---

## 🚀 Run Locally

```bash
cp .env.example backend/.env      # add TAVILY_API_KEY and GROQ_API_KEY
cd backend && pip install -r requirements.txt
uvicorn app:app --reload          # http://localhost:8000
# new terminal
cd frontend && npm install && npm run dev   # http://localhost:5173
```

---

## 🔌 API

| API | Used for | Required |
|---|---|---|
| Tavily Search | web search for all agents | yes (`TAVILY_API_KEY`) |
| Groq chat completions | structured extraction + synthesis | yes (`GROQ_API_KEY`) |
| Wikipedia REST | company summary (optional) | no key |
| Hacker News Algolia | market signals (optional) | no key |

Every call goes through one HTTP helper: timeout, 3 attempts with exponential backoff on timeouts/429/5xx, 1-hour cache, clear error messages. A failed call is never replaced with made-up data; the agent is marked `failed` and the report lists it under missing data. Optional sources failing just get logged.

---

## ✅ Testing

```bash
cd backend && pytest -q
```
**45 automated tests**. Mocks cover: success, partial result, total failure, resume, timeout recovery, rate-limit exhaustion, caching, both budgets, injection removal (and that it never reaches the LLM), conflicting funding, unsupported claims, missing funding, persistence, and parallelism (≥3 agents overlapping).

---

## 🔧 Tech Stack

### 🧩 Languages
![Python](https://img.shields.io/badge/Python-blue?logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

### ⚙️ Backend
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Uvicorn](https://img.shields.io/badge/Uvicorn-499848)
![Pydantic](https://img.shields.io/badge/Pydantic-E92063?logo=pydantic&logoColor=white)

### 🎨 Frontend
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)

### 🧠 AI & LLMs
![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?logo=langgraph&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-f55036)
![Tavily](https://img.shields.io/badge/Tavily-5B5BD6)

### 📊 Data & Storage
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)

### 🧰 Tools & Deployment
![Pytest](https://img.shields.io/badge/Pytest-0A9EDC?logo=pytest&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?logo=render&logoColor=white)

---

## ⚠️ Limitations

- Single-process asyncio tasks + SQLite instead of Celery/Redis/MongoDB, to keep setup to two commands. A job running when the server dies is not auto-resumed; click Resume.
- Funding data comes from web snippets, not a dedicated database like Crunchbase, so coverage of private rounds is limited and often reports "not found".
- Extraction quality depends on search snippets (700 chars each); conflict detection only compares amounts for identical round names.
- Injection filter is regex-based.
- Polling (1.5s) for progress rather than websockets.
