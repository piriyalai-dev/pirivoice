# Shared frontend practices

## Vue state and overlapping requests

Keep reactive state in a ref or store when the UI also persists it to `localStorage`. Update
storage through the same write path. Vue wraps objects in proxies, so use a stable ID or a
sequence counter when coordinating asynchronous work. Give each independent load its own
latest-request token. Guard success writes, error UI, and loading cleanup with that token.
Test two requests resolving out of order, including an older request failing after a newer one.

## Loading, error, and empty states

Render empty UI only after a successful load. Keep rejected requests and invalid response
payloads in an error state with a retry where appropriate. Static or API requests can receive
HTTP 200 HTML from an SPA fallback. Check the content type and expected data shape before
accepting or caching the response. Exercise loading, failure, empty success, and populated success.

## Edits and navigation

Normalize the initial values and edited values with the same functions. Build the minimal
PATCH from that comparison and reuse it to decide whether the form is dirty. Leave masked or
untouched fields out of the payload. Use a route-leave guard, an unload warning where supported,
and a scoped `sessionStorage` draft for edits that need recovery. Set the success flag and clear
the draft before navigating after a save, including a successful no-op edit. Verify that the
leave guard still fires for an unsaved edit and stays quiet after success.

## Layout and text rendering

Check the actual scroll container and its ancestors when sticky content stops sticking.
An `overflow: hidden` ancestor can become the scroll container even if it never scrolls.
Use `overflow: clip` where the design only needs clipping. A higher `z-index` stays within
its stacking context. Use Vue `Teleport` for overlays that must escape a clipped ancestor.
Verify narrow screens and the real scrolling element in a browser.

Render interpolated user values via Vue text bindings or SweetAlert2 `text` and `titleText`.
If markup is necessary, escape dynamic text at the insertion point. Validate user-controlled
URLs and internal redirect destinations with the appropriate allowlist, and check keys against
own properties when looking up values from a URL. Test rejected input and normal Thai text.

## Downloads and PWA

After triggering a Blob download, defer `URL.revokeObjectURL` so the browser can resolve the
URL. Test large downloads in a real browser, especially Safari and Firefox. For the service
worker, keep authenticated API responses out of Cache Storage and validate shell asset types
before caching them. Attach `beforeinstallprompt` listeners before Vue mounts, invoke the prompt
from a user gesture, and provide manual installation instructions when the event is unavailable
on iOS. Use each repo's cache, registration, and dismissal policies.
