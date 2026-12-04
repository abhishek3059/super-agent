# Jarvis companion check (R-H.9, partial R-H.10)

Status: **macOS run recorded 2026-12-04.** R-H.9 is ticked from this record.
R-H.10 stays unticked: the walkthrough and bounded sketch are verified, but a
real question-to-reply-to-sketch path and the reference-material specification
are not. R-H.11 (desktop overlay) is separate and stays unticked.

## Host and revision

| Field | Value |
| --- | --- |
| Host | macOS 27.2.1 (build 26B131) |
| Node | v22.22.3 |
| Revision | `f72c11b` (`upstream/develop`; this evidence commit changes only docs and the roadmap) |
| Build | `npm run build` in `apps/hq`, web and server, succeeded |
| Data | throwaway `HQ_DATA_DIR` under the temp folder, port 8998, `HQ_NO_SCHEDULER=1`, no Hermes, no provider keys, synthetic rows only |
| Browser | Google Chrome through Playwright, 1280x900 and 700x800 |

One synthetic assistant message was inserted into the throwaway `rows` table
to test **Sketch latest reply**. It is not product data.

## Checks

| Check | Method | Result |
| --- | --- | --- |
| Companion opens | Open `/?companion` in a signed-in tab | `section.companion` visible, label "Jarvis companion" |
| Companion opens by keyboard | From the chat, Tab 4 times to **Companion**, press Enter | Companion visible |
| Explain opens by keyboard | Tab 15 times to **Explain**, press Enter | Text-to-sketch field visible |
| Sketch by keyboard | Tab 7 more times into the text field, type three sentences, Tab 3 times to **Make sketch**, press Enter | Field holds the text, three points |
| Skin by keyboard | Tab 21 more times to **Carbon**, press Enter | `aria-pressed="true"` |
| Back to chat by keyboard | Tab 8 more times to **Back to chat**, press Enter | Companion closed, chat visible, focus back on **Companion** |
| Reopen by keyboard | Press Enter on the focused **Companion** button | Companion visible again |
| Walkthrough starts | Starting skin Arc, click **Show me how** | "Step 1 of 2 · Select Ember" |
| Walkthrough waits | Read the step before acting | It stayed on step 1 until the highlighted control was activated |
| Keyboard activation | Focus the highlighted skin, press Enter | Step 2 of 2 · Select Arc |
| Walkthrough completes | Focus Arc, press Enter | "Walkthrough complete." |
| Explain a pasted excerpt | Paste seven sentences, click **Make sketch** | Five points, the cap in `sketchPoints` |
| Explain the latest reply | Open **Explain** and activate **Sketch latest reply**, with a synthetic assistant reply in the throwaway `rows` table | Five points from that reply |
| Explain makes no model request | Record requests while sketching | 0 requests containing `/api/` |
| Saved appearance | Select Carbon, reload | `aria-pressed="true"` on Carbon and `data-look="carbon"` |
| Reduced motion | Read the computed `animation-name` of the animated elements, then emulate `prefers-reduced-motion: reduce` and read again | Stage `hq-companion-arrive` then `none`; eyes `hq-companion-blink` then `none` |
| Small screen | Viewport 700x800 | Companion visible, sidebar hidden |
| Server self-checks | `npm test` in `apps/hq` | 67 passed, 0 failed, 16 skipped, 83 tests (pgvector and bubblewrap suites skipped) |
| Repository checks | `npm run check` | 0 errors, 211 Markdown files |

The explanation display is a bounded list of up to five steps beside the open
conversation. It is not a card inside the transcript. The R-H.10 wording says
"flow cards"; this record describes what shipped so a reviewer can judge that
difference.

R-H.10 stays unticked because two clauses are not evidenced. First, the reply
that was sketched came from a synthetic row, not from a real chat question.
Second, no repository record shows how the reference demos and REA's
source-first guidance specified the walkthrough and explanation;
[the Roamies note](../design/references/roamies-review.md) covers memory,
containment, policy and desktop presence, not this behavior. A later record
can tick R-H.10 when both exist.

## Not checked

- A live voice call driving the companion. The voice control is present but
  was not started.
- A real chat question and reply driving **Sketch latest reply**. The reply
  row was synthetic.
- The reference demos and REA source-first specification for the walkthrough
  and explanation. No repository record covers them.
- Windows.
- A screen reader, touch input, and browser zoom beyond the 700x800 viewport.
- The desktop overlay, including the new sphere art. R-H.11 keeps its own
  record and still needs a macOS and Windows run on the merged revision.
