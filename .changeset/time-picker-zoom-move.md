---
'@grafana/query-ui': minor
---

`TimeRangeContextPicker` now zooms out and moves the range back and forward. Zoom out doubles the span around its center (a zero span becomes 30 seconds). Move shifts the range by half its span. Each writes an absolute range to the URL. The move buttons show "Move 30m backward" and "Move 30m forward" tooltips, and the forward tooltip is hidden when the move would pass now.
