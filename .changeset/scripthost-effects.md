---
'@grafana/query-ui-scripthost': minor
---

Scripts can use `useEffect` from `@grafana/react`. Effects run after a render, children's before their parents', with cleanups first and on unmount. A render that changes state, from an effect or while rendering, now renders again within the same time budget, up to 25 times. Before, a state change while rendering showed only on the next render, and a script that made one on every render still worked; it now fails with an error.
