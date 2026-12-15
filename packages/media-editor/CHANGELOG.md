<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   The package is now a WordPress script, `wp-media-editor`, with a stylesheet of the same handle, so pages outside the block editor can load the media editor on its own ([#88142](https://github.com/WordPress/gutenberg/pull/88142)).
-   `initializeMediaEditorModal()` mounts the media editor modal, and a snackbar list for its notices, on a page without a React tree of its own, such as a wp-admin screen ([#88142](https://github.com/WordPress/gutenberg/pull/88142)).

### Enhancements

-   `MediaEditor.MoreMenu`: Add `aria-haspopup="dialog"` to the menu items of actions that open a modal (`RenderModal`) ([#87870](https://github.com/WordPress/gutenberg/pull/87870)).
-   `openMediaEditorModal` accepts a `defaultPanel`, the sidebar panel the modal opens on ([#88142](https://github.com/WordPress/gutenberg/pull/88142)).
-   `MediaEditorModal` loads the attachment fields and form registered on the server itself when the host passes none ([#88142](https://github.com/WordPress/gutenberg/pull/88142)).

## 0.24.0 (2026-12-02)

### Enhancements

-   `MediaEditor` builds its sidebar tabs from mounted `MediaEditorPanel` components and mounts plugins registered with `registerPlugin` in the `media-editor` scope inside the editor's session provider. Core's Crop and Details are two such panels. A panel's content renders in the panel's own React tree, a panel that throws keeps the failure inside its tab, and common mistakes warn in development ([#84664](https://github.com/WordPress/gutenberg/pull/84664)).

### Bug Fixes

-   `MediaEditor`: Ignore keyboard shortcuts and Escape-to-close handling during IME composition ([#87354](https://github.com/WordPress/gutenberg/pull/87354)).
-   Expose readable text for shortcut keycaps, including arrow groups and the Plus and Minus zoom keys ([#85490](https://github.com/WordPress/gutenberg/pull/85490)).

### Internal

-   Add `@wordpress/plugins`, `@wordpress/react-inert-value` and `@wordpress/warning` as dependencies ([#84664](https://github.com/WordPress/gutenberg/pull/84664)).

## 0.23.0 (2026-11-18)

### Enhancements

-   `MediaEditor.MoreMenu` takes `actions` and `item` props, and lists the actions eligible for the item, such as "Permanently delete". It now also shows for media other than images when it has actions ([#86349](https://github.com/WordPress/gutenberg/pull/86349)).
-   Show the shape of each aspect ratio in the aspect ratio dropdown of the crop panel and in the aspect ratio menu used on narrow screens ([#86348](https://github.com/WordPress/gutenberg/pull/86348)).
-   `MediaPreview` shows media without a preview, such as a zip file, with its filename, file type and size, and Download and Copy URL buttons. Its empty and error states also use `EmptyState` from `@wordpress/ui` ([#86490](https://github.com/WordPress/gutenberg/pull/86490)).

### Bug Fixes

-   Keyboard shortcuts modal: Show key combinations left to right on right-to-left pages ([#86606](https://github.com/WordPress/gutenberg/pull/86606)).
-   Keep the fine-rotation ruler's ticks and labels visible when the browser forces dark colors ([#86402](https://github.com/WordPress/gutenberg/pull/86402)).

### Internal

-   Update the Storybook development dependencies to 10.6.6 ([#86507](https://github.com/WordPress/gutenberg/pull/86507)).
-   Use the image cropper from the new `@wordpress/image-editor` package ([#86223](https://github.com/WordPress/gutenberg/pull/86223)).

## 0.22.0 (2026-11-04)

### Enhancements

-   Use the design system focus ring for the rotation ruler ([#85535](https://github.com/WordPress/gutenberg/pull/85535)).
-   Animate the details/crop sidebar when it opens or closes beside the canvas ([#85889](https://github.com/WordPress/gutenberg/pull/85889)).
-   `MediaPreview` shows an inline preview of PDF files when the browser has a built-in PDF viewer, and falls back to the file info otherwise ([#86002](https://github.com/WordPress/gutenberg/pull/86002)).
-   Add an `onEditOriginal` prop to `MediaEditor`. When set, the history menu reads "Edit original" and hands the original's id to the caller instead of loading it into the cropper, so a frame can open it on its own ([#86281](https://github.com/WordPress/gutenberg/pull/86281)).

### Bug Fixes

-   Keep the rotation ruler's center marker visible in forced colors mode ([#85546](https://github.com/WordPress/gutenberg/pull/85546)).

## 0.21.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

### Enhancements

-   `MediaEditorProvider` accepts a `settings.form` to lay out the fields with, which `MediaForm` uses when it gets no `form` prop. `MediaEditor` and the private `MediaEditorModal` pass a `form` prop through to it ([#84700](https://github.com/WordPress/gutenberg/pull/84700)).
-   Lay out the default form of `MediaForm` in a fixed order of the core attachment fields, so it no longer depends on the order the fields are passed in. Other fields are no longer part of the default form: pass a `form` to show them ([#84700](https://github.com/WordPress/gutenberg/pull/84700)).
-   Migrate crop and story selectors to `@wordpress/ui` `SelectControl` ([#84345](https://github.com/WordPress/gutenberg/pull/84345)).

### Internal

-   Publish only runtime files, dropping `tsconfig.json`, `tsconfig.build.json`, `tsconfig.build.tsbuildinfo`, `global.d.ts` and the test and story files from the package ([#84164](https://github.com/WordPress/gutenberg/pull/84164)).

## 0.20.0 (2026-10-07)

### Enhancements

-   Restore an image's original attachment and editable details from the media editor's More options menu ([#81805](https://github.com/WordPress/gutenberg/pull/81805)).
-   Allow consumers to restore their own state with snackbar Undo after saving an image edit ([#81805](https://github.com/WordPress/gutenberg/pull/81805)).

### Bug Fixes

-   Stop a pan drag started just after a wheel zoom from recording one undo entry per frame. The drag now ends the pending wheel gesture instead of letting its debounce timer close the drag's gesture mid-drag ([#83558](https://github.com/WordPress/gutenberg/pull/83558)).
-   Keep the editor open with an error notice when saving attachment details fails ([#83560](https://github.com/WordPress/gutenberg/pull/83560)).
-   Stop the crop's source-pixel snap from recording its own undo entry. A handle crop that magnified the image past 1:1 added an undo step that changed nothing visible, and redoing back onto that crop cleared the rest of the redo history ([#83571](https://github.com/WordPress/gutenberg/pull/83571)).
-   Declare `react-dom` and `@types/react-dom` as peer dependencies, forwarding the peers of `@wordpress/element`, so strict package managers such as Yarn PnP can resolve them ([#83765](https://github.com/WordPress/gutenberg/pull/83765)).

### Internal

-   Show the selected crop aspect ratio in a menu in the compact image controls ([#82968](https://github.com/WordPress/gutenberg/pull/82968)).

## 0.19.0 (2026-09-23)

### Bug Fixes

-   Stop mirroring the crop canvas in RTL. The camera and the resize maths address it in physical pixels, so a mirrored sheet left the handle drawn at the top right resizing the left edge, and pinned the image to the stage edge instead of centring it ([#83304](https://github.com/WordPress/gutenberg/pull/83304)).
-   `RotationRuler`: keep the numerals reading left to right in RTL, matching a strip that already keeps negative degrees on the left ([#83304](https://github.com/WordPress/gutenberg/pull/83304)).

## 0.18.0 (2026-09-10)

### Internal

-   Remove unused dependency `@wordpress/date` ([#82103](https://github.com/WordPress/gutenberg/pull/82103)).
-   Remove tsconfig project references to packages that are not dependencies ([#82106](https://github.com/WordPress/gutenberg/pull/82106)).

## 0.17.0 (2026-08-26)

### Enhancements

-   `MediaEditor`: replace `ComplementaryArea` and `InterfaceSkeleton` with a layout the media editor owns, and widen the settings panel so its controls and fields are not so cramped ([#81840](https://github.com/WordPress/gutenberg/pull/81840)).
-   `MediaEditor.ImageControls` is removed, and `renderFrame` drops `hasCanvas`. Both were added in the same unreleased cycle: the transform controls belong to the Crop panel, and `HistoryActions` already renders nothing when a panel covers the canvas, so a frame gating on it repeated that check from the outside. The `scope` prop is removed too: it named an `@wordpress/interface` scope that persisted the panel's open state, which went with `ComplementaryArea` ([#81840](https://github.com/WordPress/gutenberg/pull/81840)).
-   Expose the header, history (reset/undo/redo), save (cancel/save) and image control clusters as `MediaEditor` sub-components, so each frame imports and arranges them to suit its own chrome. `renderFrame` now passes data only: `footerActions` is gone, `footerLayout` is now `layout`, and `isImage` is new. `showCloseButton` moves from `MediaEditor` to `MediaEditor.HeaderActions` ([#81563](https://github.com/WordPress/gutenberg/pull/81563)).

### Bug Fixes

-   `MediaEditor`: make the Details fields reachable below the `small` breakpoint. `ComplementaryArea` closed the sidebar on small viewports and offered no way to re-open it, so the fields could not be edited on a phone at all ([#81840](https://github.com/WordPress/gutenberg/pull/81840)).
-   Keep the Details sidebar from clipping focus outlines, with balanced horizontal padding ([#81703](https://github.com/WordPress/gutenberg/pull/81703)).
-   Keep initial focus on the modal dialog frame instead of moving it to the crop area once the image loads ([#81541](https://github.com/WordPress/gutenberg/pull/81541)).

### Internal

-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 0.16.0 (2026-08-12)

## 0.15.0 (2026-07-29)

## 0.14.0 (2026-07-14)

### Enhancements

-   Use the emphasis font-weight token for UI emphasis ([#80093](https://github.com/WordPress/gutenberg/pull/80093)).
-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).

-   `useAriaAnnouncer`: Update to use `speak` for screen reader announcements instead of an inline `aria-live` region. ([#79600](https://github.com/WordPress/gutenberg/pull/79600))

## 0.13.0 (2026-07-01)

## 0.12.0 (2026-06-24)

## 0.11.1 (2026-06-16)

## 0.11.0 (2026-06-10)

### Bug Fixes

-   Media Editor: Stop the details/crop sidebar overflowing the modal between the small and medium breakpoints.
-   Media Editor: Remove the lag when toggling the details/crop sidebar open or closed.

### Code Quality

-   Add missing `@types/react` dependency. [#78882](https://github.com/WordPress/gutenberg/pull/78882).
