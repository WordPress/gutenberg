<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### Enhancements

-   Poll less often over HTTP on slow connections, using the connection type where the browser reports it and the response times of recent polls otherwise ([#88863](https://github.com/WordPress/gutenberg/pull/88863)).

### Bug Fixes

-   Resume HTTP polling after the user logs in again, instead of stopping sync until a page reload ([#88639](https://github.com/WordPress/gutenberg/pull/88639)).
-   Retry HTTP polling after a 403 with an HTML error page, instead of stopping sync until a page reload ([#88639](https://github.com/WordPress/gutenberg/pull/88639)).

## 3.4.0 (2026-12-16)

## 3.3.0 (2026-12-02)

### Enhancements

-   Add the `flushLocalUpdates` option for sync providers and the optional `supportsDeferredUpdates` result. A provider that applies local updates before each remote update lets the sync manager keep local updates off the typing hot path ([#86991](https://github.com/WordPress/gutenberg/pull/86991)).

### Bug Fixes

-   Stop writing a document-wide schema version each time an editor opens a synced entity or collection ([#87702](https://github.com/WordPress/gutenberg/pull/87702)).
-   Apply a deferred local update before a remote change that arrives first, so the update does not overwrite the remote change ([#86991](https://github.com/WordPress/gutenberg/pull/86991)).

## 3.2.0 (2026-11-18)

## 3.1.0 (2026-11-04)

## 3.0.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 2.0.0 (2026-10-07)

### Breaking Changes

-   Stop registering the package as a WordPress script. `@wordpress/sync` is now bundled into its consumers, so the `wp-sync` script handle and the `wp.sync` global are no longer exposed ([#81999](https://github.com/WordPress/gutenberg/pull/81999)).
-   Remove the `privateApis` export. `ConnectionErrorCode`, `createSyncManager`, `Delta`, `CRDT_DOC_META_PERSISTENCE_KEY`, `CRDT_RECORD_MAP_KEY`, `LOCAL_EDITOR_ORIGIN`, `LOCAL_UNDO_IGNORED_ORIGIN`, and `retrySyncConnection` are now regular exports, and the package no longer depends on `@wordpress/private-apis` ([#81999](https://github.com/WordPress/gutenberg/pull/81999)).

### Bug Fixes

-   The sync manager's undo manager no longer stands in for the editor's undo manager. It is the undo history of the loaded entities only: it reports each level Yjs opens through the new `onUndoLevelOpened` record handler (replacing `onUndoStackChange`), and `undo()` and `redo()` take the entity whose level to move and return whether a level was moved. Each entity has its own Yjs undo manager, which replaces the copied `YMultiDocUndoManager`. `stopCapturing()` and `clearRedo()` let the consumer keep its own history in step. The manager exposes `isLoaded()`, and its undo manager exists from creation instead of from the first load. Together with the `core-data` change, undo and redo keep working for entities collaboration does not sync ([#83888](https://github.com/WordPress/gutenberg/pull/83888)).

## 1.56.0 (2026-09-23)

### New Features

-   Pass the Yjs module to sync provider creators as the `Y` property of the provider creator options. Providers should use it instead of the `window.wp.sync.Y` global, which will be removed in a future release ([#82621](https://github.com/WordPress/gutenberg/pull/82621)).

## 1.55.0 (2026-09-10)

## 1.54.0 (2026-08-26)

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))
-   Provide the default HTTP polling provider only when the Real-Time Collaboration experiment sets `window.__experimentalEnableRealTimeCollaboration`, replacing the `window._wpCollaborationEnabled` option flag ([#80658](https://github.com/WordPress/gutenberg/pull/80658)).

## 1.53.0 (2026-08-12)

## 1.52.0 (2026-07-29)

## 1.51.0 (2026-07-14)

## 1.50.0 (2026-07-01)

## 1.49.0 (2026-06-24)

## 1.48.1 (2026-06-16)

## 1.48.0 (2026-06-10)

-   Prevent RTC polling interval filters from slowing active HTTP polling.

## 1.47.0 (2026-05-27)

## 1.46.0 (2026-05-14)

## 1.45.0 (2026-04-29)

## 1.44.0 (2026-04-15)

## 1.43.0 (2026-04-01)

## 1.42.0 (2026-03-18)

## 1.41.0 (2026-03-04)

## 1.40.0 (2026-02-18)

## 1.39.0 (2026-01-29)

## 1.38.0 (2026-01-16)

## 1.36.0 (2025-11-26)

## 1.35.0 (2025-11-12)

## 1.34.0 (2025-10-29)

## 1.33.0 (2025-10-17)

## 1.32.0 (2025-10-01)

## 1.31.0 (2025-09-17)

## 1.30.0 (2025-09-03)

## 1.29.0 (2025-08-20)

## 1.28.0 (2025-08-07)

## 1.27.0 (2025-07-23)

## 1.26.0 (2025-06-25)

## 1.25.0 (2025-06-04)

## 1.24.0 (2025-05-22)

## 1.23.0 (2025-05-07)

## 1.22.0 (2025-04-11)

## 1.21.0 (2025-03-27)

## 1.20.0 (2025-03-13)

## 1.19.0 (2025-02-28)

## 1.18.0 (2025-02-12)

## 1.17.0 (2025-01-29)

## 1.16.0 (2025-01-15)

## 1.15.0 (2025-01-02)

## 1.14.0 (2024-12-11)

## 1.13.0 (2024-11-27)

## 1.12.0 (2024-11-16)

## 1.11.0 (2024-10-30)

## 1.10.0 (2024-10-16)

## 1.9.0 (2024-10-03)

## 1.8.0 (2024-09-19)

## 1.7.0 (2024-09-05)

## 1.6.0 (2024-08-21)

## 1.5.0 (2024-08-07)

## 1.4.0 (2024-07-24)

## 1.3.0 (2024-07-10)

## 1.2.0 (2024-06-26)

## 1.1.0 (2024-06-15)

## 1.0.0 (2024-05-31)

### Breaking Changes

-   Increase the minimum required Node.js version to v18.12.0 matching long-term support releases ([#31270](https://github.com/WordPress/gutenberg/pull/61930)). Learn more about [Node.js releases](https://nodejs.org/en/about/previous-releases).

## 0.20.0 (2024-05-16)

## 0.19.0 (2024-05-02)

## 0.18.0 (2024-04-19)

## 0.17.0 (2024-04-03)

## 0.16.0 (2024-03-21)

## 0.15.0 (2024-03-06)

## 0.14.0 (2024-02-21)

## 0.13.0 (2024-02-09)

## 0.12.0 (2024-01-24)

## 0.11.0 (2024-01-10)

## 0.10.0 (2023-12-13)

## 0.9.0 (2023-11-29)

## 0.8.0 (2023-11-16)

## 0.7.0 (2023-11-02)

## 0.6.0 (2023-10-18)

## 0.5.0 (2023-10-05)

## 0.4.0 (2023-09-20)

## 0.3.0 (2023-08-31)

## 0.2.0 (2023-08-16)
