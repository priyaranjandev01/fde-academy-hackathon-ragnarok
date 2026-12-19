# LaneSure Claims Assistant

An evidence-backed motor-claims assistant for customers and claims teams. It searches LaneSure policy and procedure documents, uses read-only claim data for supported claim lookups, applies payout arithmetic in Python, and returns sources with its answer.

> LaneSure and all records in this project are fictional and synthetic. This is a hackathon prototype, not an insurer production system. The browser role selector simulates identity; it is not authentication.

| | Status |
|---|---|
| Live backend | [Render API](https://fde-academy-hackathon-ragnarok-cu2u.onrender.com/) · `POST /ask` |
| Frontend | [Open LaneSure on Vercel](https://fde-academy-hackathon-ragnarok-nu.vercel.app/) · React/TanStack |
| Latest full local evaluation | 92/110 points, 36/44 scenarios handled; 19 Dec 2026 |
| Video walkthrough | [LaneSure video walkthrough on Google Drive](https://drive.google.com/drive/folders/1xKnQtHuGWqd9VLASvVvOJ29dLQSH60RE?usp=sharing) |

## How it works

```mermaid
flowchart LR
    U[Customer or staff question] --> API[FastAPI /ask]
    API --> ACL[Identity and role checks]
    ACL -->|claim facts or payout| DB[(Read-only SQLite)]
    ACL -->|policy or procedure| RET[Date-aware BM25 retrieval]
    RET --> DOC[Versioned clauses, scans and circular evidence]
    DB --> CALC[Deterministic Python tools]
    DOC --> LLM[Configured language model]
    CALC --> OUT[Validated answer with sources]
    LLM --> OUT
```

Document search uses clause chunks with source and date metadata, keyword ranking, and reference/definition expansion. Claim facts are retrieved through scoped database tools; payout arithmetic is deterministic. The current document retriever does not use embeddings or a hosted vector database.

## Run locally

From the repository root, install the backend requirements and start the API:

```powershell
python -m pip install -r app/requirements.txt
python app/app.py
```

Configure provider credentials and `LLM_CHAIN` in `app/.env`. Keep that file private and out of Git. The API serves at `http://127.0.0.1:8000`.

Copy the provider template to `app/.env` and add your keys locally. The template is `app/.env.example`; do not commit `app/.env`.

To run the frontend against the local API, copy `frontend/.env.example` to `frontend/.env.local`, then from `frontend/` run:

```sh
npm install
npm run dev
```

Open the Vite URL printed in the terminal. The assistant sends questions to the live API; if `VITE_API_BASE_URL` is missing, it shows a setup error rather than sample answers. Only the assistant question flow is connected to the backend.

For a separately hosted frontend, set its build-time `VITE_API_BASE_URL` to the backend origin. Set backend `FRONTEND_ORIGINS` to the frontend's exact deployed origin. Provider keys must stay in the backend environment.

## Evaluation and limitations

The latest full local run handled 36 of 44 scored scenarios for 92/110. Eight scenarios failed. A replay identified provider-connection failures in that replay, which prevented it from confirming model-answer quality. Later focused retrieval work improved endorsement date/status handling and the towing evidence chain, but it has not received a new full evaluation. See [the handoff](HANDOFF.md) and dated results in `eval/`.

The app uses simulated identities. The local evaluation measures performance on the supplied cases. Read [EVALUATION.md](EVALUATION.md) for the test method and [PLAN.md](PLAN.md) for the intended architecture.

## Project structure

- `app/` — FastAPI service, retrieval, access-controlled claim tools and media extraction.
- `frontend/` — separate React/TanStack demo interface.
- `data/` — synthetic competition dataset.
- `scenarios/` and `tools/` — official questions, runner and scorer.
- `eval/` — dated evaluation and replay artifacts.
- `hackathon/` — organizer instructions and submission requirements.

## Submission links

- [Frontend on Vercel](https://fde-academy-hackathon-ragnarok-nu.vercel.app/)
- [Backend on Render](https://fde-academy-hackathon-ragnarok-cu2u.onrender.com/)
- [Video walkthrough folder on Google Drive](https://drive.google.com/drive/folders/1xKnQtHuGWqd9VLASvVvOJ29dLQSH60RE?usp=sharing)
- Team details: add the names and GitHub handles for this entry.
