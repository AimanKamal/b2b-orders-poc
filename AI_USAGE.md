# How I used AI to develop B2B Orders

I used ChatGPT to reason through the requirements and Codex to work in the repository. I made the scope and architecture decisions, approved test scenarios, reviewed AI-assisted changes and performed manual acceptance testing. I retained responsibility for defects, commits, merges and release decisions.

## Division of work

I used **ChatGPT** to interpret ambiguous requirements, compare architecture and technology choices, discuss trade-offs and design test scenarios. I also used it to prepare implementation prompts and review implementation reports for risks, inconsistencies and missing evidence.

I used **Codex** to inspect the repository, implement application and database changes, write automated tests, debug and refactor code, configure continuous integration, package the application with Docker, automate local deployment and prepare submission documentation.

My review focused on whether the work met the agreed requirements and whether the evidence supported the claims. I clarified requirements, decided which changes to accept and reported defects I found while using the application.

## How I controlled changes

I started by defining the business outcome and discussing alternatives. I then bounded each checkpoint to a specific behavior on a short-lived branch. Where I used test-driven development, I approved the scenarios first and asked for a separate RED checkpoint. I reviewed why the tests failed before authorizing production changes.

At GREEN, the goal was to satisfy the approved behavior. Refactoring followed with regression checks. I used the application myself before accepting changes for commit and merge. These gates made it easier to spot unrelated edits or a test that passed for the wrong reason. I did not apply strict test-first development to every task.

## Three examples of instructions that helped

The prompts below are **reconstructed summaries**, not verbatim transcripts. The commit references identify the corresponding work.

### 1. Keep supplier decisions and history consistent

Two decisions could race on one pending order. A failed history insert could also leave an order with no record of its change.

**Reconstructed prompt** — Establish failing tests for the permitted transitions, terminal states, authorization and supplier ownership. Exercise competing decisions against PostgreSQL and force an audit insert failure. Stop for review before implementing the transactional update.

This specified observable failure conditions. A successful response alone would have missed a partial write. Commit `7687026` established RED coverage and `ff6f63d` implemented the conditional update and history insert in one transaction. The [integration scenarios](tests/integration/order-status.test.ts) check competing requests and rollback.

### 2. Connect the interface to the real backend

Moving from fixture-driven behavior to authenticated APIs risked changing visible navigation, search and pagination while the data source changed.

**Reconstructed prompt** — Connect the workspace to the authenticated PostgreSQL-backed APIs. Preserve the existing browser behavior and exercise it through real sign-in. Separate the browser database and server from development. Keep coverage for filtering and pagination when moving those responsibilities to the backend.

This separated user-visible requirements from the implementation being replaced. Commit `35fd741` prepared the isolated browser environment. Commit `0835855` integrated the frontend and moved relevant checks from local list unit tests to API integration coverage. The [customer browser scenarios](tests/e2e/customer-orders.spec.ts) remained a reference for behavior.

### 3. Correct the purchase order form after success

The first purchase worked, but the next visit to New Order could retain the previous items and a submitting state.

**Reconstructed prompt** — Reproduce the return to New Order after success, creation of a second consecutive order and recovery after a failed submission. Verify the failures first. Limit the correction to resetting successful submissions and preserve the customer's work after a recoverable error.

Naming both success and failure paths ruled out clearing the form indiscriminately. Commit `40a5914` contains the focused [form correction](app/(workspace)/customer/orders/new/page.tsx) and the CRT-E01 through CRT-E03 browser scenarios.

## Where the AI-assisted implementation was wrong

The integration had passed the existing automated checks. During acceptance testing I submitted an order and returned to the creation page. I found the old items still present and the form still submitting. The implementation assumed navigation would unmount the form and initialize fresh state. With Cache Components enabled, Next.js could preserve that component.

I approved the three regression scenarios above. Two reproduced the defect before the correction. The failure-recovery case already passed, which established behavior worth preserving. The fix clears the lines and search and restores the primary address after successful creation. It releases the submission guard and saving state when the request finishes, including on error. A recoverable failure keeps the selected address and quantities available for correction.

Regression verification and my follow-up acceptance check confirmed the correction. The important gap was the second visit. Testing that a purchase reached its detail page had said nothing about what happened when the customer started another order.

## AI-Assisted Video Production

I directed [B2B Orders: Beyond the Interface](https://youtu.be/I79-KejrCeE) as a separate portfolio project after developing B2B Orders. **ChatGPT** helped me shape the creative direction, write the narration, develop the storyboard and refine the visuals. **Google Gemini TTS** generated the English narration. **Codex** assembled the narration master using a corrected opening for the pronunciation of my name, Aiman Kamal. I approved the narration.

Codex inspected the application source code, reconstructed the interfaces in React and animated them programmatically using Remotion. We used no screen recordings. The technical visualizations drew on the implementation, business rules and automated tests. For example, the animation of competing supplier decisions shows how a conditional update lets one request succeed while the other receives an HTTP 409 conflict response.

I reviewed the first cut and found that some highlights missed their controls, including the Add button. I asked Codex to anchor the outlines to the controls and simplify the editorial typography. I also asked for two changes to make the story clearer. The snapshot animation now shows the live price and address changing while the order keeps its original values. A circular workflow places human direction at the center and shows how verification feeds back into defining behavior.

When I reviewed the second cut, I found some transitions abrupt and wanted a clearer guide to the next interaction. Codex choreographed a cursor using the positions of the reconstructed controls and synchronized the highlights with pointer movement, clicks and text entry. Codex also adjusted the visual pacing so the camera could settle before an interaction and viewers could see the result before the next transition. The approved narration stayed unchanged. I reviewed the final cut and published the video on YouTube.

## Accountability

AI can produce plausible explanations based on incorrect assumptions, leave work incomplete or overlook edge cases. I used explicit acceptance criteria, approved scenarios, RED evidence, regression runs and manual checks to challenge those assumptions. Small checkpoints limited the scope of each review. Passing checks provide evidence for the paths exercised. They cannot establish that every workflow is correct. I remain responsible for deciding what to release.
