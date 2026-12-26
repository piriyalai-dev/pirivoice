# Shared testing practices

## Prove the regression and the runner

For a new regression test, confirm it fails for the intended reason on the buggy code and
passes with the fix. If a targeted mutation is needed, use an isolated copy or back up every
mutated file and restore it afterward. Report compilation and collection failures as harness
errors. For a surviving mutant, check whether the edited path ran and whether another invariant
makes the change equivalent before concluding there is a coverage gap.

Read both the runner's exit status and its test summary. Confirm the expected tests were
collected and run, and account for skips or xfails. Preserve the underlying exit status when
piping output, and compare results against the same revision and environment.

## Assert HTTP behavior and database state

Use HTTP tests for route guards and serialization. Exercise credentials and fixtures that reach
the intended check, then assert the response detail or body along with the status. A 404 can
come from an unregistered route, and an earlier dependency can produce the same auth status.
Use fixture-returned IDs and scope queries to the test's rows. Verify derived values, audit
records, and transaction rollback with an independent DB query. Choose data that makes each
predicate observable, for example a row on each side of a date boundary.

## Vitest, browser behavior, and test isolation

Use pure-function tests for data decisions, component tests for Vue rendering and interactions,
and Playwright for browser behavior such as layout, scrolling, or downloads. jsdom does not
provide real layout, and clicking a disabled control does not exercise its handler. Assert that
the intended interaction occurred. For visible content in Playwright, scope locators to visible
elements or use a suitable role and assert visibility before reading or counting the result.

Restore fake timers with `vi.useRealTimers()` separately from mock cleanup. For modules with
state that must reset across tests, reset modules before dynamic import. For modules with global
listeners, import once or dispose of listeners before re-import. Run the local type, lint,
unit, and build gates as required by the repo and the change.
