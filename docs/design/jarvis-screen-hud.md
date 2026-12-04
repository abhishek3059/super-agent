# Jarvis screen HUD (design)

| Field | Value |
| --- | --- |
| Status | **Proposal. Not approved. Design only, no code.** |
| Date | 2026-11-21 |
| Requested by | Maintainer `jeevesh2515`, in chat with OpenCode (DeepSeek V4.1 Flash), 2026-11-21, from the Roamies blueprint |
| Roadmap | Proposed as R-H.12 (approval) and R-H.13 (build) in [parallel track H](../../roadmap.md#parallel-track-h-jarvis-hq-local-team-dec-23) |
| Related | [overlay decision](../approvals/jarvis-desktop-overlay-decision.md), [DEC-23](../../descisions.md#dec-23), [REQ-11](../../prd.md#req-11), [REQ-12](../../prd.md#req-12), [REQ-13](../../prd.md#req-13), R-H.10, R-A.2 |

## 1. What was asked

The blueprint asks Jarvis to ring real buttons on the operator's screen,
underline text, draw step-by-step reticles, and project answer cards into
empty screen margins. It proposes full-screen screenshots, a vision model
that returns `0-1000` coordinates, and an overlay that draws the result.

## 2. What is approved today

The overlay is passive by decision. It never captures the screen, never
observes input, never clicks, and needs no Screen Recording, Accessibility or
Input Monitoring permission ([overlay decision](../approvals/jarvis-desktop-overlay-decision.md)).
R-H.10 says host screen capture, visual recognition and desktop clicks
"require their own scope". This document is that scope proposal, not that
approval.

The overlay relay accepts exactly three bounded fields: `status`, `level`,
`skin` ([`routes.ts`](../../apps/hq/server/src/routes.ts)). It carries no
text, transcript or pixels. That stays true until a separate decision changes
it.

## 3. Recommendation

Build a **one-shot, region-only HUD**, not an always-on screen reader.

- The operator starts it explicitly, for one question.
- The operator selects a region and sees a local preview.
- Nothing is sent until the operator approves that preview.
- The model returns a bounded list of marks, never HTML, JavaScript or a URL.
- The overlay draws the marks for a few seconds, then clears them.
- No clicks, no typing, no window geometry, no calm-space detection.
- The passive overlay app stays capture-free. Capture ships as a separate
  helper app with its own bundle id and its own Screen Recording grant. The
  overlay decision's guarantee stays true for the app people install.

Full-screen capture and "calm space" detection are rejected for now. Calm
space needs the bounds of other apps, which needs Accessibility or Screen
Recording and reveals more than the question needs. A region is enough to
point at a button.

## 4. Flow

1. The operator asks a question in HQ and chooses **Show me**. Nothing is
   captured before this.
2. The capture helper opens a small selection window that takes focus from the
   drag until **Send** or **Cancel**. The drag ends on release, and the window
   stays open to show the preview. The passive overlay never takes focus and
   never holds Screen Recording.
3. The selection window captures only that rectangle from the display under
   it, at native scale, and shows a local preview.
4. The operator chooses **Send** or **Cancel**. Cancel discards the crop.
5. On **Send**, HQ downscales the crop to at most 1280 px on the long edge,
   encodes JPEG, and passes it with the operator's question to the core over
   the authenticated loopback. The core admits the request through policy
   (data class personal) and calls one approved vision provider (section 7).
   None of this exists yet: the HQ-to-core vision route, the core vision
   adapter and the personal-data admission all have to be built.
6. The model returns JSON marks. The core validates them against the
   schema and returns them to HQ, which broadcasts them to the signed-in
   owner over the existing authenticated loopback.
7. The overlay maps the marks from the captured region to screen points and
   draws rings for at most 8 seconds. A new question, the tray menu's Clear,
   or the timeout clears them. The overlay never observes keys or clicks.
8. The crop is discarded when the request ends. It is not written to disk,
   logged, or kept in history.

## 5. Mark schema

```ts
type HUDMark = {
  type: 'ring' | 'target' | 'underline' | 'label';
  x: number; // 0-1000, left of the captured region
  y: number; // 0-1000, top of the captured region
  w?: number; // 0-1000
  h?: number; // 0-1000
  color?: 'teal' | 'amber' | 'coral' | 'white';
  label?: string; // at most 40 characters
  durationMs?: number; // at most 8000
};
```

Rules: at most 8 marks, all numbers finite and in range, no unknown keys, no
`card` type in this slice. A card needs a separate text-rendering decision
because it can show model text over other apps. The overlay validates the
same schema again before drawing.

## 6. Coordinate mapping

Marks are relative to the captured region, not the whole screen. The
selection window records the display id, the region in display points, and
the display scale factor. The overlay converts:

```text
screenX = region.x + (mark.x / 1000) * region.w
screenY = region.y + (mark.y / 1000) * region.h
windowX = screenX - workArea.x
windowY = screenY - workArea.y
```

`workArea` is the captured display's work area in display points. A region
that is not wholly inside `workArea` is rejected with a message, not clamped,
because a clamped mark would point at the wrong control. `workArea` excludes
the menu bar, the Dock and the taskbar.

The overlay window follows the cursor display today. Before drawing, it moves
to the captured display's work area and pauses cursor-follow until the marks
clear. One window, not one per display. Tests must cover 1x and 2x scales,
negative-origin displays, a region that touches a screen edge, a region over
the menu bar or taskbar, and the move between displays.

## 7. Providers and data

- The provider call lives in the core, not in HQ.
  [DEC-25](../../descisions.md#dec-25) makes the core the brain, and today
  `policy.admit` refuses personal data for a non-local model
  ([DEC-24](../../descisions.md#dec-24) rule 7). A screen crop is personal
  data, so this HUD cannot send a real crop until the core gains a reviewed
  admission path for it (open question 6). Synthetic screens only until then.
- One approved provider per request. NVIDIA NIM is an approved worker
  provider; its $0 text rate is not recorded in this repo (unverified), and
  whether its vision route is $0 must be measured. OpenAI is approved for
  maintainer testing under DEC-24. A paid NIM or OpenAI route needs a
  maintainer's approval under DEC-23 rule 5 first.
- OpenCode free models are not an approved provider and have no HQ adapter.
  Do not route screen pixels to them.
- Provider terms on training and retention are unverified (DEC-24 rule 5).
  Screen pixels can contain secrets, private messages and other people's
  data. Use synthetic or prepared screens for maintainer testing.
- No free-tier model for screen pixels until a maintainer records the terms.
- No capture of another person's screen or data.

## 8. Permissions

| Platform | Capture | Selection UI | Never |
| --- | --- | --- | --- |
| macOS | Screen Recording, granted in System Settings (unverified until a macOS run) | Electron selection window | Accessibility, Input Monitoring, global hooks |
| Windows | Graphics Capture (unverified until a Windows run) | Electron selection window | Global input hooks |

The overlay stays click-through and content-protected. The selection window
is a separate, short-lived window that takes focus from the drag until
**Send** or **Cancel**.

### Capture helper authentication

The helper is not a second owner session. The HQ server launches the helper
process and writes one JSON payload to its stdin: the HQ base URL and the
pending HUD request id. No token yet.

The helper opens the selection window and shows the preview. When the operator
presses **Send**, the helper writes one `ready` line to stdout. The server then
writes a second JSON payload to stdin: a one-time token, 32 random bytes,
bound to the owner session and the request id, expiring 60 seconds from issue.
The helper posts the crop immediately. The token never appears in argv, a URL,
a file, a log or a prompt. The helper never sees the long-lived session token.

The helper posts the crop and display geometry to one HQ endpoint. The server's
global middleware rejects a bad Host or a foreign `Origin` before routing, but
it accepts loopback origins because the web app needs them. The helper endpoint
itself therefore rejects any `Origin` header (a native client sends none). For
a request that reaches the endpoint, the token is consumed atomically on
presentation, before or together with the Origin, binding and session checks,
so a failed check, including a rejected Origin, cannot leave it reusable. The
overlay renderer still receives only marks over IPC and never sees the token
or the crop.

Windows is deferred until a WSL2 launcher path is tested. There the server runs
inside WSL2 and cannot spawn a host GUI process the same way.

Whether macOS grants Screen Recording to the helper's own bundle when the
server spawns it is unverified. That check is the first step of R-H.13. If it
fails, R-H.13 stops and returns to R-H.12 with the result.

## 9. Security invariants

- Local APIs stay on `127.0.0.1` and check Host and Origin (REQ-11). They
  require the session token, except the capture helper endpoint, which accepts
  only the one-time token described in section 8. A native helper sends no
  Origin header, and any Origin header is rejected.
- The overlay renderer never sees the session token. It receives marks over
  IPC from the main process, as it does for companion state.
- The overlay CSP stays `default-src 'none'; script-src 'self'; style-src 'self'`,
  exactly as in [`overlay.html`](../../apps/hq/desktop/overlay.html).
- No `eval`, no HTML injection, no remote content, no arbitrary draw commands.
- Bounded crop size, bounded marks, bounded duration, bounded label length.
- Fail closed: no consent, no capture. Capture error, no marks. Model error,
  no marks. Invalid mark, drop the whole batch.
- No file writes of crops, no crop in logs, no crop in the model prompt text.
- No clicks, no typing, no scrolling, no shell.

## 10. Tests and evidence

- Unit: schema bounds, unknown keys, mark count, duration cap, label cap.
- Unit: coordinate mapping at 1x and 2x, negative origins, edge regions.
- Negative: request without consent, oversized crop, invalid model JSON,
  reused token, expired token, wrong request id, dead session, an `Origin`
  header and a bad Host.
- Manual: one region on the built-in display, one on a second display.
- Independent security review of the capture path, the provider call and the
  overlay IPC before R-H.13 is ticked.

## 11. Non-goals

- Always-on or periodic screen capture.
- Full-screen capture.
- Calm-space detection.
- Autonomous clicks, typing or scrolling.
- OCR of the whole screen.
- A per-task model router. R-M.3 owns the router.
- Answer cards with model text over other apps. Separate decision.

## 12. Open questions

1. Which vision model returns reliable boxes, and at what cost? Measure
   before choosing.
2. Windows is deferred until the WSL2 launcher path is tested. Should it be a
   separate roadmap item after R-H.13?
3. Should labels show text read from the screen, or only fixed words the
   operator typed?
4. Is the crop sent to the provider, or only a local OCR result? The crop is
   simpler but leaks more.
5. What code control refuses a region that holds another person's data?
   DEC-24 rule 1 forbids it and prose is not a control. Options: a required
   confirmation per send, or a local-only mode with no provider call.
6. Which policy admission lets a screen crop (personal data) reach a cloud
   vision provider for maintainer testing under DEC-24, given that
   `policy.admit` refuses personal data for non-local models today? This
   must be decided and built in the core before R-H.13 sends a real crop.
