# Exploratory notebook — focused acceptance

## Owned files and contract

- `src/modules/test-runs/components/ExploratoryNotebook.tsx` (default and named export).
- `src/modules/test-runs/components/ExploratoryNotebook.css`.
- `src/modules/test-runs/components/exploratoryNotebookModel.ts`.
- `src/modules/test-runs/types/exploratory.ts`.
- `scripts/exploratory-model.test.ts`, `scripts/exploratory-notebook.test.mjs` and this report.

Props: `run: TestRun`, `functionalities: Functionality[]`, `canEdit: boolean`, `onSave(data): Promise<ExploratoryNotebookData>`, `onReload(): Promise<void>`, optional `onDirtyChange(dirty): void`.

Wire values: note type `Observación | Bug | Correcto | Mejora | Pregunta` maps to Observación / Bug / Correcto / Mejora / Pregunta. Notebook and note interfaces follow the requested fields exactly. Functionality references use business `id`, not `documentId`. Revision remains server-owned. Historical `run.results` is never read or modified by the notebook.

## Executable checks

From client cwd:

```sh
node --import tsx --test scripts/exploratory-model.test.ts
node scripts/exploratory-notebook.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
```

Browser artifacts are written only beneath `C:/Users/Kimberly Conde/AppData/Local/hermes/cache/scratch/exploratory-development`. The harness bundles the real notebook, shared Tiptap editor, and existing JiraIssueButton through installed esbuild. Only Jira hooks (the remote boundary) are replaced with synthetic in-memory behavior. The synthetic navigation is route-fulfilled, every non-navigation request is aborted and asserted absent. No app server, dotenv, database, upload or Jira endpoint is used. These are component checks, not backend persistence verification.

## Covered

- Note-first layout; optional title; compact functionality/type controls above the same real rich editor.
- Default Observación; remembers functionality of the last new saved note during this mount, independent of opening/editing old notes.
- Per-note drafts survive navigation; explicit note discard; Escape cancels without discard; parent dirty callback; beforeunload guard.
- Save note/change labels, pending write guard, immediate server-returned revision/state, failed saves retain drafts.
- Revision conflict locks writes pending refresh; uncertain outcome locks writes; failed reload keeps lock; successful reload retains drafts.
- Automatic saved-only totals and all five note types, grouped by functionality with image counts. No manual progress controls or inferred coverage. Only functionalities with saved notes appear; summary links open filtered history with no selected note or editor until an explicit history click, without writes or losing drafts. Preserve legacy functionalityStates data without displaying or rewriting it.
- Real attachment and clipboard image insertion; saved rich HTML/images survive remount and readonly rendering.
- Safe existing Jira reference stored through ordinary notebook save; visibly no remote verification.
- Existing Jira preview/create UI receives note context, no case ID, plain description, first safe inline raster image. After creation, onReload retrieves notebook revision/link before further writes; subsequent save preserves both.
- Separate summary, actual-content-based add/edit conclusion label, optional four-prompt General template with append/replace/cancel, explicit conclusion discard.
- Saving conclusions leaves exploration active. Finalization blocks with unsaved drafts, reviews the same saved conclusions and persists completed state.
- Viewer readonly and pause/resume/completed editing locks.
- Filtered chronological history with thin Lucide circle markers; collapsed mobile index; 390px no-page-overflow assertion.

## Integration/pending boundaries

- Parent owns surrounding execution context/navigation guard, TestRun transport and expectedRevision handling. The real-view harness in `scripts/test-exploratory-planning.test.mjs` now exercises those parent paths with synthetic HTTP.
- The notebook receives only the execution's selected functionality IDs, including selected functionalities that have no cases; the note selector and progress summary exclude all other project functionalities.
- Real notebook → parent save handler → existing Http transport performs PUT plus exact-target GET readback, then a second update uses the returned revision without creating a duplicate note.
- Leaving through the execution's Volver action requires confirmation when drafts exist; cancel preserves the draft and causes no notebook writes. Browser reload is protected by beforeunload.
- `scripts/test-exploratory-navigation.test.mjs` mounts the actual `main.tsx`, application shell, router, execution view and notebook offline. It verifies workspace menu and user-menu navigation, browser Back, cancellation/confirmation, unsaved conclusions, clean navigation, and confirmation before logout/exit-project side effects. Data hooks and unrelated destination pages are synthetic; no server or actual authentication is used.
- Header saves re-read the full run through `getTestRunById` before replacing state, preserving project identity and historical results when the scalar upsert acknowledgement omits relations.
- A failed creation readback retains the acknowledged documentId. The real create handler and planning UI expose verification-only recovery; repeated failed/successful verification reads the same record and sends no second create. `QA_EXPLORATORY_CREATE_RECOVERY=1 node scripts/test-exploratory-planning.test.mjs` exercises that path.
- `node --import tsx scripts/test-exploratory-contract.test.mjs` is an opt-in cross-check requiring the sibling API checkout. It connects the real rich editor and Http service to the actual API exploration controller/normalizer using in-memory SQL/auth fixtures, not a server or database. It covers optional titles, image-first notes, changing selected functionality, manual references, provisional conclusions and completion. Run it under the same no-network guard; this is not SQL persistence evidence.
- Real database round trips/concurrency, authorization with persisted accounts and deployed grants, actual Jira ticket creation and real upload-provider behavior remain untested by design.
- Screenshots include the real application shell on an intercepted synthetic origin; they do not establish authenticated access to the user's running environment.
- In-memory drafts do not survive browser reload; the UI states that limitation explicitly.
- No commits, pushes, package changes or shared-editor modifications.
