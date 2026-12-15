---
'@grafana/query-ui': minor
---

Add `onChangeTimeZone` to the time range context. It changes the time zone the range is evaluated in and syncs it to the `timezone` query parameter, so links with `?timezone=utc` open in UTC. A time zone in the URL wins over the `timeZone` prop, and an invalid one is ignored. `TimeRangeContextPicker` now shows the current time zone and applies the one the user picks.
