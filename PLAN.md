# Budget Tool · iPhone PWA redesign

Implementation brief for Sol on `iphone-pwa-redesign`, starting from `d7d1d46`. Build the redesign end to end on this branch. The primary device is an iPhone launching from the Home Screen. Keep Safari, desktop, light mode and dark mode fully usable.

## The experience to aim for

Open the app and see how much of the monthly budget is unallocated. Tap Expenses, change rent, and see the effect immediately. Switch to another saved plan without wondering which budget just changed.

Borrow Wealthsimple's emphasis on typography, space and direct interaction. Give Budget Tool its own identity. This is a recurring budget planner. Use the numbers the app actually knows. Avoid account balances, historical trends, spending activity, month pickers or projections based on invented data.

### First screen

Example at 390 pt wide, with illustrative amounts. The blank space is intentional.

```text
  Main plan ⌄                           Account

  Left over each month
  $1,245.50

  ━━━━━━━━━━━━━━━━━━━ ━━━━━━ ━━━━━━━
  Expenses          Investments       Left over

  Monthly budget
  Take-home pay                      $5,500.00 ›
  ─────────────────────────────────────────────
  Expenses                           $3,254.50 ›
  ─────────────────────────────────────────────
  Investments                        $1,000.00 ›

  View annual breakdown                       ›


  ─────────────────────────────────────────────
      Overview          Expenses         Plans
```

- Put the amount, allocation and all three drill-downs above the bottom bar at 390 × 844 with default type. Let smaller screens and larger type scroll naturally. The plan name opens Plans. Account opens appearance, installation help when applicable, username and sign out.
- Use a single slim proportional strip keyed to the three labels with matching swatches. Provide text values and percentages in the accessible description and breakdown. For a deficit, show “Over budget each month” with the absolute shortfall, a distinct warning color and an explanation. Scale the strip to total outflow in that case, omit leftover and mark the income boundary. With zero income skip ratios and show an income action. At exact balance say “Fully allocated”.
- Overview is the home for occasional edits. Expenses gets a dedicated tab because it has a variable-length list and frequent edits. Plans is always one tap away. Use simple local outline icons with visible labels and a clear active state. No floating action button or persistent stack of summary cards.

### Visual system

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | #FAFAF8 | #111210 |
| Sheet and bar | #FFFFFF | #1D1E1B |
| Primary text and solid action | #191A17 | #F5F5F0 |
| Secondary text | #60615B | #B5B6AE |
| Hairline | #E3E4DE | #343630 |
| Accent | #166B56 | #85D7B7 |
| Deficit and destructive text | #AB352B | #FF998E |

Use these as starting tokens in `app/globals.css`. Test contrast in context. Invert action text against its fill. Use ink, a mid-tone and mint for the allocation strip with visible separation. Remove the fixed gradients, forest palette, glossy shadows, decorative badges, marketing headlines and repeated bordered panels. Use one continuous canvas with section spacing and understated row dividers.

- Use the system sans stack with tabular digits for money. Start at 48–56 px medium weight for the main amount with tight tracking, 22 px semibold section titles, 17 px rows and 14 px supporting text. Keep full currency precision visible. Test long negative amounts and enlarged type. Let labels wrap before compromising a value.
- Use 20 px outer gutters, 32 px between groups, 56–64 px rows and 48–52 px primary actions. Reserve large radii for sheets. Give every control at least a 44 × 44 CSS pixel target. Replace the remote Material Symbols stylesheet and unused font imports with local SVGs and system type.
- Keep pressed feedback immediate. Animate sheet entry and dismissal briefly, around 200 ms. Respect reduced motion. Avoid animated counting, reload flashes and loading spinners for local transitions.
- At desktop widths use a centered layout with a slim navigation rail and readable content width. Show the expense editor beside the list when space permits. Keep one set of state and controls across breakpoints.

## Screens and behavior

