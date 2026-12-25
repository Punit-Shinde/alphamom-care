# Mobile state

| Owner | Lifetime | Responsibility |
| --- | --- | --- |
| app.ts and shell/useAppBootstrap | App | Account, startup, active tabs, drawer, language, notifications |
| preferences | Device or session | Stored preferences and in-memory tab selections |
| resource.ts | Session or mounted instance | Fetch, retry, refresh, cancellation, data and error state |
| operations.ts | Session | Bounded activity metadata by method and path, excluding query strings |
| lists.ts | Session | Notes, doctors and health records |
| Screen data hooks | Session | Dashboard, pregnancy, fertility, medicines, children and insights |
| useFields.ts | Mounted instance | Isolated drafts, filters, dialogs and other view state |
| useMutation.ts | Mounted instance | Exclusive button submissions, including primary buttons and auth |
| ai/store, Tour/store and appAlertStore | Session | AI, tour and alert presentation |

SQLite and the web storage adapter own durable records. Store snapshots, request statuses and form drafts stay in memory.

## Choosing a lifecycle

Use a separate resource for each independently retryable dataset. Create session resources at module scope only. A session resource registers a reset handler for the life of the app. Use a scoped resource inside an editor. Cancel it on unmount. Never register a new global reset handler on each render.

The first read moves from idle to loading. Successful reads publish success or empty. Refreshing retains the last good result. An error with data should display a retry alongside existing records. An error without data should replace the list so users never mistake a failed read for an empty history. Use partial when a secondary dataset failed. Keep the original error out of user-facing copy unless it has been translated and checked for sensitive content.

The latest request wins. Cancellation and session resets invalidate pending results. They cannot undo a write already accepted by SQLite or a server. Treat failures after a successful write, such as reminder scheduling, separately so the user does not repeat a successful save.

Use an exclusive mutation for each independent submit action. Return the promise from the UI handler so the button stays disabled. Keep editable fields on failure. Pass a stable record key to forms that switch owners. Select by child ID or date before showing cached detail data.

## Verification

Run `npm run test:ai`, `npx tsc --noEmit` and `npx expo lint` in mobile. For the browser checks start Expo web on port 8091 and run `npx playwright test specs/state.spec.mjs` from mobile/e2e. These tests use disposable accounts in an isolated browser context.

Native checks cover offline SQLite restart, notification permissions, dose alarms, backup file access, photo export cancellation and changing accounts while a write is pending. Browser tests cannot validate native platform behavior.
