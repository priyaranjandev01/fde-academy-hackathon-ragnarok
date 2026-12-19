# Progress

## Completed

- Read-only discovery and scoring analysis delivered.
- Starter committed as 4193dd6 and published to the public repository.
- User approved starting the proposed architecture.
- Implementation roadmap recorded.

## Current state

- Application is still the original starter.
- Unchanged starter baseline measured with official runner and scorer: 2/110, 1/44 scenarios, all 53 requests answered. No LLM configured. F2 is a scorer false positive because the fallback text begins with "No" and the retrieved source matches. This is an environment baseline, not a working-model quality measurement. Artifacts: eval/baseline_answers_final.jsonl and eval/BASELINE_SCORECARD.md. Runner timeout was 3 seconds for this no-model run; every request completed within 56 ms.
- Independent retrieval measurements have not been run.
- Deployment and registration-form submission are not verified.

## Next

Establish the baseline, then implement authorized database access and financial calculations.

## Resume checkpoint, 19 December 2026

Read HANDOFF.md first. User requested a pause and a plain-English explanation with manual tests.

## Circular lifecycle work approved and implemented

- Added source-derived registry for all 25 circulars, including original hash, OCR/text method, issue/effective dates, references, explicit withdrawals, loss windows, intimation windows and parsed cities.
- Added read-only circular trace endpoint. Current public retrieval excludes explicitly withdrawn and not-yet-effective circulars.
- Collision photo limit tool resolves circular 33 to its withdrawal, falls back to issued SOP, then applies circular 43 from its effective date. No scenario ID or evaluator answer is used.
- Flood reporting-relief tool checks the original circular's named cities, loss period and allowed reporting days against authorized claim records.
- Direct tests passed before/on withdrawal and replacement dates, baseline fallback, region exclusions and loss-window boundaries. Tested claim reporting relief returned yes with its circular and database sources.
- General arbitrary circular supersession wording, regional approval refactor and natural-language historical-date parsing remain incomplete. Historical photo-limit tool currently accepts explicit ISO dates.
- Latest complete official score remains 77/110; no full evaluation of this new circular slice yet.

## Remaining 33-point diagnosis, no fixes applied

- Latest complete result remains 77/110. Thirteen failing scenarios represent 33 points.
- Authority, tables and cross-references: A2/A3/D2/F1/F6, 11 points. Spot inspection shows missing deciding rate/exclusion passages, repeated manual section labels and noisy reference expansion. F6 also experienced a validation fallback in the saved full run.
- Garage event history: D4/F3, 6 points. Need deterministic effective-date event resolution; saved failing answers are fallbacks, so provider/output causes remain possible.
- Missing authorized tools: D8/E7, 7 points. Flood reporting relief and restricted SIU lookup remain unimplemented in routing.
- Remaining output/provider failures: E6/E10/F2/F5, 9 points. Saved answers are generic validation fallbacks. Exact historical cause is not logged. Groq-only RC and garage spot checks passed later; this is not a new full score.
- Provider checks confirmed one original OpenRouter credential hit a daily quota, while a replacement credential reached an upstream model rate limit. No paid OpenAI key was used.
- User requested a proposed fix and trade-offs before approving further changes. No provider logging/caching/rate-limit changes have been approved or implemented yet.

Newest superseding result after authorized fixes: 77/110, 31/44 scenarios, 53 requests completed in 48 seconds. Files: eval/regression_fixed_answers.jsonl and eval/REGRESSION_FIXED_SCORECARD.md. Latest tested service port 8025. Generic yes/no short answers normalized to response semantics, structured JSON requested, completion allowance increased, and payout follow-up no longer excluded by the word approved. Targeted D3/D4a/D6/F5 checks passed, but D4b and F5 still failed during the full run. Do not claim these unstable model answers are fixed. D3 and D6 pass the full run. No evaluator keys or scenario IDs used by runtime. No new deployment or push.

Latest superseding result: full regression of latest source completed at 72/110, 29/44 scenarios, all 53 requests completed in 53 seconds. Artifacts: eval/regression_answers.jsonl and eval/REGRESSION_SCORECARD.md. Latest tested service is port 8024. Relative to 76: D3, D4 and F5 lost passes, F7 gained a pass. Underlying retrieval changes versus model variability not isolated. Privacy checks in C group and delegation E3 still passed. Next session must investigate this regression. No test job remains running after completion.

- Latest complete integrated evaluation: 76/110, 31/44 scenarios, 53 requests completed in 53 seconds. Evidence is eval/INTEGRATED_SCORECARD.md and eval/integrated_answers.jsonl.
- Later reference/hierarchy and signature-review changes are not fully regression-tested. Initial reference expansion diagnostic produced no additional passages on the towing query.
- DB ownership checks, role validation, financial tools, OCR, audio transcription and selected private-media tools are implemented.
- Seven payout checks matched supplied examples. No scenario-specific answers or evaluator keys are loaded by runtime.
- OCR missed handwritten odometer. A visually reviewed full transcription is source-hash bound. Visible signature on authorization letter is also source-hash reviewed, without forensic authentication.
- Current evaluated server was started on port 8023. Later source edits require restart before testing. Multiple old local servers remain.
- No external deployment, later implementation push or verified form submission.
- Full delivery estimate remains roughly 60%. Do not confuse this estimate with 76/110 measured points.
- Next: fix follow-up routing and remaining retrieval failures, regression-test latest edits, package extraction for deployment, prepare cloud authorization, UI, documentation and video.

## Model configuration follow-up

- User configured local provider credentials. app/.env is ignored by Git.
- Groq accepted requests. OpenRouter returned HTTP 429 during connection checks.
- Configured starter baseline is being recorded in eval/baseline_configured_answers.jsonl using the original loaded application.
- Response handling now uses a larger completion allowance and low reasoning effort for Groq GPT-OSS, rejects empty or truncated output, disables implicit SDK retries and bounds provider timeouts.
- Mocked fallback checks passed. A minimal live Groq request returned the expected final answer after the fix. No post-fix full score has been measured.

## Approved retrieval and validation slice

- Configured unchanged starter finished at 8/110, three of 44 scenarios credited, 53 requests completed in 405 seconds. This is scorer output, not proof of sound reasoning for each credited case.
- Added app/retrieval.py with public-document clause segmentation, real page locators, source IDs, version metadata, draft exclusion and authority-weighted BM25.
- Added local validation UI at the root page with evidence inspection, simulated user inputs and cited answers. These inputs are not authentication.
- Private customer evidence and restricted SIU material are excluded from this index.
- Five independent paraphrases found the deciding clause in the top five after correcting a reporting-term retrieval miss. This small development set is not a comprehensive retrieval benchmark.
- HTTP checks passed for UI, health and evidence inspection. A live renewal-bonus answer cited governing clause G2. Browser layout and interaction have not yet been visually verified.
- Latest local service is http://127.0.0.1:8021.
- Remaining gaps include full temporal applicability, Word/Excel/media ingestion, database authorization and calculations. No updated official score measured.