1. **Navigation.** Keep `/` and its signed-in redirect, `/budget` for Overview, `/budget?view=expenses` for Expenses and `/plans` for Plans. Keep one mounted budget editor across the two budget views. Handle direct links, refresh, back and forward. Preserve list position when closing an editor. Provide visible Close or Back in every detail view because standalone users have no browser toolbar. Avoid duplicate history entries on reselection.
2. **Expenses.** Show monthly total, a visible Add expense action, breakdown and the full list. Keep descending amount order with stable ties. Show the entered amount and cadence, plus the monthly equivalent for bi-weekly rows. Clearly label the units. Open the row directly for name, amount, cadence and delete. Preserve source identity through sorting, duplicate names and editing. Never write a display index into the underlying array. Confirm deletion and account for the server's required single starter row. Reuse that untouched zero row on first add. Keep the expense distribution chart with a readable sorted legend, values and a zero state.
3. **Income.** Show annual salary, bonus mode (none, fixed or percentage), conditional bonus value, and monthly net pay. Preserve the full Ontario 2026 tax and payroll breakdown. Use a labelled detail screen for long explanations.
4. **Investments.** Show TFSA, FHSA, RRSP and emergency fund with individual monthly or bi-weekly controls, monthly equivalents and combined total. Preserve the 2025 income input for RRSP and the existing guidance and calculations. Keep summary allocation metrics and annual projections accessible from Overview.
5. **Plans.** Show active checkmark, plan names and a clear switch action. Put rename and confirmed delete in a row menu. Keep the last-plan guard and server-supplied limit. Offer a fresh plan or selective copy, with independent source plans for income, expenses and investments, individual expense and investment selection, and a review before creation. Reuse the existing copy payload and source-state endpoint. After creation or switching, show the new active budget with no old numbers under the new title.
6. **Authentication.** Replace the landing page with a quiet sign-in form, password manager autocomplete, inline errors and a visible appearance control. Preserve signup and dev-login gates. Keep the same visual language for initial loading, failed loads, expired sessions and retry. Never display default amounts as loaded data.

### Editing on iPhone

Use a bottom sheet for one short task and a full-height detail view for longer forms. Give the sheet a title, Cancel and Done. Stage input locally, preview the monthly impact during edits, and commit valid values on Done. Cancel must leave the existing budget intact. Confirm before discarding dirty drafts through dismissal. Avoid nested sheets and gesture-only actions.

Use labelled inputs at least 16 px, decimal keyboards, editable raw strings and formatting on blur. Support clearing, pasting and partial decimals. Explain limits inline using the existing constants. Keep Done reachable with the keyboard open. Test focus, scrolling and dismissal with the actual iOS keyboard. Use a modal dialog with focus containment, background scroll lock, Escape, focus return and an accessible name. Announce errors and save failures without reading every keystroke aloud.

## Implementation sequence

### 1. Establish a baseline and separate state from presentation

- Use a disposable SQLite database and synthetic plans. Record current totals, tax details, chart and copy behavior for a mixed-frequency example. Read `components/BudgetApp.tsx` and `components/PlansManager.tsx` before replacing their presentation. The latter has more copy functionality than the repository overview describes.
- Extract a budget controller hook for loading, reducer updates, derived values and saving. Split screens, financial fields, sheets and navigation into small components. Keep `lib/budget-state.ts`, `lib/types.ts`, `lib/tax.ts`, existing JSON, SQLite schema, cookie authentication, origin checks and route guards compatible. Use existing calculation helpers throughout.
- Serialize saves and coalesce newer edits. On Done flush immediately, retaining debouncing for continuous committed changes. Only acknowledge the submitted revision. A late response must never replace newer input. Show Saving, Saved or Unsaved with Retry as appropriate. Flush before controlled navigation away, switching plans or signing out. If saving fails, offer retry or explicit discard.
- Address a concrete race in `app/api/state/route.ts`. PUT currently resolves the session's active plan at save time. Send the loaded plan ID alongside the state and check it against the authenticated active plan before writing. Reject mismatches with 409, retain the draft in memory and offer reload. Coordinate client and server rollout, handle old payloads explicitly and never trust a client ID for ownership. Test changing plans in another tab during an edit.
- On resume or page restoration revalidate session and plan before refreshing clean data. Protect pending edits from stale responses. Treat background flush as best effort. Never depend on unload for persistence or claim an unconfirmed write succeeded.

