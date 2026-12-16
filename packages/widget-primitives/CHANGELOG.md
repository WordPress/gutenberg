<!-- Learn how to maintain this file at https://github.com/WordPress/gutenberg/tree/HEAD/packages#maintaining-changelogs. -->

## Unreleased

### New Features

-   Add `hideTitleFromVision` to widget types, and read it from a record's `hide_title_from_vision`, so a widget can hide its title from view while keeping it for assistive technology ([#88667](https://github.com/WordPress/gutenberg/pull/88667)).

## 0.14.0 (2026-12-16)

## 0.13.0 (2026-12-02)

### Internal

-   Update Storybook development dependencies to 10.6.8 ([#87255](https://github.com/WordPress/gutenberg/pull/87255)).
-   Update `vitest` development dependency to 5.1.1 ([#87254](https://github.com/WordPress/gutenberg/pull/87254)).

## 0.12.0 (2026-11-18)

### Internal

-   Update the Storybook development dependencies to 10.6.6 ([#86507](https://github.com/WordPress/gutenberg/pull/86507)).
-   Update the Vitest development dependency to 5.1.0 ([#86509](https://github.com/WordPress/gutenberg/pull/86509)).

## 0.11.0 (2026-11-04)

### New Features

-   `useWidgetIdentity()`: a mounted widget reads its type's translated `title` from context. `WidgetRender` provides it from the `widgetType` it already holds; absent a provider, the hook returns `{}` ([#85729](https://github.com/WordPress/gutenberg/pull/85729)).

### Enhancements

-   `WidgetModuleRecord.example`: a record carries the `example` `widget.json` declares, in the shape of the runtime field; `useWidgetTypes` reads it for a record without a metadata module, and when the module declares no `example` of its own ([#85240](https://github.com/WordPress/gutenberg/pull/85240)).

### Internal

-   Update the Vitest development dependency to 5.0.5 ([#86173](https://github.com/WordPress/gutenberg/pull/86173)).
-   Update Storybook development dependencies to 10.6.5 ([#86172](https://github.com/WordPress/gutenberg/pull/86172)).

## 0.10.0 (2026-10-20)

### Breaking Changes

-   Raise the minimum required Node.js version to `>=22.13.0`, for stable `require(esm)` support ([#84313](https://github.com/WordPress/gutenberg/pull/84313)).

## 0.9.0 (2026-10-07)

### New Features

-   `useWidgetActions( actions )`: a mounted widget declares actions for its host to place, fulfilled by an `href` or a runtime-only `callback`. Adds the `actions` host capability (`WidgetHostActions`) and the types `WidgetActionEnvelope`, `WidgetCallbackAction` and `WidgetRuntimeAction` ([#83877](https://github.com/WordPress/gutenberg/pull/83877)).

### Internal

-   Keep Vite from analyzing host-provided widget metadata URLs in `useWidgetTypes`. ([#83602](https://github.com/WordPress/gutenberg/pull/83602))

## 0.8.0 (2026-09-23)

### New Features

-   `HostLink`: an anchor that mounts the host router's link for a target
    `links.match` recognizes, and a plain anchor otherwise, including for a
    `download` or a `_blank` target. Composes through the `render` prop of a
    UI link ([#82952](https://github.com/WordPress/gutenberg/pull/82952)).
-   `WidgetModuleRecord.attributes`: a record carries the attribute schema
    `widget.json` declares, as `WidgetAttributeRecord[]`; `useWidgetTypes`
    merges it by `id` over the module's entries, the record winning a shared
    key and `isValid` merging rule by rule
    ([#82485](https://github.com/WordPress/gutenberg/pull/82485)).

### Documentation

-   Add a `WithHostLink` story: the same action declarations routed through
    `HostLink` against a demo router, with a toggle that removes the `links`
    capability ([#82952](https://github.com/WordPress/gutenberg/pull/82952)).

## 0.7.0 (2026-09-10)

### Documentation

-   `WidgetHostLinks.match`: the in-app route it returns carries the
    route's query when the href has one; docblock, README, Storybook page
    and seam diagram say so
    ([#82066](https://github.com/WordPress/gutenberg/pull/82066)).
-   `WidgetAction.download`: any value but `false` downloads; `true` or `''`
    keep the original filename
    ([#82073](https://github.com/WordPress/gutenberg/pull/82073)).

## 0.6.0 (2026-08-26)

### New Features

-   `WidgetHostProvider` / `useWidgetHost`: the seam through which a host
    provides capabilities to the widgets it renders, merged over the
    inherited value. First capability: `links`, in-app route recognition
    (`match`) plus the host router's link primitive
    ([#81740](https://github.com/WordPress/gutenberg/pull/81740)).
-   `WidgetRelevance` gains a `'medium'` tier between `'high'` and `'low'`,
    for persistent but compact visibility
    ([#81556](https://github.com/WordPress/gutenberg/pull/81556)).

### Enhancements

-   `useWidgetTypes` resolves a record without a metadata module from its
    own fields, so a widget declared entirely by its manifest needs no
    module stub; `apiVersion` defaults to `1` on both resolution paths
    ([#81738](https://github.com/WordPress/gutenberg/pull/81738)).
-   `useWidgetTypes` holds the icon slot with the stand-in while an action's
    icon reference resolves; an unresolvable reference clears it
    ([#81556](https://github.com/WordPress/gutenberg/pull/81556)).

### Documentation

-   Add a Widget host doc page: the capability seam and the `links`
    contract, with the consumption rules link actions follow
    ([#81740](https://github.com/WordPress/gutenberg/pull/81740)).

### Internal

-   Point tsconfig references at split dependencies' build projects. ([#81515](https://github.com/WordPress/gutenberg/pull/81515))
-   Split tsconfig into a build project and a default dev project so dev files are type checked without publishing their declarations. ([#81514](https://github.com/WordPress/gutenberg/pull/81514))

## 0.5.0 (2026-08-12)

### New Features

-   `WidgetAction` gains envelope fields: `icon`, a registered icon name
    resolved by `useWidgetTypes` into a renderable element, and `relevance`
    (`'high' | 'low'`) ([#81275](https://github.com/WordPress/gutenberg/pull/81275)).
-   Widgets can reference their icon declaratively: `WidgetModuleRecord`
    carries a registered icon name and `useWidgetTypes` resolves it through
    the application-registered resolver (`registerIconResolver`), so
    `WidgetType.icon` always reaches hosts renderable
    ([#80969](https://github.com/WordPress/gutenberg/pull/80969)).

### Enhancements

-   Name the two forms of an action icon: `WidgetActionRecord` carries the
    registered icon name on the wire, and `WidgetAction.icon` narrows to the
    rendered element hosts receive ([#81381](https://github.com/WordPress/gutenberg/pull/81381)).

### Documentation

-   Simplify the actions doc: the accepted `href` forms in one statement and
    an absolute-URL download example ([#81272](https://github.com/WordPress/gutenberg/pull/81272)).
-   Add an Icons doc page and a `WithIconReference` story ([#80969](https://github.com/WordPress/gutenberg/pull/80969)).
-   Describe actions as verbs ([#80974](https://github.com/WordPress/gutenberg/pull/80974)).

### Internal

-   Remove obsolete dependency grouping comments as part of the repository-wide separator-free import migration. ([#81248](https://github.com/WordPress/gutenberg/pull/81248))

## 0.4.0 (2026-07-29)

### New Features

-   `WidgetTypeMetadata`: add optional `actions`, a declarative list of
    user-triggerable links a widget exposes ([#80363](https://github.com/WordPress/gutenberg/pull/80363)).

### Enhancements

-   Ship the package as a WordPress script module
    (`wpScriptModuleExports`) ([#80149](https://github.com/WordPress/gutenberg/pull/80149)).

### Documentation

-   Prefer widget-local files over `data:` URLs for action downloads ([#80510](https://github.com/WordPress/gutenberg/pull/80510)).
-   Add an Actions doc page and a `WithActions` story, and cover `actions`
    in the widget anatomy doc ([#80363](https://github.com/WordPress/gutenberg/pull/80363)).
-   Spell out the accepted field-type name syntax: lowercase kebab-case
    segments, with at most one namespace level ([#80208](https://github.com/WordPress/gutenberg/pull/80208)).

### Internal

-   Add an integration test covering named field-type resolution in
    `useWidgetTypes` ([#80208](https://github.com/WordPress/gutenberg/pull/80208)).

## 0.3.0 (2026-07-14)

### New Features

-   `WidgetAttributeField< Item >`: authoring helper narrowing a DataViews
    `Field.id` to the widget's attribute keys.
-   Field type registry: `registerFieldType` names a reusable field type,
    plain (`location`) or namespaced (`acme/rating`); `useWidgetTypes`
    resolves attributes referencing registered names into plain DataViews
    `Field` props ([#80148](https://github.com/WordPress/gutenberg/pull/80148)).

### Enhancements

-   Widen React peer dependency ranges to `^18 || ^19` to support both React 18 and React 19 environments ([#80024](https://github.com/WordPress/gutenberg/pull/80024)).
-   `WidgetAttributeField`: add optional `relevance` hint (`'high' | 'low'`)
    marking attributes a host may promote to a prominent surface.
-   `WidgetModuleRecord`: add optional `category`, overlaid onto the
    metadata module's value.
-   `WidgetModuleRecord`: add optional `title`, `description`, and
    `keywords`, overlaid onto the metadata module's values. Lets a host
    supply metadata translated server-side.
-   `WidgetTypeMetadata`: add optional `help`, a declarative contextual
    note (`content` plus optional `links`) for compact surfaces such as
    tooltips. Also carried by `WidgetModuleRecord`, overlaid onto the
    metadata module's value.

### Documentation

-   Add a widget anatomy doc and lighten the widget system doc.
-   Document the `relevance` hint and `help` note across anatomy, authoring,
    and architecture docs; add an attribute-relevance diagram.
-   Add a `WithRelevance` Storybook story for attribute relevance hints.
-   Add a Field Types doc, its pipeline diagram, and a `WithFieldType`
    story ([#80148](https://github.com/WordPress/gutenberg/pull/80148)).

## 0.2.0 (2026-07-01)

## 0.1.0 (2026-06-24)

### New Features

-   Initial experimental release.
-   `<WidgetRender>`: host entry point that resolves a widget's render
    module and mounts it with the `attributes` / `setAttributes` render
    contract.
-   `useWidgetTypes( records )`: data-source-agnostic discovery hook that
    resolves widget types from host-supplied `WidgetModuleRecord[]`.
-   Contract types: `WidgetType`, `WidgetName`, `WidgetIcon`,
    `WidgetRenderProps`, `ResolveWidgetModule`, `WidgetModuleRecord`.
