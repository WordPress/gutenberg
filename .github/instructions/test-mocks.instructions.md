---
applyTo: "**/test/**,**/*.test.*"
---

# Mocks in tests

Use a mock only when the real dependency cannot work in the test, or when the test must control what it returns. A mock replaces real behavior with what the author expects that behavior to be. If the test checks behavior that comes from a mock, it does not show that the real code works.

Good uses of a mock:

- Return a fixed response from `apiFetch`, so that the test does not need a server.
- Return `true` or `false` from a function in another module that has its own tests, to test each branch of the code that calls it. The test can trust that function and does not need to test it again.
- Use fake timers to control a delay or a debounce.
- Make a browser API return a specific value that the code under test reads, such as a `matchMedia` result. The shared jsdom setup in `test/unit/config/setup-globals.vitest.js` already provides some APIs that jsdom does not have.
- Spy on a dependency with `{ spy: true }` to check how the code calls it, while the real implementation still runs.

Bad uses of a mock:

- Replace a UI component that has real behavior, such as its markup, accessible name, focus handling, or the values it sends to callbacks, with a simpler version that the test then queries or interacts with. The test then checks the mock, not the component.
- Make a function return the value that the test then expects as the result, so that the code under test only passes it through.
- Mock a browser API to imitate how the browser behaves, such as layout, media queries or resizing, and then check the result.

When a change adds a mock like the bad examples, comment that the test must use the real dependency. If the test depends on how the browser behaves, it belongs in Browser Mode (a `*.browser.test.*` file).
