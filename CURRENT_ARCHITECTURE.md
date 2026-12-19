# Current implementation architecture

This diagram shows the code as it exists now. It separates implemented behavior from planned hybrid retrieval ideas.

```mermaid
flowchart TD
    A[POST /ask<br/>question + user identity + conversation ID] --> B[ClaimTools request handling<br/>role and claim-scope checks]
    B --> C{Handled by a tool?}
    C -->|Refused or not authorized| D[Refusal response]
    C -->|Claim, status, count, payout| E[Read-only SQLite<br/>parameterized queries]
    E --> F[Deterministic Python calculations<br/>and source-backed tool result]
    C -->|Known scanned/audio/image question| G[Verified extraction cache<br/>OCR, transcription, reviewed correction]
    G --> H[Source-backed tool result]
    F --> Z[JSON API response]
    H --> Z
    C -->|No tool handled it| I[Document question]
    I --> J[In-memory BM25 keyword search<br/>public document index]
    J --> K[Filters and ranking<br/>status, current date, circular state,<br/>policy version; v5 default]
    K --> L[Top 5 passages<br/>+ up to 6 same-document references]
    L --> M{Evidence found?}
    M -->|No| N[not_found response]
    M -->|Yes| O[LLM provider chain<br/>Groq → OpenRouter → local Ollama]
    O --> P[Parse JSON and validate shape<br/>and cited evidence IDs]
    P --> Q{Valid response?}
    Q -->|Yes| R[Answer + value + source labels]
    Q -->|No| S[Generic validation fallback<br/>provider failures can look like this too]
    R --> Z
    S --> Z
    N --> Z

    T[Source documents and circulars] --> U[Startup extraction and indexing<br/>PDF/Markdown/Word; cached OCR text]
    U --> J
    T --> V[Circular registry<br/>fingerprints, dates, explicit withdrawals,<br/>parsed scope]
    V --> K
```

## What is implemented

- Claim tools run before document search. They check the supplied role and claim scope, use read-only SQLite queries, and calculate payout amounts in Python.
- Document RAG uses a local in-memory BM25 keyword index. It filters some inactive or wrong-version documents and follows explicit references within a document.
- A circular registry records source fingerprints, issue/effective dates, explicit withdrawal links, and selected region/loss-period scope.
- Scans and the supplied recording have source-linked OCR/transcription caches. Some known claim questions use those through deterministic claim tools.
- The answer path requires JSON and checks that cited evidence IDs were among the retrieved passages.

## Current limits

- There is no embedding model, vector database, reciprocal-rank fusion, reranker, or Redis.
- Citation checking confirms that an ID was retrieved; it does not prove that the passage semantically supports every answer statement.
- The request's user ID and role are inputs to the service; this app does not implement a real login or verify an external identity token.
- Provider errors are collected internally but not surfaced clearly. In the A1 debug, Groq and OpenRouter each returned HTTP 429 and local Ollama was unavailable; the resulting provider failure was presented as a generic answer-validation fallback.
- Historical policy selection and arbitrary circular replacement wording still need broader handling and tests.

## Not yet implemented from the proposed diagram

Semantic embeddings, hybrid fusion such as RRF, a reranker, a dedicated conversation follow-up resolver, explicit semantic citation entailment checks, and provider health/rate-limit reporting.
