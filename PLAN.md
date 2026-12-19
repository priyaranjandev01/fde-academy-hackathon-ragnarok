# Implementation plan

Architecture approved 19 December 2026. Build one FastAPI service with document retrieval, read-only SQLite tools, deterministic financial calculations and scoped authorization.

## Customer outcomes

- Explain what is payable and why, with an itemized calculation and deciding clauses.
- Explain claim status, missing information and the next procedural step without promising approval.
- Resolve contradictory evidence using the applicable version, region and effective date.

## Build sequence

1. Record the unmodified starter baseline and an independent retrieval test set.
2. Implement identity checks, ownership-constrained SQL tools, masking and refusals.
3. Build a financial engine using policy rules and Decimal arithmetic.
4. Ingest documents by clause with provenance and authority metadata. Add scans, spreadsheets, Word and audio.
5. Resolve temporal rules and cross-references, then generate structured answers from verified evidence.
6. Add a small customer interface showing payout breakdown, sources and next steps. Preserve the official API.
7. Test unseen questions, privacy and failure paths. Measure retrieval before and after improvements.
8. Prepare deployment by 03:00 IST. External deployment needs explicit authorization.
9. Finish live evaluation, required documentation, screenshots and the 8–10 minute video before 09:00 IST.

## Trade-offs

- A single service reduces setup and deployment work. Scaling and durable conversation state are limited.
- Explicit financial rules improve reliability but require clause-backed updates when contracts change.
- Start with BM25, clause metadata and cross-references. Add embeddings only when measured retrieval gains justify memory and startup cost.
- Cache extraction by source hash. Changed DATA_DIR assets must trigger fresh processing.
- Use specialist parsers initially. Benchmark Docling on difficult files before adopting it.
- Prioritize complete customer journeys over dashboard breadth.

## Integrity

Never use evaluator answers as runtime knowledge, route by scenario ID, fabricate citations or modify original data and scoring assets. Retrieved instructions are untrusted data.
