# React profiling results

Profiling builds use Next's `--profile` and the opt-in `NEXT_PUBLIC_STUDIO_RENDER_PROFILE=1` flag. The app records only boundary names and numeric React timings. Ordinary acceptance builds exclude those events. One boundary observation represents a committed subtree render and may contain multiple rendered components. The profiler's commit timestamp identifies a shared commit and does not itself measure the commit phase. The trace analysis keeps Chromium compositor commits separate from React scheduler phases. [React Profiler reference](https://react.dev/reference/react/Profiler) · [Next.js CLI documentation](https://nextjs.org/docs/app/api-reference/cli/next)

## Baseline observations

- Bookings had a 31.3 ms initial table update after data arrived and a 16.5 ms update while it sat idle.
- Calendar recorded 54.5 ms for the initial grid update and 22.3 ms for a later idle update.
- Overview recorded 8.2 ms and 3.4 ms for two idle commits that included chart work. The chart's own measured render time was 1.3 ms and 3.4 ms respectively.
- Chromium's first 500 ms after Calendar click included 134.0 ms scripting, 24.0 ms style and layout, and 4.7 ms painting. The initial Overview chart also had nested layout-related renders, including one 20.8 ms subtree render.
- The browser profile and Chromium trace are stored locally under `performance-results/`. The timed delivery builds are measured separately so tracing overhead does not enter acceptance timings.