### 2. Build the shell and replace every screen

Update `app/layout.tsx`, `app/fonts.ts`, `app/globals.css`, Tailwind theme references and the three page wrappers. Preserve server-side session resolution and Suspense. Replace `components/ThemeToggle.tsx` with System, Light and Dark choices using the existing `budget-theme` preference. Resolve before paint, track system changes in System mode and synchronize CSS color scheme and browser theme color. Check a saved dark preference on a light device and vice versa.

Build Overview and one working expense edit first. Verify keyboard and save behavior before applying the pattern to the other screens. Then finish Plans, sign-in, all detail views and desktop adaptations. Remove superseded styles and components.

### 3. Finish installation, launch and network behavior

- Extend the existing `public/manifest.webmanifest`. Keep start URL and scope at `/`, standalone display and a stable root identity. Align name, short name, fallback colors and Apple metadata. Design an original, high-contrast app mark, for example three offset allocation bars on solid ink. Provide 192 and 512 px PNGs, a separate maskable 512 px asset with safe padding, an opaque 180 px Apple touch icon and matching favicon. Check actual dimensions, paths and MIME types.
- Set viewport fit to cover, keep zoom enabled, use dynamic viewport units with a fallback and apply safe-area insets once per edge. Reserve bottom bar height plus the home indicator inset in scroll content. Handle landscape side insets. Keep the active field and action above the keyboard, using VisualViewport only if CSS falls short. Check browser chrome expanded and collapsed.
- Use an online-first model. Register a production-only root service worker over HTTPS or localhost. Precache only a versioned, self-contained public offline page with system-aware colors and Retry. For same-origin document navigations try the network and use that page on network failure only. Leave HTTP errors and redirects intact. Bypass API calls, mutations, Next data and RSC requests. Never put authenticated pages, balances, credentials or drafts in Cache Storage, IndexedDB or local storage. Keep the theme preference.
- Clean up only this app's old cache versions. Serve the worker with revalidation and avoid forced reloads during edits. Check the standalone Docker output includes the public files. For connection loss while open, keep edits in memory, mark them unsaved and allow retry after session and plan checks. Explain that closing can lose unsaved changes. Offline editing across launches is outside this release.
- Update README with the HTTPS deployment requirement for the worker, Safari installation steps, update behavior and offline limits. Put optional installation guidance in Account and hide it in standalone mode. No recurring install prompts.

Platform references: [Apple Home Screen instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27), [WebKit safe areas](https://webkit.org/blog/7929/designing-websites-for-iphone-x/), [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps).

## Release checks

- [ ] Run `npm run lint` and `npm run build`. Exercise a production server on port 4050. Add focused regression tests for save ordering, plan mismatch and editing sorted expenses. Compare baseline totals and saved JSON after reload.
- [ ] Capture light and dark screenshots of sign-in, Overview, Expenses, an editor and Plans at 390 × 844. Check 320, 375, 430 and desktop widths, landscape, large text, keyboard-only use, VoiceOver labels, reduced motion and contrast. No clipped amounts, covered rows or horizontal overflow.
- [ ] Test zero income, exact balance, deficit, long names, duplicate amounts, many expenses, all bonus modes, mixed frequencies, limits, selective copy from two sources, plan limit, last-plan protection and sign out.
- [ ] Simulate slow saves, immediate navigation, failed writes, 401, 409, 429, airplane mode and reconnect. Verify no false Saved state, cross-plan writes or private cache entries. Sign out and check Back and relaunch with a different account.
- [ ] On a real iPhone over HTTPS use Safari Share → Add to Home Screen → Open as Web App where offered. Check icon, cold start, sign-in, standalone navigation, keyboard, home indicator, background/resume, offline relaunch after installation and a new deployment. Test regular Safari separately. Record any unavailable physical-device checks as outstanding.
- [ ] Hand back a concise change summary, screenshots, test results and remaining limitations. Keep the existing deployment and data usable without a migration.
