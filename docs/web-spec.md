# Flat to Vector — Next.js Web App Spec

Dec 15, 2026 · @Fahim Islam

## Overview

The web app is a Next.js client for the Flat to Vector API as merged at tag `b8`. Its contract is the API Reference (`docs/api.md`) and `docs/openapi.json`, not the older design doc: where the two differ, the API Reference wins. The visual reference is `flat-to-vector-prototype.html`, a clickable HTML prototype whose mock data uses the exact response shapes from the API Reference.

| Flow | User says they have | Screens | API calls |
| --- | --- | --- | --- |
| A | a garment photo (`declared_kind: photo`) | Upload → Drawing sketches → Choose a sketch → Converting → Result | uploads, sketch-jobs, jobs + events, vector-jobs (`sketch_option`), jobs + events, files |
| B | a 2D flat sketch (`declared_kind: flat_sketch`) | Upload → Converting → Result | uploads, vector-jobs (`upload`), jobs + events, files |

**In scope:** both flows, live progress with cancel, vector options and output formats, layer summary and downloads, every error code in the API Reference, mobile and desktop layouts.

**Out of scope:** accounts and login (the API has none), payments, history across devices (results live 24 hours and are reached by id only), editing vectors in the browser.

**Rules the API fixes for the UI**

- The user must choose what they are uploading **before** the upload: `declared_kind` is a required field of `POST /v1/uploads`, and `suggested_flow` follows it. `detected_kind` is only a hint.
- Option lists come from `GET /v1/config`, never hard-coded: formats, vector option defaults, sketch styles, garment types, and whether AI sketches are on.
- There is no `outer_line_fill` option; sending it is a `422`. The UI shows no such control.
- Everything expires after 24 hours (`expires_at`); signed image and file links expire after 15 minutes.

## Stack and project setup

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), React, TypeScript `strict` | Requested; server components for static parts, client components for the job screens |
| API types | `openapi-typescript` generated from the backend's committed `docs/openapi.json` into `src/lib/api/schema.d.ts` | Types can't drift from the API; regenerate with `npm run api:types` whenever the backend changes |
| API client | `openapi-fetch` wrapped in one `apiClient` module | Typed calls, one place for base URL, `X-Request-Id`, error parsing |
| Server state | TanStack Query | Caching of `/v1/config`, job polling fallback, retries |
| Live progress | Native `EventSource` in a `useJobEvents` hook | The API is SSE; no extra library |
| Styling | CSS Modules + Bud design tokens as CSS variables (from the prototype's `:root`) | Matches the prototype without a UI kit dependency |
| Forms | React state + the API's own validation (`422` `errors[]`) | Forms are small; the API is the source of truth |
| Tests | Vitest + React Testing Library, MSW, Playwright | See Testing |
| Lint/format | ESLint (`next/core-web-vitals`), Prettier, `tsc --noEmit` in CI |  |

**Environment variables**

| Variable | Example | Use |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8000` | Base for every API call and for `EventSource` |
| `NEXT_PUBLIC_APP_ENV` | `development` | Shows a "Prototype / dev" badge outside production |

The browser calls the API directly (CORS is configured on the API through `CORS_ORIGINS`; add `http://localhost:3000` locally). No Next.js API proxy is needed, except the optional dev-only image proxy described under Files, images and signed links.

**Setup**

```bash
npx create-next-app@latest flat2vector-web --ts --eslint --app --src-dir --no-tailwind
cd flat2vector-web
npm i @tanstack/react-query openapi-fetch
npm i -D openapi-typescript vitest @testing-library/react @testing-library/user-event jsdom msw @playwright/test
cp ../flat2vector-api/docs/openapi.json ./openapi.json
npx openapi-typescript ./openapi.json -o src/lib/api/schema.d.ts
```

## Architecture

The web app is feature-first, like the backend: one folder per feature, each owning its components, hooks and API calls. Pages in `app/` are thin and only compose features. Shared, feature-agnostic code lives in `lib/` and `ui/`.

```text
src/
├── app/                          # routes only: layout, page.tsx files, loading/error boundaries
│   ├── layout.tsx                # QueryClientProvider, ConfigProvider, header with step tracker
│   ├── page.tsx                  # / → <UploadScreen/>
│   ├── sketches/[jobId]/page.tsx # flow A: drawing + choose a sketch
│   └── vectors/[jobId]/page.tsx  # both flows: converting + result
├── features/
│   ├── config/                   # useConfig() over GET /v1/config
│   ├── upload/                   # ModePicker, DropZone, FileCard, KindHint, useCreateUpload
│   ├── sketches/                 # SketchOptionsForm, SketchProgress, SketchChooser, useCreateSketchJob
│   ├── vectors/                  # VectorOptionsForm, ConvertProgress, ResultView, LayerList, DownloadCard, useCreateVectorJob
│   └── jobs/                     # useJob, useJobEvents (SSE), useCancelJob, stage labels, error-code messages
├── lib/
│   ├── api/                      # schema.d.ts (generated), client.ts, problem.ts (ApiProblem), idempotency.ts
│   └── format.ts                 # durations ("3 h 12 min"), sizes, expiry countdown
└── ui/                           # Button, Chip, Card, ProgressBar, Toast, Banner, Badge (Bud tokens)
```

**Rules**

- A feature imports only `lib/`, `ui/` and the `jobs` feature (the shared job core), never another feature's internals. Enforce it with ESLint `no-restricted-imports` patterns.
- Only `lib/api/client.ts` knows the base URL and headers. Feature hooks call it; components never call `fetch`.
- Components receive data and callbacks; the hooks own loading, error and retry state.

**Where state lives**

| State | Owner | Survives a reload? |
| --- | --- | --- |
| Current job | URL (`/sketches/[jobId]`, `/vectors/[jobId]`) | Yes: the page re-reads `GET /v1/jobs/{id}` and reopens the event stream |
| Upload in progress, chosen mode, form choices | React state in the upload feature | No (nothing to resume before the upload exists) |
| Upload id for "Try another style" and "Convert another way" | `sessionStorage` key `f2v:lastUpload` | Yes, within the tab, until `expires_at` |
| Server data (config, jobs, options) | TanStack Query cache | Refetched |
| Idempotency key of a pending create | Generated per click, kept in the mutation until it settles | Not needed |

## Routes and user journey

The app has three routes. Job pages are addressed by job id, so a reload, a shared link or a back button lands on the same state, as long as the job hasn't expired.

*Diagram: Both flows end on the same two screens: Converting and Result (user journey · 3 routes, 5 screens)*

| Route | Shows | Data |
| --- | --- | --- |
| `/` | Upload, mode, options | `GET /v1/config`, `POST /v1/uploads`, then a job `POST` |
| `/sketches/[jobId]` | AI drawing while the sketch job runs, then Choose sketch | `GET /v1/jobs/{id}`, events, `POST /v1/vector-jobs` |
| `/vectors/[jobId]` | Converting while the vector job runs, then Result | `GET /v1/jobs/{id}`, events, file links |

Each job page decides its view from the job's `status` and `type`. A `/sketches/` URL holding a vector job id (or the reverse) redirects to the right route.

## API integration

Every screen talks to the API through typed hooks; each endpoint has one owner hook.

| Endpoint | Hook | Used on | Notes |
| --- | --- | --- | --- |
| `GET /v1/config` | `useConfig()` | App load (all screens) | `staleTime: Infinity`; not rate-limited. Drives every option list and whether flow A is offered |
| `POST /v1/uploads` | `useCreateUpload()` | Upload | `multipart/form-data` with `file` and `declared_kind`. Show upload progress with `XMLHttpRequest` `upload.onprogress` (fetch can't report it) |
| `GET /v1/uploads/{id}` | `useUpload(id)` | Upload (after reload), "Try another" actions | Returns a fresh `preview_url` |
| `POST /v1/sketch-jobs` | `useCreateSketchJob()` | Upload (flow A), Choose ("Regenerate") | Body `{upload_id, garment_type, styles}`; send `Idempotency-Key` |
| `POST /v1/vector-jobs` | `useCreateVectorJob()` | Upload (flow B), Choose (flow A) | Body `{source, options}`; send `Idempotency-Key`; never send `outer_line_fill` |
| `GET /v1/jobs/{id}` | `useJob(id)` | Both job pages | Initial state, result, polling fallback |
| `GET /v1/jobs/{id}/events` | `useJobEvents(id)` | Both job pages | SSE; see Job tracking |
| `POST /v1/jobs/{id}/cancel` | `useCancelJob()` | Progress screens | `202` returns the canceled job |
| `GET /v1/sketch-options/{id}` | `useSketchOption(id)` | Choose (refresh an expired image link) |  |
| `GET /v1/jobs/{id}/files/{format}` | none (plain link) | Result | `<a href={api + path} download>`; the API answers `302` to a signed link |

**Headers**

- `X-Request-Id`: the client sends `web_` + a random id (matching `^[A-Za-z0-9._:-]{1,128}$`) on every call and keeps the echoed value from failed calls, to show in error details for support.
- `Idempotency-Key`: one `crypto.randomUUID()` per user action on both job `POST`s. A double-click or a network retry reuses the key; a new click makes a new key. A `202` with the same `id` is success.
- Read `RateLimit-Remaining` and `Retry-After` from responses (they are exposed through CORS).

**Errors.** `lib/api/problem.ts` turns every non-2xx into an `ApiProblem {status, code, title, detail, requestId, retryAfter?, errors?}`. Components branch on `code`, never on `detail` text.

| `code` | Status | What the user sees |
| --- | --- | --- |
| `invalid_image` | 400 | Inline under the drop zone: the API's `detail` (it names the rule, for example the size range); file card cleared |
| `file_too_large` | 413 | Inline: "This file is over 20 MB." Checked in the browser first, before uploading |
| `unsupported_media_type` | 415 | Inline: "Only JPG and PNG images work." |
| `validation_error` | 422 | A bug on our side: generic error banner with the request id; log `errors[]` to the console |
| `not_found` | 404 | Job pages and "Try another": the Expired screen ("This result has expired or doesn't exist") with "Start over" |
| `invalid_state` | 409 | Cancel: refetch the job and show its real end state. Download: should not happen (links appear only after success) |
| `idempotency_conflict` | 409 | Retry the action once with a new key; if it fails again, generic banner |
| `rate_limited` | 429 | Banner with a live countdown from `Retry-After` ("Try again in 3 h 12 min"); the primary button stays disabled until it reaches zero |
| `ai_budget_exhausted` | 503 | Banner: "Today's AI sketch budget is used up. Try again after midnight UTC, or upload a flat sketch to convert it now." with a button that switches the mode to flat sketch |
| `ai_disabled` | 503 | The photo card is hidden; if it happens anyway (config changed), the same banner text as above without the countdown |
| `service_unavailable` | 503 | Banner: "The service is busy. Try again in a minute." with Retry |
| `internal_error` | 500 | Banner: "Something went wrong on our side." with Retry and the request id |
| network error | none | Banner: "Can't reach the server. Check your connection." with Retry |

Uploads, sketch jobs and vector jobs are never retried automatically, so a failure never costs the user a second rate-limit slot. TanStack Query retries `GET`s at most twice, never on 4xx.

## Job tracking

Both job pages follow a job with one hook, `useJobEvents(jobId)`, built on `EventSource` with a polling fallback, and fetch the full job with `GET /v1/jobs/{id}` when the stream ends.

**`useJobEvents(jobId)` contract**

```ts
type JobEventType = "progress" | "completed" | "failed" | "canceled";
type JobEvent = { seq: number; type: JobEventType; status: JobStatus; stage: string | null;
                  progress: number; message: string | null; job_url: string };

function useJobEvents(jobId: string): {
  event: JobEvent | null;      // latest event
  mode: "sse" | "polling";     // which channel is live
  isTerminal: boolean;          // completed | failed | canceled
}
```

**Behaviour**

1. Open an `EventSource` on the API's `/v1/jobs/{id}/events` and add listeners for the four named events (`progress`, `completed`, `failed`, `canceled`). The API sends named events, so `onmessage` alone receives nothing.
2. Keep the event with the highest `seq`; ignore older ones. Never let the displayed progress go down.
3. On a terminal event: close the stream, invalidate the `useJob(id)` query, and switch to the result, failed or canceled view from the job body (the event only says it ended; `result` and `error.code` come from `GET /v1/jobs/{id}`).
4. `EventSource` reconnects by itself and sends `Last-Event-ID`; the API replays the terminal event if it was missed. Don't build manual resume logic.
5. If the stream errors 3 times in a row without receiving an event, close it and poll `GET /v1/jobs/{id}` every 2 s (`mode: "polling"`), stopping at a terminal status. Try SSE again on the next page load.
6. Opening the stream counts against the shared 120-reads-a-minute limit. On a `429`, switch to polling and use `Retry-After` as the first delay.
7. Close the stream on unmount and when the tab has been hidden for 5 minutes; reopen on `visibilitychange`.

**Stage labels and progress**

The UI maps the API's stage keys to its own copy. Unknown stage keys fall back to the event's `message`.

| Job | `stage` | `progress` | Label in the UI |
| --- | --- | --- | --- |
| vector | `null` (queued) | 0 | Waiting for a free worker… |
| vector | `preparing` | 0 | Preparing your image |
| vector | `ink` | 5 | Finding the ink |
| vector | `centre_lines` | 15 | Tracing centre lines |
| vector | `stitching` | 35 | Measuring weights, stitching and details |
| vector | `curves` | 60 | Fitting smooth curves |
| vector | `writing` | 85 | Writing the layered SVG |
| vector | `exporting` | 90 | Making PDF, EPS, PNG and ZIP |
| vector | `done` (with `completed`) | 100 | Done |
| sketch | `null` (queued) | 0 | Waiting for a free worker… |
| sketch | `generating` | 10 → 36 → 62 → 88 (3 styles) | Drawing flat sketches · "n of 3 styles ready" |
| sketch | `done` (with `completed`) | 100 | Done |

The vector progress screen shows the stages as a checklist (done, current, next). For sketch jobs, "n of N styles ready" comes from the progress value: 1 style `10, 90`; 2 styles `10, 50, 90`; 3 styles `10, 36, 62, 88`.

**Cancel**

- "Cancel" shows while the status is `queued` or `running`. It asks for confirmation only for a `running` sketch job ("The AI budget for this request is still used").
- `POST /v1/jobs/{id}/cancel` → `202` with `status: "canceled"`: show the Canceled view with "Start over" and, while the upload still exists, "Try again" (same options, new key).
- `409 invalid_state`: the job finished meanwhile; refetch and show its real outcome.

**Failed jobs** (`status: failed`, still HTTP 200): the Failed view with a message per `error.code`.

| `error.code` | Message | Actions |
| --- | --- | --- |
| `source_not_found` | Your image expired before we could start. | Start over |
| `vectorize_failed` | We couldn't trace this image. Clear black lines on a white background work best. | Try another image, Try again |
| `vectorize_timeout` | This image took too long to trace. Try a smaller or simpler image. | Try another image |
| `export_failed`, `unsupported_format` | We traced it but couldn't create the files. | Try again with SVG only |
| `ai_refused` | The AI couldn't draw this photo. Try a clearer photo of a single garment. | Try another photo |
| `ai_unavailable`, `ai_timeout` | The AI service is busy right now. | Try again |
| `ai_request_rejected`, `sketch_failed` | We couldn't create sketches for this photo. | Try again, Start over |
| `worker_lost`, `worker_timeout`, `internal_error` | Something went wrong while processing. | Try again |

`error.detail` and the job id go in a small "Details" disclosure, never in the headline.

## Screen specs

Five screens plus three end states. The header shows a step tracker: flow A has 3 steps (Upload · Choose sketch · Vector), flow B has 2 (Upload · Vector); the current step is highlighted and done steps show a check.

### 1. Upload — `/`

**Purpose:** pick the flow, add an image, set options, start the first job.

- **Mode picker** (two cards, a radio group): "Garment photo" (`declared_kind: photo`, flow A) and "I have a flat sketch" (`declared_kind: flat_sketch`, flow B). Default: flat sketch. If `config.sketch_jobs.enabled` is false, the photo card shows "AI sketches are off right now" and can't be selected.
- **Drop zone:** drag and drop, click to browse, or paste from the clipboard. Accepts `image/jpeg, image/png`; the browser checks type and the 20 MB limit before uploading. One file at a time.
- **Upload:** starts as soon as a file is chosen (`POST /v1/uploads` with the current mode). Changing the mode after an upload re-uploads the same file with the new `declared_kind` (the upload records it). A progress bar shows bytes sent.
- **File card:** the local preview (an object URL, so it works even when `preview_url` isn't reachable), filename, `width × height`, size, and a **kind hint**: when `detected_kind` matches the mode, "Looks like a flat sketch ✓"; when it's the other kind with `kind_confidence ≥ 0.8`, a soft note "This looks like a photo. Switch to Garment photo?" with a one-click switch; when `unknown`, nothing. Never block the user. A "Replace" button.
- **Options, flow A:** garment type chips from `config.sketch_jobs.garment_types` (default `auto`, shown as "Auto-detect"); style chips from `config.sketch_jobs.styles`, multi-select, 1–3, default all.
- **Options, flow B:** vector options from `config.vector_options.defaults` (toggles "Detect dashed stitching", "Zippers and buttons as their own groups", "Keep exact line weights") and format chips from `config.vector_options.formats` (at least one). Advanced options sit in a collapsed "Options" panel; defaults are fine for most users.
- **Primary button:** "Generate flat sketches" (A) or "Convert to vector" (B); disabled until the upload has succeeded. On success: navigate to `/sketches/[jobId]` or `/vectors/[jobId]`.

**Acceptance:** a flat sketch converts with three clicks (choose mode, drop file, convert); a wrong-kind hint appears for the jacket photo in flat mode; a 25 MB file never leaves the browser; changing the mode after upload re-uploads once.

### 2. Drawing sketches — `/sketches/[jobId]` while queued or running

- The uploaded photo (local preview, else `preview_url`) dimmed under an animated scan line; the stage label; a progress bar; "n of N styles ready"; "Cancel".
- On `completed`: the same URL switches to screen 3 without navigation.

### 3. Choose a sketch — `/sketches/[jobId]` when succeeded

- One card per `result.options[]` (in API order: technical, clean, bold): the image (`image_url`), the style name and a one-line description ("Technical detail: rib, topstitching and seams", "Clean outline: silhouette and construction lines", "Bold presentation: heavier outline"). Cards are a radio group.
- `result.failed_styles` non-empty: a note "We couldn't draw the bold style this time" under the cards.
- **Image expiry:** `image_url` lasts 15 minutes. On an `<img>` load error, refetch `GET /v1/sketch-options/{id}` once and swap the URL; refetch the whole job when the page regains focus after 10 minutes.
- **Vector options** (collapsed panel, same as flow B) apply to the conversion.
- Buttons: "Convert to vector" (`POST /v1/vector-jobs` with `source: {type: "sketch_option", sketch_option_id}`), "Regenerate" (a new sketch job for the same upload; counts against the daily limit, so show "4 of 5 left today" from `RateLimit-Remaining` when known).

### 4. Converting — `/vectors/[jobId]` while queued or running

- The source image (the chosen sketch or the uploaded flat sketch), the stage checklist, the current label, the percentage and a progress bar, "Cancel".

### 5. Result — `/vectors/[jobId]` when succeeded

- **Preview:** the PNG from `result.files.png` when it was produced, else the SVG from `result.files.svg` in an `<img>` (both through their file links). A toggle "Preview / Paths" renders the SVG inline with every stroke recoloured to show paths (optional, phase 2).
- **Facts row:** garments found (`result.garments`), line accuracy (`result.accuracy.line_f1` as a percentage, hidden when null), expiry ("Files are deleted in 23 h" from the job's 24-hour life).
- **Download card:** "SVG for Illustrator" as the main button (the only file with named layers); secondary buttons for every other format in `result.files`, in the order pdf, eps, png, zip. A short note: "PDF and EPS keep editable paths but not layer names."
- **Layers card:** `result.layers[]` as a list (name, paths) with an icon per known name: Outer lines, Outlines, Seams, Fine lines, Stitching, Fills, Zippers, Buttons.
- Actions: "Try another style" (flow A, back to `/sketches/[sketchJobId]` when known), "Convert with other options" (same source, options panel open), "New image".

### End states (on the job pages)

- **Failed:** the message and actions from the Job tracking table.
- **Canceled:** "Conversion canceled" / "Sketches canceled", with "Try again" and "Start over".
- **Expired or unknown id** (`404`): "This result has expired or doesn't exist. Results are kept for 24 hours." with "Start over".

**Global banners** (top of the main column, dismissible): rate limit with countdown, AI budget, service unavailable, network down.

## Files, images and signed links

The API never streams files itself: downloads and images are short-lived signed links to object storage. The web app treats every such URL as disposable.

| What | How the app gets it | Lifetime | Rule in the app |
| --- | --- | --- | --- |
| Upload preview | `preview_url` on the upload | 15 min | Prefer the local object URL of the file the user chose; use `preview_url` only after a reload |
| Sketch images | `result.options[].image_url`, `GET /v1/sketch-options/{id}` | 15 min | On `<img>` error, refetch once (see screen 3) |
| Result files | `result.files.{format}` = an API path | Path never expires; its `302` target lasts 15 min | Link to the API path, never to the redirect target, so every click gets a fresh signed link |
| Everything | job and upload `expires_at` (24 h) | 24 h | After that every call is `404` → Expired screen |

**Downloads.** Render each format as `<a href={API + result.files[fmt]} download>`; the browser follows the `302`, and the API's `Content-Disposition: attachment; filename="<job_id>.<ext>"` names the file. Don't fetch files through JavaScript (no blob juggling, no CORS issues on the storage host).

**Local development limitation.** Until the API gets a public storage URL setting, signed links point at `minio:9000`, a hostname that only works inside Docker. For local work pick one:

1. Add `127.0.0.1 minio` to `/etc/hosts` and publish MinIO's port 9000 in the backend's compose file (simplest; links then work in the browser as they are).
2. A dev-only Next.js route `/dev-files?u=<signed url>` that fetches the URL server-side from inside the Docker network and streams it back. Guard it with `NEXT_PUBLIC_APP_ENV === "development"` and allow only the `minio` host.

Production uses Cloudflare R2 URLs, which the browser reaches directly; neither workaround ships.

## Design system, accessibility and responsive rules

The look is the Bud design system as used in the prototype: DM Sans for UI text, DM Serif Display for page titles, a warm off-white ground, mint as the only accent. Copy the `:root` custom properties from the prototype HTML into `src/ui/tokens.css`; components use only those variables.

| Token (as in the prototype) | Value | Use |
| --- | --- | --- |
| `--bg` | `#f7f6f2` | Page ground |
| `--surface` / `--surface-sunken` | `#ffffff` / `#eceae5` | Cards / chips, inactive fills |
| `--ink` / `--ink-muted` / `--ink-faint` | `#1a1917` / `#6b675f` / `#a8a49c` | Text / secondary text / disabled and unchecked icons |
| `--hairline` | `#e4e1da` | Borders, dividers |
| `--brand` / `--brand-strong` / `--brand-tint` / `--on-brand` | `#2ec4a5` / `#0e7a64` / `#ddf4ee` / `#0b1512` | Primary button and selection ring / focus, links, checks / selected backgrounds / text on primary |
| `--warning`, `--danger`, `--danger-tint` | `#f4a829`, `#c4441f`, `#fdf2ee` | Banners, failed states |
| `--radius-md` / `--radius-xl` / `--radius-2xl` | 12 / 16 / 22 px | Chips, inputs, buttons / cards / big panels |
| `--font-display` / `--font-sans` | DM Serif Display / DM Sans | Page titles / everything else |

Icons: Material Symbols Rounded (as in the prototype) or the matching Lucide set; one set only.

**Accessibility (must pass before merge)**

- Mode cards, sketch cards and style chips are real `<input type="radio">` / `<input type="checkbox">` (or buttons with `aria-pressed`) with labels; the drop zone is a `<button>` with a hidden file input, usable by keyboard.
- Progress screens use `role="progressbar"` with `aria-valuenow`; the stage label sits in an `aria-live="polite"` region, updated at most once per stage.
- Banners use `role="alert"` for errors, `role="status"` otherwise; countdowns update the visible text every second but announce only on change of minute.
- Text contrast at least 4.5:1 (secondary text `#6b675f` on `#f7f6f2` passes); focus rings 2 px `--brand-strong`, never removed.
- Every image has meaningful `alt` ("Technical flat sketch option", "Vector preview, front and back").
- Touch targets at least 44 px.

**Responsive**

- ≥ 1024 px: two columns on Upload (form left, "How it works" right) and Result (preview left, downloads and layers right).
- 640–1023 px: one column, sketch cards in a 2-column grid.
- < 640 px: one column, sketch cards stacked, the step tracker collapses to "Step 2 of 3", primary buttons full width and sticky at the bottom on progress and choose screens.

## Testing

Most tests run against MSW handlers built from the API Reference's real examples; a small Playwright suite runs against the real backend with its built-in fake sketch generator.

| Level | What | Tools |
| --- | --- | --- |
| Unit | `problem.ts` parsing (every `code`), Retry-After formatting, stage-label mapping, progress never decreasing, idempotency-key reuse on retry | Vitest |
| Hooks | `useJobEvents`: named events, out-of-order `seq`, terminal close, fallback to polling after 3 errors, 429 on the stream | Vitest + a fake `EventSource` |
| Components | Each screen in every state: empty, uploading, uploaded with matching and mismatched kind, each error banner, progress stages, partial `failed_styles`, failed, canceled, expired | React Testing Library + MSW |
| End to end | Flow B with `pant.jpeg`; flow A with a photo (fake generator); cancel while converting; reload mid-job; expired job URL | Playwright against `docker compose up` of the backend |
| Accessibility | axe checks on every screen | `@axe-core/playwright` |

**MSW fixtures:** `src/test/fixtures/` holds JSON copied from the API Reference examples (upload `201`, sketch and vector job bodies in each status, sketch result with three options, vector result with layers, every problem body). When the backend changes, its API Reference changes in the same commit, so update the fixtures from it.

## Frontend vertical slices

Build in this order; each slice ends in something a user can do against the real backend, with its tests green.

| Slice | Builds | Done when |
| --- | --- | --- |
| F0 — Skeleton | Next.js app, tokens and `ui/` basics, generated API types, `apiClient` with `X-Request-Id` and `ApiProblem`, Query provider, `useConfig`, header with step tracker, CI (lint, types, Vitest) | The home page shows the config's formats and whether AI is on |
| F1 — Upload | Mode picker, drop zone, browser-side checks, upload with progress, file card, kind hint, upload errors | Both modes upload; every upload error code shows its message |
| F2 — Flat sketch to SVG (polling) | Flow B button, `POST /v1/vector-jobs` with idempotency key, `/vectors/[jobId]` with polling, result with SVG download, failed and expired states | `pant.jpeg` converts and the SVG downloads; a reload on the job page still works |
| F3 — Live progress and cancel | `useJobEvents` with fallback, stage checklist, cancel and the Canceled view | Stages advance live; cancel stops a running conversion; with SSE blocked the page still finishes by polling |
| F4 — Options, formats, layers | Vector options panel, format chips, all download buttons, layers card, facts row, "Convert with other options" | All five formats download; turning off stitching removes the Stitching layer from the list |
| F5 — AI sketches (flow A) | Garment and style chips, `/sketches/[jobId]` drawing and choose screens, partial-failure note, image-link refresh, convert from a sketch option, regenerate | Photo → 3 sketches → one converts to vector; a failed style shows the note |
| F6 — Limits and polish | Rate-limit countdown, AI budget and AI-off banners with the switch to flat sketch, network banner, responsive layouts, axe checks, Playwright suite | Six sketch requests in a day show the countdown; every screen passes axe on mobile and desktop |

Prompt for the coding agent, per slice: "Implement slice Fn from `docs/web-spec.md`. Match `docs/flat-to-vector-prototype.html` for layout and copy. Use only `docs/api.md` and the generated types for API shapes. Write the tests listed for this slice first, then the code. Don't build anything from later slices."

## Known API limitations and open questions

These come from the API Reference at `b8` and affect the web app; each needs a decision or a backend change before launch.

- [ ] **Signed links use `minio:9000` locally.** A public storage URL setting is still to come on the API; until then use one of the local workarounds under Files, images and signed links.
- [ ] **CORS request headers.** The API Reference lists allowed methods and exposed headers but not allowed request headers. Confirm the preflight accepts `Idempotency-Key` and `X-Request-Id` from the web origin; if not, add them to the API's CORS config.
- [ ] **The sketch prompt is a draft.** The backend's `technical_flat_v1.txt` is not your own technical-flat prompt yet, and all sketch examples came from the fake generator. Replace it and set `GEMINI_API_KEY` before judging flow A's quality.
- [ ] **No outer-line fill option.** The vectoriser has no switch for it, so the web app doesn't offer the "White-filled outer line" toggle that the earlier prototype showed.
- [ ] **No job history.** There is no endpoint that lists a visitor's jobs. The app only remembers the last upload in `sessionStorage`; anything else is reached by its URL. Decide whether that's enough for launch.
- [ ] **Cancel of a running sketch job keeps the AI budget charged.** The UI warns about it; confirm the wording.
- [ ] **Remaining rate-limit info.** Only `RateLimit-Limit` and `RateLimit-Remaining` are sent (no reset time), so "n left today" can be shown but not when it resets, except after a `429`.
