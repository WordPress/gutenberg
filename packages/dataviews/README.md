# The `@wordpress/dataviews` package

This package offers three React components and a few utilities to work with a list of data:

-   `DataViews`: to render the dataset using different types of layouts (table, grid, list) and interaction capabilities (search, filters, sorting, etc.).
-   `DataViewsPicker`: to render the dataset optimized for selection or picking of items.
-   `DataForm`: to edit the items of the dataset.

## Installation

Install the module

```bash
npm install @wordpress/dataviews --save
```

## Setup

This package requires CSS from this package and from multiple dependency packages.

### Within WordPress

To ensure proper load order, add the `wp-components` stylesheet as a dependency of your plugin's stylesheet. See [wp_enqueue_style documentation](https://developer.wordpress.org/reference/functions/wp_enqueue_style/#parameters) for how to specify dependencies.

### Outside WordPress

Install and load these stylesheets in your application:

```bash
npm install @wordpress/dataviews @wordpress/theme @wordpress/components
```

```js
import '@wordpress/theme/design-tokens.css';
import '@wordpress/components/build-style/style.css';
import '@wordpress/dataviews/build-style/style.css';
```

RTL versions of the stylesheets are available in the same paths, but with `-rtl` appended to the filename (`style-rtl.css`). The design tokens stylesheet is universal and does not have a separate RTL version.

## `DataViews`

<div class="callout callout-info">At <a href="https://wordpress.github.io/gutenberg/">WordPress Gutenberg's Storybook</a> there's an <a href="https://wordpress.github.io/gutenberg/?path=/docs/dataviews-dataviews--docs">example implementation of the Dataviews component</a>.</div>

### Usage

The `DataViews` component receives data and some other configuration to render the dataset. It'll call the `onChangeView` callback every time the user has interacted with the dataset in some way (sorted, filtered, changed layout, etc.):

![DataViews flow](https://developer.wordpress.org/files/2024/09/368600071-20aa078f-7c3d-406d-8dd0-8b764addd22a.png 'DataViews flow')

<div class="callout callout-info">If you're trying to use the DataViews component in a WordPress plugin or theme and you are building your scripts using the `@wordpress/scripts` package, you need to import the components from `@wordpress/dataviews/wp` instead of `@wordpress/dataviews`.</div>

Example:

```jsx
import { DataViews } from '@wordpress/dataviews';

const Example = () => {
	const onChangeView = () => {
		/* React to user changes. */
	};

	return (
		<DataViews
			data={ data }
			fields={ fields }
			view={ view }
			onChangeView={ onChangeView }
			defaultLayouts={ defaultLayouts }
			actions={ actions }
			paginationInfo={ paginationInfo }
		/>
	);
};
```

### Properties

#### `data`: `Object[]`

A one-dimensional array of objects.

Example:

```js
const data = [
	{
		id: 1,
		title: 'Title',
		author: 'Admin',
		date: '2012-04-23T18:25:43.511Z',
	},
	{
		/* ... */
	},
];
```

The data can come from anywhere, from a static JSON file to a dynamic source like a HTTP Request. It's the consumer's responsibility to query the data source appropriately and update the dataset based on the user's choices for sorting, filtering, etc.

Each record should have an `id` that identifies them uniquely. If they don't, the consumer should provide the `getItemId` property to `DataViews`: a function that returns an unique identifier for the record.

#### `getItemId`: `function`

A function that receives an item and returns a unique identifier for it.

It's optional. The field will get a default implementation by `DataViews` that returns the value of the `item[ id ]`.

Example:

```js
// Custom getItemId function.
{
	getItemId={ ( item ) => item.name ?? item.id }
}
```

#### `getItemLevel`: `function`

A function that receives an item and returns its level in the hierarchy. It's optional. When `view.showLevels` is true, DataViews uses it to indent table rows. If you also pass `getItemParentId`, DataViews uses `getItemLevel` only in grouped views.

Example:

```js
// Example implementation
{
	getItemLevel={ ( item ) => item.level }
}
```

#### `getItemParentId`: `function`

A function that receives an item and returns its parent's id, or `null` or `undefined` for a top-level item. When `view.showLevels` is true and the view is not grouped, the table puts each loaded item after its parent and indents it by its depth. An item whose parent is not loaded shows as a top-level item. DataViews does not fetch missing items.

Example:

```js
{
	getItemParentId={ ( item ) => item.parentId }
}
```

#### `getItemHasChildren`: `function`

A function that receives an item and returns whether it has children, or `undefined` when that is not known yet. Rows that can have children get a button that expands or collapses them. The buttons need an ungrouped table with `view.showLevels` set to true, plus `getItemParentId`, `expandedItemIds` and `onChangeExpandedItemIds`.

#### `expandedItemIds`: `string[]`

The ids of the expanded items in a hierarchical table. DataViews does not store them in `view`. Collapsing an item only hides its loaded descendants. They stay selected, and the Select all checkbox in the header still selects them.

#### `onChangeExpandedItemIds`: `function`

A function that DataViews calls with the new list of expanded ids when someone expands or collapses a row, or uses Expand all or Collapse all in the header.

#### `hierarchyPagination`: `Object`

Loads each level of a hierarchical table in batches, with the consumer in control. It needs an ungrouped table with `view.showLevels` set to true, plus `getItemParentId`, `getItemHasChildren`, `expandedItemIds` and `onChangeExpandedItemIds`.

-   `getPaginationInfo( parentId )` returns `{ hasMore, remainingItems?, isLoading?, error? }` for the direct children of a parent. `parentId` is `null` for the top level. `remainingItems` is the number of items at that level that are not loaded yet, not the size of the next batch. When you pass it, the button reads "Show N more" instead of "Load more". `error` must be a message ready to show to the user.
-   `onLoadMore( parentId )`: DataViews calls it when someone presses a Load more or Retry button.

DataViews draws these buttons but does not fetch, merge or deduplicate items. The consumer passes every loaded item in `data`, and handles cancelled requests and stale responses. It applies while `view.infiniteScrollEnabled` is off, and then replaces page numbers and the items-per-page control. It does not change the saved `view`.

To show search results as a flat list, pass a view with `showLevels: false` and only the matching items. To show the ancestors of each match, use a field with a custom renderer as the `descriptionField`. The consumer supplies those ancestor paths, because DataViews does not fetch missing ancestors. The Hierarchical Levels story shows this without the WordPress REST API.

#### `fields`: `Object[]`

The fields describe the visible items for each record in the dataset and how they behave (how to sort them, display them, etc.). See "Fields API" for a description of every property.

Example:

```js
const STATUSES = [
	{ value: 'draft', label: __( 'Draft' ) },
	{ value: 'future', label: __( 'Scheduled' ) },
	{ value: 'pending', label: __( 'Pending Review' ) },
	{ value: 'private', label: __( 'Private' ) },
	{ value: 'publish', label: __( 'Published' ) },
	{ value: 'trash', label: __( 'Trash' ) },
];
const AUTHORS = [
	{ value: 1, label: 'Admin' },
	{ value: 2, label: 'User' },
];

const fields = [
	{
		id: 'title',
		type: 'text',
		label: 'Title',
		enableHiding: false,
	},
	{
		id: 'date',
		type: 'date',
		label: 'Date',
	},
	{
		id: 'author',
		type: 'integer',
		label: 'Author',
		render: ( { item } ) => {
			return AUTHORS.find( ( { value } ) => value === item.author )?.label ??
			item.author,
		},
		elements: AUTHORS,
		filterBy: {
			operators: [ 'is', 'isNot' ],
		},
		enableSorting: false,
	},
	{
		id: 'status',
		type: 'text',
		label: 'Status',
		getValue: ( { item } ) =>
			STATUSES.find( ( { value } ) => value === item.status )?.label ??
			item.status,
		elements: STATUSES,
		filterBy: {
			operators: [ 'isAny' ],
		},
		enableSorting: false,
	},
];
```

#### `view`: `Object`

The view object configures how the dataset is visible to the user.

Example:

```js
const view = {
	type: 'table',
	search: '',
	filters: [
		{ field: 'author', operator: 'is', value: 2 },
		{ field: 'status', operator: 'isAny', value: [ 'publish', 'draft' ] },
	],
	page: 1,
	perPage: 5,
	sort: {
		field: 'date',
		direction: 'desc',
	},
	titleField: 'title',
	fields: [ 'author', 'status' ],
	layout: {},
};
```

Properties:

-   `type`: view type, one of `table`, `grid`, `list`, `activity`, `pickerTable`, `pickerGrid`, `pickerActivity`. See "Layout types".
-   `search`: the text search applied to the dataset.
-   `filters`: the filters applied to the dataset. Each item describes:
    -   `field`: which field this filter is bound to.
    -   `operator`: which type of filter it is. See "Operator types".
    -   `value`: the actual value selected by the user.
    -   `isLocked`: whether the filter is locked (cannot be edited by the user).
-   `perPage`: number of records to show per page.
-   `page`: the page that is visible.
-   `startPosition`: the first item to load when infinite scroll is enabled. Used instead of `page`.
-   `sort`:
    -   `field`: the field used for sorting the dataset.
    -   `direction`: the direction to use for sorting, one of `asc` or `desc`.
-   `titleField`: The id of the field representing the title of the record.
-   `mediaField`: The id of the field representing the media of the record.
-   `descriptionField`: The id of the field representing the description of the record.
-   `showTitle`: Whether the title should be shown in the UI. `true` by default.
-   `showMedia`: Whether the media should be shown in the UI. `true` by default.
-   `showDescription`: Whether the description should be shown in the UI. `true` by default.
-   `showLevels`: Whether to display the hierarchical levels for the data. `false` by default. See the related `getItemParentId` and `getItemLevel` DataViews props.
-   `groupBy`:

    -   `field`: the field used for grouping the dataset.
    -   `direction`: the direction to use for sorting the groups, one of `asc` or `desc`. Default `asc`.
    -   `showLabel`: whether to show the field label in the group header. `true` by default.

-   `infiniteScrollEnabled`: whether infinite scroll is enabled. `false` by default.
-   `fields`: a list of remaining field `id` that are visible in the UI and the specific order in which they are displayed.
-   `layout`: config that is specific to a particular layout type.

##### Properties of `layout`

| Props / Layout | `table` | `pickerTable` | `grid` | `pickerGrid` | `list` | `activity` |
| -------------- | ------- | ------------- | ------ | ------------ | ------ | ---------- |
| `density`      | ✓       | ✓             | ✓      | ✓            | ✓      | ✓          |
| `enableMoving` | ✓       | ✓             |        |              |        |            |
| `styles`       | ✓       | ✓             |        |              |        |            |
| `badgeFields`  |         |               | ✓      | ✓            |        |            |
| `previewSize`  |         |               | ✓      | ✓            |        |            |
| `aspectRatio`  | ✓       |               | ✓      |              |        |            |
| `mediaFit`     |         |               | ✓      | ✓            |        |            |

`table` and `pickerTable` layouts:

-   `density`: one of `comfortable`, `balanced`, or `compact`. Configures the size and spacing of the layout.
-   `enableMoving`: whether the table columns should display moving controls.
-   `styles`: additional `width`, `maxWidth`, `minWidth`, `align` styles for the columns listed in `fields`, keyed by field id. The `align` property accepts `'start'`, `'center'`, or `'end'`. Neither layout applies these styles to the primary column (the one that renders `titleField`, `mediaField`, and `descriptionField`). In the `table` layout, that column is the flexible one: the table sizes every other column to fit its content and gives the primary column whatever width is left, so a `width` or `maxWidth` set on it would not be honored by the browser's table layout, and long titles are truncated instead. When the `table` view has no primary column, the last column in `fields` takes the leftover width in the same way. The `pickerTable` layout lets the browser share the width among all columns, but it does not apply the styles to the primary column either.
-   `aspectRatio` (`table` only): one of the preset ratios `'1/1'`, `'4/3'`, `'3/4'`, `'3/2'`, `'2/3'`, `'16/9'`, or `'9/16'`, applied to the primary column's media preview. Defaults to `'1/1'`.

**For column alignment (`align` property), follow these guidelines:**
Right-align (`'end'`) whenever the cell value is fundamentally quantitative—numbers, decimals, currency, percentages—so that digits and decimal points line up, aiding comparison and calculation. Otherwise, default to left-alignment (`'start'`) for all other types (text, codes, labels, dates).

`grid` and `pickerGrid` layout:

-   `badgeFields`: a list of field's `id` to render without label and styled as badges.
-   `density`: one of `comfortable`, `balanced`, or `compact`. Configures the gap between items in the grid.
-   `previewSize`: a `number` representing the size of the preview.
-   `aspectRatio` (`grid` only): one of the preset ratios `'1/1'`, `'4/3'`, `'3/4'`, `'3/2'`, `'2/3'`, `'16/9'`, or `'9/16'`, applied uniformly to every item preview, keeping rows aligned. Defaults to `'1/1'`.
-   `mediaFit`: how the media field fills the preview box, either `'cover'` (crop it to fill) or `'contain'` (fit the whole media inside, letterboxing it so its own aspect ratio stays visible). The box keeps the shape set by `aspectRatio` either way, so rows stay aligned, and takes a neutral background under `'contain'` so a letterboxed preview still reads as a single item. Defaults to `'cover'`. To let users switch this themselves, pass `config={ { mediaFitControl: true } }` to `DataViews` or `DataViewsPicker`, which adds an "Original aspect ratio" toggle to the view options.

`list` layout:

-   `density`: one of `comfortable`, `balanced`, or `compact`. Configures the size and spacing of the layout.

`activity` layout:

-   `density`: one of `comfortable`, `balanced`, or `compact`. Configures the size and spacing of the layout.

#### `onChangeView`: `function`

Callback executed when the view has changed. It receives the new view object as a parameter.

The view is a representation of the visible state of the dataset: what type of layout is used to display it (table, grid, etc.), how the dataset is filtered, and how it is sorted or paginated. The consumer is responsible for using the view config to query the data provider and ensure the user decisions (sort, pagination, filters, etc.) are respected.

The following example shows how a view object is used to query the WordPress REST API via the entities abstraction. The same can be done with any other data provider.

```js
function MyCustomPageTable() {
	const [ view, setView ] = useState( {
		type: 'table',
		perPage: 5,
		page: 1,
		sort: {
			field: 'date',
			direction: 'desc',
		},
		search: '',
		filters: [
			{ field: 'author', operator: 'is', value: 2 },
			{
				field: 'status',
				operator: 'isAny',
				value: [ 'publish', 'draft' ],
			},
		],
		titleField: 'title',
		fields: [ 'author', 'status' ],
		layout: {},
	} );

	const queryArgs = useMemo( () => {
		const filters = {};
		view.filters.forEach( ( filter ) => {
			if ( filter.field === 'status' && filter.operator === 'isAny' ) {
				filters.status = filter.value;
			}
			if ( filter.field === 'author' && filter.operator === 'is' ) {
				filters.author = filter.value;
			}
		} );
		return {
			per_page: view.perPage,
			page: view.page,
			_embed: 'author',
			order: view.sort?.direction,
			orderby: view.sort?.field,
			search: view.search,
			...filters,
		};
	}, [ view ] );

	const { records } = useEntityRecords( 'postType', 'page', queryArgs );

	return (
		<DataViews
			data={ records }
			view={ view }
			onChangeView={ setView }
			// ...
		/>
	);
}
```

#### `actions`: `Object[]`

A list of actions that can be performed on the dataset. See "Actions API" for more details.

Example:

```js
const actions = [
	{
		id: 'view',
		label: 'View',
		isPrimary: true,
		icon: <Icon icon={ view } />,
		isEligible: ( item ) => item.status === 'published',
		callback: ( items ) => {
			console.log( 'Viewing item:', items[ 0 ] );
		},
	},
	{
		id: 'edit',
		label: 'Edit',
		icon: <Icon icon={ edit } />,
		supportsBulk: true,
		callback: ( items ) => {
			console.log( 'Editing items:', items );
		},
	},
	{
		id: 'delete',
		label: 'Delete',
		supportsBulk: true,
		RenderModal: ( { items, closeModal, onActionPerformed } ) => (
			<div>
				<p>Are you sure you want to delete { items.length } item(s)?</p>
				<Button
					variant="primary"
					onClick={ () => {
						console.log( 'Deleting items:', items );
						onActionPerformed();
						closeModal();
					} }
				>
					Confirm Delete
				</Button>
			</div>
		),
	},
];
```

#### `paginationInfo`: `Object`

-   `totalItems`: the total number of items in the datasets.
-   `totalPages`: the total number of pages, taking into account the total items in the dataset and the number of items per page provided by the user.

#### `search`: `boolean`

Whether the search input is enabled. `true` by default.

#### `searchLabel`: `string`

What text to show in the search input. "Search" by default.

#### `isLoading`: `boolean`

Whether the data is loading. `false` by default.

#### `defaultLayouts`: `Object`

This property limits the available layout and provides layout information about active view types. If empty, this enables all layout types (see "Layout Types") with empty layout data.

For example, this is how you'd enable only the table and grid layout type and set whether those layouts show media by default:

```js
const defaultLayouts = {
	table: {
		showMedia: false,
	},
	grid: {
		showMedia: true,
	},
};
```

The `defaultLayouts` property should be an object that includes properties named `table`, `grid`, `list`, `activity`, `pickerTable`, `pickerGrid`, and `pickerActivity`. These properties are applied to the view object each time the user switches to the corresponding layout.

#### `selection`: `string[]`

The list of selected items' ids.

If `selection` and `onChangeSelection` are provided, the `DataViews` component behaves like a controlled component. Otherwise, it behaves like an uncontrolled component.

Note: `DataViews` still requires at least one bulk action to make items selectable.

#### `onChangeSelection`: `function`

Callback that signals the user selected one of more items. It receives the list of selected items' IDs as a parameter.

If `selection` and `onChangeSelection` are provided, the `DataViews` component behaves like a controlled component. Otherwise, it behaves like an uncontrolled component.

Note: `DataViews` still requires at least one bulk action to make items selectable.

#### `isItemClickable`: `function`

A function that determines if a media field or a primary field is clickable. It receives an item as an argument and returns a boolean value indicating whether the item can be clicked.

Note that layouts may still decide not to render clickable primary and media fields. For example, the `list` layout has a different interaction model and doesn't enable this feature.

#### `onClickItem`: `function`

A function that is called when an item is clicked. It receives the item as a parameter.

#### `renderItemLink`: `React.ComponentType`

A render function used to render clickable items.

It can render regular links, but also allows integration with routing libraries (like TanStack Router or React Router).

The component receives the following props:

-   `item`: The data item that was clicked
-   Additional standard HTML anchor props (className, style, etc.)

```jsx
// Then use it in DataViews
<DataViews
	// ...other props
	renderItemLink={ ( { item, ...props } ) => (
		<Link to={ `/sites/${ item.slug }` } preload="intent" { ...props } />
	) }
/>
```

#### `header`: React component

React component to be rendered next to the view config button.

#### `config`: { perPageSizes: number[], mediaFitControl?: boolean }

Optional. Pass an object with a list of `perPageSizes` to control the available item counts per page (defaults to `[10, 20, 50, 100]`). `perPageSizes` needs to have a minimum of 2 items and a maximum of 6, otherwise the UI component won't be displayed.

Set `mediaFitControl` to `true` to add an "Original aspect ratio" toggle to the view options of grid layouts, letting users switch item previews between cropped (`cover`) and fitted (`contain`). See the `mediaFit` layout property. It is off by default, since cropping to a uniform shape suits datasets whose previews are already consistent. The control is also hidden when the view renders no media field.

#### `empty`: React node

An element to display when the `data` prop is empty. Defaults to `<p>No results</p>`.

#### `onReset`: `( () => void ) | false`

Callback function to reset the view to its default state, or `false` to indicate the view is not modified.

-   Type: `function` or `false`
-   Optional

This prop controls the "Reset view" button in the view configuration dropdown:

-   When `undefined` (not provided): No reset functionality is shown. Use this when view persistence is not supported.
-   When `false`: The "Reset view" button is shown but disabled. Use this when view persistence is supported but the current view matches the default (not modified).
-   When a function: The "Reset view" button is shown and enabled. A blue dot indicator appears on the view options button to signal that the view has been modified. The function is called when the user clicks the reset button.

Example:

```jsx
const { view, setView, isModified, resetToDefault } = useView( 'my-view-key' );

<DataViews
	data={ data }
	view={ view }
	onChangeView={ setView }
	onReset={ isModified ? resetToDefault : false }
	// ...other props
/>
```

### Styling

These are the CSS Custom Properties that can be used to tweak the appearance of the component:

`--wp-dataviews-color-background`: sets the background color.

Focus rings and other design system colors are generated for the default background, and can lose contrast against a different one. To change the background, prefer wrapping `DataViews` in a [`ThemeProvider`](https://github.com/WordPress/gutenberg/tree/HEAD/packages/theme#theme-provider) from `@wordpress/theme` with your color as `color.background` (a fully opaque hex, `rgb()`/`rgba()` or named color), and leave this property unset: `DataViews` then uses the surfaces the provider generates, and the provider adjusts the focus ring color to target at least 3:1 contrast against them. If you set this property instead, check that the focus ring color, `--wpds-color-stroke-focus`, has at least 3:1 contrast against your background.

### Composition modes

The `DataViews` component supports two composition modes:

-   **Controlled**: This is the default usage mode. `DataViews` renders a full layout out-of-the-box — including search, filters, view switcher, layout grid or table, actions, and pagination. It’s the simplest way to get started and requires minimal setup.

-   **Free composition**: This mode gives developers full control over the layout. You can compose your own UI using internal components — placing them exactly where they’re needed in your interface. This is useful for more advanced or custom layouts, while still relying on the same shared context for user interactions.

The component automatically detects the mode based on the `children` prop. If no `children` are passed, `DataViews` renders its internal layout (controlled mode). If `children` are provided, the component switches to free composition mode, skipping the default layout entirely.

In both modes, user interactions update the same `view` object and share the same behavior. Free composition components rely on context state and don’t require additional props to work, making them safe to use without extra boilerplate.

### Free composition

When you pass the `children` prop to the `DataViews` component, it enters free composition mode. In this mode, `DataViews` no longer renders its built-in layout — instead, it acts as a wrapper that provides access to internal state and shared behavior through context.

This allows you to build your own layout from scratch using the subcomponents exposed by `DataViews`. Each subcomponent automatically connects to the shared context, so you don't need to wire props manually. You can arrange these components however you want and combine them with your own custom elements.

This pattern enables full layout flexibility while keeping the data logic centralized.

The following components are available directly under `DataViews`:

-   `DataViews.Search`
-   `DataViews.FiltersToggle`
-   `DataViews.FiltersToggled`
-   `DataViews.Filters`
-   `DataViews.Layout`
-   `DataViews.LayoutSwitcher`
-   `DataViews.Pagination`
-   `DataViews.BulkActionToolbar` (deprecated)
-   `DataViews.ViewConfig`

Bulk actions are now rendered within the built-in table and grid layouts ([#82730](https://github.com/WordPress/gutenberg/pull/82730)). `DataViews.BulkActionToolbar` remains available for compatibility but renders nothing, so you can remove it from custom compositions.

#### example

```jsx
import DataViews from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';

const CustomLayout = () => {
	// Declare data, fields, etc.

	return (
		<DataViews
			data={ data }
			fields={ fields }
			view={ view }
			onChangeView={ onChangeView }
			paginationInfo={ paginationInfo }
			defaultLayouts={ { table: {} } }
		>
			<h1>{ __( 'Free composition' ) }</h1>
			<DataViews.Search />
			<DataViews.FiltersToggle />
			<DataViews.FiltersToggled />
			<DataViews.Layout />
			<DataViews.Pagination />
		</DataViews>
	);
};
```

> You can render only the pieces you need, rearrange them freely, or combine them with custom components.

### Accessibility considerations

All `DataViews` subcomponents are designed with accessibility in mind — including keyboard interactions, focus management, and semantic roles. Components like `Search`, `Pagination`, `FiltersToggle`, and `FiltersToggled` already handle these responsibilities internally and can be safely used in custom layouts.

When using free composition, developers are responsible for the outer structure of the layout.

Developers don't need to worry about the internal accessibility logic for individual features. The core behaviors — like search semantics, filter toggles, or pagination focus — are encapsulated.

`FiltersToggle` controls the visibility of the filters panel, and `Filters` renders the actual filters inside it. They work together and should always be used as a pair. While their internal behavior is accessible by default, how they’re positioned and grouped in custom layouts may affect the overall experience — especially for assistive technologies. Extra care is recommended.

## `DataViewsPicker`

<div class="callout callout-info">At <a href="https://wordpress.github.io/gutenberg/">WordPress Gutenberg's Storybook</a> there's an <a href="https://wordpress.github.io/gutenberg/?path=/docs/dataviews-dataviewspicker--docs">example implementation of the DataviewsPicker component</a>.</div>

### Usage

The `DataViewsPicker` component is very similar to the regular `DataViews` component, but is optimized for selection or picking of items.

The component behaves differently to a regular `DataViews` component in the following ways:

-   The items in the view are rendered using the `listbox` and `option` aria roles.
-   Holding the `ctrl` or `cmd` key isn't required for multi-selection of items. The entire item can be clicked to select or deselect it.
-   Individual items do not display any actions. All actions appear in the footer as text buttons.
-   Selection is maintained across multiple pages when the component is paginated.

There are also a few differences in the implementation:

-   Only the `pickerGrid`, `pickerTable`, and `pickerActivity` layout types are supported for `DataViewsPicker`. These layouts are similar to the regular `grid`, `table`, and `activity` layouts respectively.
-   The picker component is used as a 'controlled' component, so `selection` and `onChangeSelection` should be provided as props. This is so that implementers can access the full range of selected items across pages.
-   An optional `itemListLabel` prop can be supplied to the `DataViewsPicker` component. This is added as an `aria-label` to the `listbox` element, and should be supplied if there's no heading element associated with the `DataViewsPicker` UI.
-   The `isItemClickable`, `renderItemLink` and `onClickItem` prop are unsupported for `DataViewsPicker`.
-   To implement a multi-selection picker, ensure all actions are declared with `supportsBulk: true`. For single selection use `supportsBulk: false`. When a mixture of bulk and non-bulk actions are provided, the component falls back to single selection.
-   Only the `callback` style of action is supported. `RenderModal` is unsupported.
-   An action's `isEligible` callback disables its footer button when no selected item is eligible, and the callback receives only the eligible items.
-   The `isPrimary` option for an action is used to render a `primary` variant of `Button` that can be used as a main call to action.

Example:

```jsx
const Example = () => {
	// When using DataViewsPicker, `selection` should be managed so that the component is 'controlled'.
	const [ selection, setSelection ] = useState( [] );

	// Both actions have `supportsBulk: true`, so the `DataViewsPicker` will allow multi-selection.
	const actions = [
		{
			id: 'confirm',
			label: 'Confirm',
			isPrimary: true,
			supportsBulk: true,
			callback() {
				window.alert( selection.join( ', ' ) );
			},
		},
		{
			id: 'cancel',
			label: 'Cancel',
			supportsBulk: true,
			callback() {
				setSelection( [] );
			},
		},
	];

	return (
		<DataViewsPicker
			actions={ actions }
			data={ data }
			fields={ fields }
			view={ view }
			onChangeView={ onChangeView }
			defaultLayouts={ defaultLayouts }
			paginationInfo={ paginationInfo }
			selection={ selection }
			onChangeSelection={ setSelection }
		/>
	);
};
```

### Properties

The `DataViewsPicker` component accepts most of the same properties as `DataViews`, with some key differences noted below.

#### `data`: `Object[]`

Same as `DataViews`. A one-dimensional array of objects.

#### `fields`: `Object[]`

Same as `DataViews`. The fields describe the visible items for each record in the dataset. See "Fields API" for a description of every property.

#### `view`: `Object`

Same as `DataViews`. The view object configures how the dataset is visible to the user. Note that only the `pickerGrid`, `pickerTable`, and `pickerActivity` layout types are supported.

#### `onChangeView`: `function`

Same as `DataViews`. Callback executed when the view has changed.

#### `actions`: `Object[]`

A list of actions that can be performed on the dataset. See "Actions API" for more details.

**Important differences from `DataViews`:**

-   Only `callback` style actions are supported. `RenderModal` is unsupported.
-   An action's `isEligible` callback disables its footer button when no selected item is eligible; the callback receives only the eligible items.
-   The `isPrimary` option is used to render a `primary` variant of `Button`.
-   To implement multi-selection, ensure all actions have `supportsBulk: true`. For single selection use `supportsBulk: false`.

#### `paginationInfo`: `Object`

Same as `DataViews`. Contains `totalItems` and `totalPages` properties.

#### `search`: `boolean`

Same as `DataViews`. Whether the search input is enabled. `true` by default.

#### `searchLabel`: `string`

Same as `DataViews`. What text to show in the search input. "Search" by default.

#### `isLoading`: `boolean`

Same as `DataViews`. Whether the data is loading. `false` by default.

#### `defaultLayouts`: `Record< string, view >`

Limits the available layouts. Only `pickerGrid`, `pickerTable`, and `pickerActivity` are supported for `DataViewsPicker`.

Example:

```js
const defaultLayouts = {
	pickerGrid: {
		showTitle: false,
	},
	pickerTable: {},
};
```

#### `selection`: `string[]`

**Required** for `DataViewsPicker`. The list of selected items' ids.

Unlike `DataViews`, the picker component must be used as a controlled component, so this prop is required along with `onChangeSelection`.

#### `onChangeSelection`: `function`

**Required** for `DataViewsPicker`. Callback that signals the user selected one or more items. It receives the list of selected items' IDs as a parameter.

#### `getItemId`: `function`

Same as `DataViews`. A function that receives an item and returns a unique identifier for it. Optional, defaults to returning `item.id`.

#### `itemListLabel`: `string`

Optional. An accessible label for the list of items. This is added as an `aria-label` to the `listbox` element, and should be supplied if there's no heading element associated with the `DataViewsPicker` UI.

Example:

```js
{
	itemListLabel: 'Select a page';
}
```

#### `config`: { perPageSizes: number[], mediaFitControl?: boolean }

Same as `DataViews`. Optional. Pass an object with a list of `perPageSizes` to control the available item counts per page, and `mediaFitControl` to offer the "Original aspect ratio" toggle in the view options of grid layouts.

#### `empty`: React node

Same as `DataViews`. An element to display when the `data` prop is empty.

#### `children`: React node

Optional. Custom UI to render instead of the default picker layout. When provided, you can use the same subcomponents as `DataViews` for free composition, plus the picker's own `DataViewsPicker.Footer`, `DataViewsPicker.BulkActionToolbar`, `DataViewsPicker.Actions`, `DataViewsPicker.PageSelect` and `DataViewsPicker.PageNavigation`, the page select and the previous/next buttons on their own. `DataViewsPicker.Footer` and `DataViewsPicker.Pagination` render their children in place of their default contents, so a picker can compose its footer from the parts it has room for:

```jsx
<DataViewsPicker.Footer>
	<DataViewsPicker.Pagination>
		<DataViewsPicker.PageSelect />
	</DataViewsPicker.Pagination>
	<DataViewsPicker.Actions />
</DataViewsPicker.Footer>
```

Placing a composed footer is the consumer's business, so each of those parts takes a `className` too, as `DataViews.Layout` does, and a footer can be laid out from the consumer's own stylesheet without wrapping its parts in extra elements.

**Unsupported properties:**

The following `DataViews` properties are **not supported** by `DataViewsPicker`:

-   `isItemClickable`
-   `renderItemLink`
-   `onClickItem`
-   `getItemLevel`
-   `getItemParentId`
-   `getItemHasChildren`
-   `expandedItemIds`
-   `onChangeExpandedItemIds`
-   `hierarchyPagination`
-   `header`

## `DataForm`

<div class="callout callout-info">At <a href="https://wordpress.github.io/gutenberg/">WordPress Gutenberg's Storybook</a> there's and <a href="https://wordpress.github.io/gutenberg/?path=/docs/dataviews-dataform--docs">example implementation of the DataForm component</a>.</div>

### Usage

```jsx
const Example = () => {
	// Declare data, fields, etc.

	return (
		<DataForm
			data={ data }
			fields={ fields }
			form={ form }
			onChange={ onChange }
		/>
	);
};
```

### Properties

#### `data`: `Object`

A single item to be edited.

It can be thought of as a single record coming from the `data` property of `DataViews` — though it doesn't need to be. It can be totally separated or a mix of records if your app supports bulk editing.

#### `fields`: `Object[]`

The fields describe which parts of the data are visible and how they behave (how to edit them, validate them, etc.). See "Fields API" for a description of every property.

Example:

```js
const fields = [
	{
		id: 'title',
		type: 'text',
		label: 'Title',
	},
	{
		id: 'date',
		type: 'datetime',
		label: 'Date',
	},
	{
		id: 'author',
		type: 'text',
		label: 'Author',
		elements: [
			{ value: 1, label: 'Admin' },
			{ value: 2, label: 'User' },
		],
	},
];
```

#### `form`: `Object`

-   `layout`: an object describing the layout used to render the top-level fields present in `fields`. See `layout` prop in "Form Field API".
-   `fields`: a list of fields ids that should be rendered. Field ids can also be defined as an object and allow you to define a `layout`, `labelPosition` or `children` if displaying combined fields. See "Form Field API" for a description of every property.

Example:

```js
const form = {
	layout: {
		type: 'panel',
		labelPosition: 'side',
	},
	fields: [
		'title',
		'data',
		{
			id: 'status',
			label: 'Status & Visibility',
			children: [ 'status', 'password' ],
		},
		{
			id: 'featured_media',
			layout: 'regular',
		},
	],
};
```

#### `onChange`: `function`

Callback function that receives an object with the edits done by the user.

Example:

```js
const data = {
	id: 1,
	title: 'Title',
	author: 'Admin',
	date: '2012-04-23T18:25:43.511Z',
};

const onChange = ( edits ) => {
	/*
	 * edits will contain user edits.
	 * For example, if the user edited the title
	 * edits will be:
	 *
	 * {
	 *   title: 'New title'
	 * }
	 *
	 */
};

return (
	<DataForm
		data={ data }
		fields={ fields }
		form={ form }
		onChange={ onChange }
	/>
);
```

### validity

Object that determines the validation status of each field. There's a `useFormValidity` hook that can be used to create the validity object — see the utility below. This section documents the `validity` object in case you want to create it via other means.

The top-level props of the `validity` object are the field IDs. Fields declare their validity status for each of the validation rules supported: `required`, `elements`, `pattern`, `minLength`, `maxLength`, `min`, `max`, `custom`. If a rule is valid, it should not be present in the object; if a field is valid for all the rules, it should not be present in the object either.

A field's validity can also contain a `children` property (`Record<string, FieldValidity>`) for nested field validity when using combined fields.

For example:

```json
{
	"title": {
		"required": {
			"type": "invalid"
		}
	},
	"author": {
		"elements": {
			"type": "invalid",
			"message": "Value must be one of the elements."
		}
	},
	"slug": {
		"pattern": {
			"type": "invalid",
			"message": "Must match the required pattern."
		}
	},
	"description": {
		"minLength": {
			"type": "invalid",
			"message": "Must be at least 10 characters."
		},
		"maxLength": {
			"type": "invalid",
			"message": "Must be at most 200 characters."
		}
	},
	"price": {
		"min": {
			"type": "invalid",
			"message": "Must be at least 0."
		},
		"max": {
			"type": "invalid",
			"message": "Must be at most 9999."
		}
	},
	"publisher": {
		"custom": {
			"type": "validating",
			"message": "Validating..."
		}
	},
	"isbn": {
		"custom": {
			"type": "valid",
			"message": "Valid."
		}
	}
}
```

Each rule, can have a `type` and a `message`.

The `message` is the text to be displayed in the UI controls. The message for the `required` rule is optional, and the built-in browser message will be used if not provided.

The `type` can be:

-   `validating`: when the value is being validated (e.g., custom async rule)
-   `invalid`: when the value is invalid according to the rule
-   `valid`: when the value _became_ valid after having been invalid (e.g., custom async rule)

Note the `valid` status. This is useful for displaying a "Valid." message when the field transitions from invalid to valid. The `useFormValidity` hook implements this only for the custom async validation.

## Utilities

### `filterSortAndPaginate`

Utility to apply the view config (filters, search, sorting, and pagination) to a dataset client-side.

Parameters:

-   `data`: the dataset, as described in the "data" property of DataViews.
-   `view`: the view config, as described in the "view" property of DataViews.
-   `fields`: the fields config, as described in the "fields" property of DataViews.

Returns an object containing:

-   `data`: the new dataset, with the view config applied.
-   `paginationInfo`: object containing the following properties:
    -   `totalItems`: total number of items for the current view config.
    -   `totalPages`: total number of pages for the current view config.

### `useFormValidity`

Hook to determine the form validation status.

Parameters:

-   `item`: the item being edited.
-   `fields`: the fields config, as described in the "fields" property of DataViews.
-   `form`: the form config, as described in the "form" property of DataViews.

Returns an object containing:

-   `isValid`: a boolean indicating if the form is valid.
-   `validity`: an object containing the errors. Each property is a field ID, containing a description of each error type. See `validity` prop for more info. For example:

```js
{
	fieldId: {
		required: {
			type: 'invalid',
			message: 'Required.' // Optional
		},
		elements: {
			type: 'invalid',
			message: 'Value must be one of the elements.' // Optional
		},
		pattern: {
			type: 'invalid',
			message: 'Must match the required pattern.'
		},
		minLength: {
			type: 'invalid',
			message: 'Must be at least 10 characters.'
		},
		maxLength: {
			type: 'invalid',
			message: 'Must be at most 200 characters.'
		},
		min: {
			type: 'invalid',
			message: 'Must be at least 0.'
		},
		max: {
			type: 'invalid',
			message: 'Must be at most 9999.'
		},
		custom: {
			type: 'validating',
			message: 'Validating...'
		}
	}
}
```

## Actions API

### `id`

The unique identifier of the action.

-   Type: `string`
-   Required
-   Example: `move-to-trash`

### `label`

The user facing description of the action.

Provide a translated label without an ellipsis. DataViews adds a translated ellipsis when an action with `RenderModal` is displayed in a menu. Buttons and default modal headings use the label without this added punctuation. Callback actions use the label unchanged in menus.

For compatibility, DataViews recognizes common trailing ellipses in existing labels: `…`, `⋯`, and runs of three or more periods, ideographic full stops, or fullwidth full stops, including repeated ellipses and surrounding whitespace. It preserves these labels in menus without adding another ellipsis and removes the recognized suffix from buttons. This is a best-effort fallback, not a complete parser for every language. Migrate existing labels to text without an ellipsis rather than relying on this detection. Default modal headings still use the supplied label unchanged.

-   Type: `string | function`
-   Required
-   Example:

```js
{
	label: 'Trash'
}
```

or

```js
{
	label: ( items ) => ( items.length > 1 ? 'Delete items' : 'Delete item' );
}
```

### `isPrimary`

Whether the action should be displayed inline (primary) or only displayed in the "More actions" menu (secondary).

-   Type: `boolean`
-   Optional

### `icon`

Icon to show for primary actions.

-   Type: SVG element
-   Required for primary actions, optional for secondary actions.

### `isEligible`

Function that determines whether the action can be performed for a given record.

-   Type: `function`
-   Optional. If not present, action is considered eligible for all items.
-   Example:

```js
{
	isEligible: ( item ) => item.status === 'published';
}
```

### `supportsBulk`

Whether the action can operate over multiple items at once.

-   Type: `boolean`
-   Optional
-   Default: `false`

### `disabled`

Whether the action is disabled.

-   Type: `boolean`
-   Optional
-   Default: `false`

### `context`

The context the action is limited to: `list` for the lists of items. Without it, the action shows everywhere. DataViews does not filter the actions by context: the consumer does, before passing them.

-   Type: `string`
-   Optional
-   One of: `list`

### `callback`

Function that performs the required action.

-   Type: `function`
-   Either `callback` or `RenderModal` must be provided. If `RenderModal` is provided, `callback` will be ignored
-   Example:

```js
{
	callback: ( items, { registry, onActionPerformed } ) => {
		// Perform action.
		onActionPerformed?.( items );
	};
}
```

### `RenderModal`

Component to render UI in a modal for the action.

-   Type: `ReactElement`
-   Either `callback` or `RenderModal` must be provided. If `RenderModal` is provided, `callback` will be ignored.
-   Example:

```jsx
{
	RenderModal: ( { items, closeModal, onActionPerformed } ) => {
		const onSubmit = ( event ) => {
			event.preventDefault();
			// Perform action.
			closeModal?.();
			onActionPerformed?.( items );
		};
		return (
			<form onSubmit={ onSubmit }>
				<p>Modal UI</p>
				<Stack direction="row">
					<Button variant="tertiary" onClick={ closeModal }>
						Cancel
					</Button>
					<Button variant="primary" type="submit">
						Submit
					</Button>
				</Stack>
			</form>
		);
	};
}
```

### `hideModalHeader`

Controls visibility of the modal's header when using `RenderModal`.

-   Type: `boolean`
-   Optional
-   When false and using `RenderModal`, the action's label is used in modal header

### `modalHeader`

The header text to show in the modal.

-   Type: `string | (items: Item[]) => string`
-   Optional
-   If a function is provided, it receives the selected items as an argument and should return the header text

### `modalSize`

Specifies the size of the modal window when displaying action content using `RenderModal`.

-   Type: `string`
-   Optional
-   Default: `'medium'`
-   One of: `'small'`, `'medium'`, `'large'`, `'fill'`

Example:

```js
{
	modalSize: 'large';
}
```

### `modalFocusOnMount`

Specifies the focus on mount property of the modal.

-   Type: `boolean` | `string`
-   Optional
-   Default: `true`
-   One of: `true` | `false` | `'firstElement'` | `'firstContentElement'`

Example:

```js
{
	modalFocusOnMount: 'firstContentElement';
}
```

## Fields API

### `id`

The unique identifier of the field.

-   Type: `string`.
-   Required.

Example:

```js
{
	id: 'title',
}
```

### `type`

Field type. One of `text`, `integer`, `number`, `datetime`, `date`, `time`, `media`, `boolean`, `email`, `password`, `telephone`, `color`, `url`, `array`.

-   Type: `string`.
-   Optional.
-   By declaring a type, the field gets a default implementation for all the necessary functions (sorting, render, editing, etc.).

Example:

```js
{
	id: 'title',
	type: 'text',
}
```

### `label`

The field's name. This will be used across the UI.

-   Type: `string`.
-   Optional.
-   Defaults to the `id` value.

Example:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
}
```

### `header`

React element used by some layouts (table, grid) to display the field name — useful to add icons, etc.

-   Type: `string` | React element.
-   Optional.
-   Defaults to the `label` value.

Example:

```js
{
	id: 'title',
	type: 'text',
	header: (
		<Stack direction="row" gap="xs" justify="start">
			<Icon icon={ icon } />
			<span>Title</span>
		</Stack>
	),
}
```

### `description`

A string describing the field's purpose or usage. Used to provide context in Edit mode, etc.

-   Type: `string`.
-   Optional.

### `placeholder`

A string used as a placeholder in Edit mode, etc.

-   Type: `string`.
-   Optional.

### `getValue` and `setValue`

These functions control how field values are read from and written to your data structure.

Both functions are optional and automatically generated from the field's `id` when not provided. The `id` is treated as a dot-notation path (e.g., `"user.profile.name"` accesses `item.user.profile.name`).

#### `getValue`

Function that extracts the field value from an item. This value is used to sort, filter, and display the field.

-   Type: `function`.
-   Optional.
-   Args:
    -   `item`: the data item to be processed.
-   Returns the field's value.

#### `setValue`

Function that creates a partial item object with updated field values. This is used by DataForm for editing operations and determines the structure of data passed to the `onChange` callback.

-   Type: `function`.
-   Optional.
-   Args:
    -   `item`: the current item being edited.
    -   `value`: the new value to be set for the field.
-   Returns a partial item object with the changes to be applied.

#### Simple field access

For basic field access, you only need to specify the field `id`. Both `getValue` and `setValue` are automatically generated:

```js
// Data structure
const item = {
	title: 'Hello World',
	author: 'John Doe'
};

// Field definition
{
	id: 'title',
	type: 'text',
	label: 'Title'
	// getValue: automatically becomes ( { item } ) => item.title
	// setValue: automatically becomes ( { value } ) => ( { title: value } )
}
```

#### Nested data access

Use dot notation in the field `id` to access nested properties:

```js
// Data structure
const item = {
	user: {
		profile: {
			name: 'John Doe',
			email: 'john@example.com'
		}
	}
};

// Field definition - using dot notation (automatic)
{
	id: 'user.profile.name',
	type: 'text',
	label: 'User Name'
	// getValue: automatically becomes ( { item } ) => item.user.profile.name
	// setValue: automatically becomes ( { value } ) => ( { user: { profile: { name: value } } } )
}

// Alternative - using simple ID with custom functions
{
	id: 'userName',
	type: 'text',
	label: 'User Name',
	getValue: ( { item } ) => item.user.profile.name,
	setValue: ( { value } ) => ( {
		user: {
			profile: { name: value }
		}
	} )
}
```

#### Custom data transformation

Provide custom `getValue` and `setValue` functions when you need to transform data between the storage format and display format:

```js
// Data structure
const item = {
	user: {
		preferences: {
			notifications: true
		}
	}
};

// Field definition - transform boolean to string options
{
	id: 'notifications',
	type: 'boolean',
	label: 'Notifications',
	Edit: 'radio',
	elements: [
		{ label: 'Enabled', value: 'enabled' },
		{ label: 'Disabled', value: 'disabled' }
	],
	getValue: ( { item } ) =>
		item.user.preferences.notifications === true ? 'enabled' : 'disabled',
	setValue: ( { value } ) => ( {
		user: {
			preferences: { notifications: value === 'enabled' }
		}
	} )
}
```

### `getValueFormatted`

Function that formats the field value for display by computing it from the field's `format` configuration. The formatted value is used for consistent value presentation across different contexts. For example, by the default `render` implementation provided by the field types and by the filter components that display values.

-   Type: `function`.
-   Optional.
-   Each field `type` provides a default implementation that formats values appropriately (e.g., considers weekStartsOn for date, thousand separators for number, etc.).
-   Args:
    -   `item`: the data item containing the value.
    -   `field`: the normalized field configuration.
-   Returns the formatted value for display (typically a string).

Example of some custom `getValueFormatted` functions:

```js
// Format a number as currency
{
	id: 'price',
	type: 'number',
	label: 'Price',
	getValueFormatted: ( { item, field } ) => {
		const value = field.getValue( { item } );
		if ( value === null || value === undefined ) {
			return '';
		}

		return `$${ value.toFixed( field.format.decimals ) }`;
	}
}
```

```js
// Format a date with custom logic
{
	id: 'publishDate',
	type: 'date',
	label: 'Published',
	getValueFormatted: ( { item, field } ) => {
		const value = field.getValue( { item } );
		if ( ! value ) {
			return 'Not published';
		}

		const date = new Date( value );
		const now = new Date();
		const diffDays = Math.floor( ( now - date ) / ( 1000 * 60 * 60 * 24 ) );
		if ( diffDays === 0 ) {
			return 'Today';
		}
		if ( diffDays === 1 ) {
			return 'Yesterday';
		}
		return `${ diffDays } days ago`;
	}
}
```

### `render`

React component that renders the field.

-   Type: React component.
-   Optional.
-   The field `type` provides a default render that uses `getValueFormatted` for value display and `elements` for label lookup (if provided).
-   In the `table` layout, the default render wraps a long value and clamps it to three lines, with a "Show more" button that shows the rest in place. A custom `render` replaces the default one, so it decides how its value fits in the column.
-   Props
    -   `item` value to be processed.
    -   `field` the own field config. Useful to access `getValue`, `elements`, etc.
    -   `config` object containing configuration options for the field. It's optional. So far, the only object property available is `sizes`: in fields that are set to be the media field, layouts can pass down the expected size reserved for them so that the field can react accordingly.
-   Returns a React element that represents the field's value.

Example of a custom render function:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	render: ( { item, field, config } ) => {
		/* React element to be displayed. */
	};
}
```

### `Edit`

React component that renders the control to edit the field.

-   Type: `string` | `object` | React component.
-   Optional.
-   The field `type` provides a default implementation.

Fields that provide a `type` will have a default Edit control:

```js
{
	id: 'categories',
	type: 'text',
	label: 'Categories',
}
```

Field authors can override the default Edit control by providing a string that maps to one of the bundled UI controls: `array`, `checkbox`, `color`, `date`, `datetime`, `email`, `integer`, `number`, `password`, `radio`, `select`, `telephone`, `text`, `textarea`, `time`, `toggle`, `toggleGroup`, or `url`.

```js
{
	id: 'categories',
	type: 'text',
	label: 'Categories',
	Edit: 'radio',
}
```

Additionally, some of the bundled Edit controls are configurable via a config object:

-   `textarea` configuration:

```js
{
	id: 'description',
	type: 'text',
	label: 'Description',
	Edit: {
		control: 'textarea',
		rows: 5
	}
}
```

-   `text` configuration:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	Edit: {
		control: 'text',
		prefix: ReactComponent,
		prefixPadding: 'minimal',
		suffix: 'USD',
	}
}
```

`prefix` and `suffix` are a string or a React component, rendered inside the input's prefix and suffix slots, which handle padding and vertical alignment, so a component should contain only the content. `prefixPadding` and `suffixPadding` are `default` (the default) or `minimal`; use `minimal` when the slot contains an icon or a button.

-   `datetime` configuration:

```js
{
	id: 'date',
	type: 'datetime',
	label: 'Date',
	Edit: {
		control: 'datetime',
		compact: true
	}
}
```

Finally, the field author can always provide its own custom `Edit` control. It receives the following props:

-   `data`: the item to be processed
-   `field`: the field definition
-   `onChange`: the callback with the updates
-   `hideLabelFromVision`: boolean representing if the label should be hidden
-   `markWhenOptional`: boolean indicating whether to label the control as "optional" when the field is not required, instead of showing "required"
-   `operator`: the currently selected filter operator for this field. Used by DataViews filters to determine which control to render based on the operator type
-   `validity`: object representing the validity of the field's value (see validity section)
-   `config`: object representing extra config for the component:
    -   `prefix`: a string or a React component to be rendered as a prefix
    -   `prefixPadding`: the padding of the prefix slot, `default` (the default) or `minimal` (text control)
    -   `suffix`: a string or a React component to be rendered as a suffix
    -   `suffixPadding`: the padding of the suffix slot, `default` (the default) or `minimal` (text control)
    -   `rows`: the number of rows to display (e.g., in the text area component)
    -   `compact`: whether to render a compact version without the calendar widget (datetime control)

```js
{
	id: 'time',
	type: 'datetime',
	label: 'Time of day',
	Edit: ( {
		data,
		field,
		onChange,
		hideLabelFromVision,
		validity,
		config,
	} ) => {
		const value = field.getValue( { item: data } );

		return (
			<CustomTimePicker
				value={ value }
				onChange={ onChange }
				hideLabelFromVision
			/>
		);
	};
}
```

### `readOnly`

Boolean indicating that the field doesn't have an Edit  be rendered as read-only in Edit contexts. Read-only fields use the `render` function instead of their `Edit` component to display their value (e.g., in DataForm). This is different from disabled fields (see `isDisabled`) that still render their Edit component but are situationally disabled.

-   Type: `boolean`.
-   Optional.
-   Defaults to `false`.

### `isDisabled`

Whether the field should be disabled in Edit contexts (e.g., DataForm). Unlike read-only fields (see `readOnly`), disabled fields have an Edit component, but the control is situationally disabled.

-   Type: `boolean` or `function`.
-   Optional.
-   Args
    -   `item`: the data to be processed
    -   `field`: the field definition
-   Returns a `boolean` indicating if the field should be disabled (`true`) or not (`false`).

This can be useful to disable fields based on the state of other fields. For example, a `password` field can be disabled depending on the value of the `status` field:

```js
{
 id: 'status',
 type: 'text',
 label: 'Status',
 elements: [
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
 ],
},
{
 id: 'password',
 type: 'password',
 label: 'Password',
 isDisabled: ( { item } ) => item.status === 'private',
},
```

### `sort`

Function to sort the records.

-   Type: `function`.
-   Optional.

When the field declares a type, it gets a default sort function:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
}
```

The default sorting can be overridden by providing a custom sort function. It takes the following arguments:

-   `a`: the value of the field (as returned by `getValue`) for the first item to compare
-   `b`: the value of the field (as returned by `getValue`) for the second item to compare
-   `direction`: either `asc` (ascending) or `desc` (descending)

It should return a number where:

-   a negative value indicates that `a` should come before `b`
-   a positive value indicates that `a` should come after `b`
-   0 indicates that `a` and `b` are considered equal

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	sort: ( a, b, direction ) => {
		return direction === 'asc'
			? a.localeCompare( b )
			: b.localeCompare( a );
	};
}
```

### `isValid`

Object that contains the validation rules for the field. If a rule is not met, the control will be marked as invalid and a message will be displayed.

-   `required`: boolean indicating whether the field is required or not. Disabled by default.
-   `elements`: boolean restricting selection to the provided list of elements only. Enabled by default. The `array` Edit control uses it to restrict the input values.
-   `pattern`: a regex pattern string that the field value must match.
-   `minLength`: minimum string length for the field value.
-   `maxLength`: maximum string length for the field value.
-   `min`: minimum numeric value for the field.
-   `max`: maximum numeric value for the field.
-   `custom`: a function that validates a field's value. If the value is invalid, the function should return a string explaining why the value is invalid. Otherwise, the function must return null.

Fields that define a type come with default validation for the type. For example, the `integer` type ensures that the value is a valid integer:

```js
{
	id: 'itemsSold',
	type: 'integer',
	label: 'Items sold',
}
```

The validation rules can be overridden by the field author. For example, to set the field as required, or to provide a custom validation so that only even numbers are valid:

```js
{
	id: 'itemsSold',
	type: 'integer',
	label: 'Items sold',
	isValid: {
		required: true,
		custom: ( item: Item, field: NormalizedField<Item> ) => {
			if ( field.getValue({ item }) % 2 !== 0 ) {
				return 'Integer must be an even number.';
			}

			return null;
		}
	}
}
```

Fields that define their own Edit component have access to the validation rules via the `field.isValid` object:

```js
{
	id: 'itemsSold',
	type: 'integer',
	label: 'Items sold',
	Edit: ( { field } ) => {
		return <input required={ !! field.isValid.required } />;
	};
}
```

### `isVisible`

Function that indicates if the field should be visible.

-   Type: `function`.
-   Optional.
-   Args
    -   `item`: the data to be processed
-   Returns a `boolean` indicating if the field should be visible (`true`) or not (`false`).

A field hidden through `isVisible` is not validated: its validation rules are skipped while it is hidden and re-applied when it becomes visible again.

This can be useful to hide fields based on the state of other fields. For example, a `staticHomepage` field can be hidden depending on the value of the `homepageDisplay` field:

```js
{
	id: 'homepageDisplay',
	type: 'text',
	label: 'Homepage display',
	elements: [
		{ value: 'latest', label: 'Latest post' },
		{ value: 'static', label: 'Static page' },
	],
},
{
	id: 'staticHomepage',
	type: 'text',
	label: 'Static homepage',
	elements: [
		{ value: 'welcome', label: 'Welcome to my website' },
		{ value: 'about', label: 'About' },
	],
	isVisible: ( item ) => item.homepageDisplay === 'static',
},
```

### `enableSorting`

Boolean indicating if the field is sortable.

-   Type: `boolean`.
-   Optional.
-   Defaults to `true`.

Example to disable sorting by a field:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	enableSorting: false,
}
```

### `enableHiding`

Boolean indicating if the field can be hidden.

-   Type: `boolean`.
-   Optional.
-   Defaults to `true`.

Example to disable hiding of a field:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	enableHiding: false,
}
```

### `enableGlobalSearch`

Boolean indicating if the field is searchable.

-   Type: `boolean`.
-   Optional.
-   Defaults to `false`.

Example to enable global search for a field:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	enableGlobalSearch: true,
}
```

### `elements`

List of valid values for a field. If provided, the field's filter will use these as predefined options to chose from.

-   Type: `array` of objects.
-   Optional.
-   Each object can have the following properties:
    -   `value`: the value to match against the field's value. (Required)
    -   `label`: the name to display to users. (Required)
    -   `description`: optional, a longer description of the item.

Example:

```js
{
	id: 'selectedProduct',
	type: 'integer',
	label: 'Selected product',
	elements: [
		{ value: '1', label: 'Product A' },
		{ value: '2', label: 'Product B' },
		{ value: '3', label: 'Product C' },
		{ value: '4', label: 'Product D' },
	]
}
```

### `getElements`

Async function that fetches elements only when they are needed, enabling lazy loading. It returns a promise that resolves to an array of elements.

Note this function may be called many times in the lifetime of the DataViews/DataForm component. For example, if elements are used in the `render` method of a field, it'll trigger as many times as records displayed in the page. It's the consumer responsibility to cache the results to avoid unnecessary costly operations (network requests, etc.).

```js
{
	id: 'selectedProduct',
	type: 'integer',
	label: 'Selected product',
	getElements: () => {
		return Promise.resolve( [
			{ value: '1', label: 'Product A' },
			{ value: '2', label: 'Product B' },
			{ value: '3', label: 'Product C' },
			{ value: '4', label: 'Product D' },
		] );
	}
}
```

### `filterBy`

Configuration of the filters. Set to `false` to opt the field out of filtering entirely.

-   Type: `object` | `boolean`.
-   Optional.
-   If `false`, the field will not be available for filtering.
-   If an object, it can have the following properties:
    -   `operators`: the list of operators supported by the field. See "operators" below.
    -   `isPrimary`: boolean, optional. Indicates if the filter is primary. A primary filter is always visible and is not listed in the "Add filter" component, except for the list layout where it behaves like a secondary filter.

By default, fields have filtering enabled by using the field's `Edit` function:

```js
{
	id: 'product',
	type: 'text',
	label: 'Product',
}
```

If the field provides `elements`, the filter will use those as predefined options instead:

```js
{
	id: 'product',
	type: 'text',
	label: 'Title',
	elements: [
		{ value: 'a', label: 'Product A' },
		{ value: 'b', label: 'Product B' },
		{ value: 'c', label: 'Product C' },
		{ value: 'd', label: 'Product D' },
	]
}
```

A field can opt-out of filtering by setting `filterBy` to `false`:

```js
{
	id: 'product',
	type: 'text',
	label: 'Product',
	filterBy: false;
}
```

Fields can declare its filter as primary, which means it'll always be visible and can't be removed by the user:

```js
{
	id: 'title',
	type: 'text',
	label: 'Title',
	filterBy: {
		isPrimary: true;
	}
}
```

Filters come with default operators per field type, but this is configurable by the field. For example, a field can enable only single-selection operators for the filter:

```js
{
	id: 'product',
	type: 'text',
	label: 'Product',
	elements: [
		{ value: 'a', label: 'Product A' },
		{ value: 'b', label: 'Product B' },
		{ value: 'c', label: 'Product C' },
		{ value: 'd', label: 'Product D' },
	],
	filterBy: {
		operators: [ `is`, `isNot` ];
	}
}
```

Or multi-selection operators:

```js
{
	id: 'product',
	type: 'text',
	label: 'Product',
	elements: [
		{ value: 'a', label: 'Product A' },
		{ value: 'b', label: 'Product B' },
		{ value: 'c', label: 'Product C' },
		{ value: 'd', label: 'Product D' },
	],
	filterBy: {
		operators: [ `isAny`, `isNone` ];
	}
}
```

The next table lists all available operators:

| Operator             | Description                                                                     | Example                                              |
| -------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `after`              | The result is after a given date.                                               | Date is after: 2024-01-01                            |
| `afterInc`           | The result is after a given date, including the date.                           | Date is on or after: 2024-01-01                      |
| `before`             | The result is before a given date.                                              | Date is before: 2024-01-01                           |
| `beforeInc`          | The result is before a given date, including the date.                          | Date is on or before: 2024-01-01                     |
| `between`            | The result is between two values.                                               | Count between (inc): 10 and 180                      |
| `contains`           | The result contains the given substring.                                        | Title contains: Mars                                 |
| `greaterThan`        | The result is numerically greater than a single value.                          | Age is greater than: 65                              |
| `greaterThanOrEqual` | The result is numerically greater than or equal to a single value.              | Age is greater than or equal to: 65                  |
| `inThePast`          | The result is within the last N units (days, weeks, months, or years) from now. | Orders in the past: 7 days                           |
| `isAll`              | The result includes all values in the list.                                     | Category includes all: Book, Review, Science Fiction |
| `isAny`              | The result includes some values in the list.                                    | Author includes: Admin, Editor                       |
| `isNone`             | The result does not include some values in the list.                            | Author excludes: Admin, Editor                       |
| `is`                 | The result is equal to a single value.                                          | Author is: Admin                                     |
| `isNot`              | The result is not equal to a single value.                                      | Author is not: Admin                                 |
| `lessThan`           | The result is numerically less than a single value.                             | Age is less than: 18                                 |
| `lessThanOrEqual`    | The result is numerically less than or equal to a single value.                 | Age is less than or equal to: 18                     |
| `notContains`        | The result does not contain the given substring.                                | Description doesn't contain: photo                   |
| `notOn`              | The result is not on a given date (date inequality using proper date parsing).  | Date is not: 2024-01-01                              |
| `on`                 | The result is on a given date (date equality using proper date parsing).        | Date is: 2024-01-01                                  |
| `over`               | The result is older than N units (days, weeks, months, or years) from now.      | Orders over: 7 days ago                              |
| `startsWith`         | The result starts with the given substring.                                     | Title starts with: Mar                               |

Some operators are single-selection: `is`, `isNot`, `on`, `notOn`, `lessThan`, `greaterThan`, `lessThanOrEqual`, `greaterThanOrEqual`, `before`, `after`, `beforeInc`, `afterInc`, `contains`, `notContains`, and `startsWith`. Others are multi-selection: `isAny`, `isNone`, `isAll`. A filter cannot mix single-selection & multi-selection operators; if a single-selection operator is present in the list of valid operators, the multi-selection ones will be discarded, and the filter won't allow selecting more than one item.

Valid operators per field type:

-   array: `isAny`, `isNone`, `isAll`.
-   boolean: `is`, `isNot`.
-   color: `is`, `isNot`, `isAny`, `isNone`.
-   date: `on`, `notOn`, `before`, `beforeInc`, `after`, `afterInc`, `inThePast`, `over`, `between`.
-   datetime: `on`, `notOn`, `before`, `beforeInc`, `after`, `afterInc`, `inThePast`, `over`.
-   email: `is`, `isNot`, `contains`, `notContains`, `startsWith`, `isAny`, `isNone`.
-   integer: `is`, `isNot`, `lessThan`, `greaterThan`, `lessThanOrEqual`, `greaterThanOrEqual`, `between`, `isAny`, `isNone`.
-   media: none.
-   number: `is`, `isNot`, `lessThan`, `greaterThan`, `lessThanOrEqual`, `greaterThanOrEqual`, `between`, `isAny`, `isNone`.
-   password: none.
-   telephone: `is`, `isNot`, `contains`, `notContains`, `startsWith`, `isAny`, `isNone`.
-   text: `is`, `isNot`, `contains`, `notContains`, `startsWith`, `isAny`, `isNone`.
-   time: `on`, `notOn`, `before`, `beforeInc`, `after`, `afterInc`, `between`.
-   url: `is`, `isNot`, `contains`, `notContains`, `startsWith`, `isAny`, `isNone`.
-   fields with no type: any operator.

`time` shares the ordering operators with `date` and `datetime`, which compare temporal values generically: a date or datetime compares by its position on the calendar, a time by its position within the day. Comparisons are precision-insensitive, so a filter for `'09:00'` matches a stored `'09:00:00'`.

`inThePast` and `over` are the exception, and are not valid for `time`: they measure backwards from now, which a time of day has no way to anchor to.

### `format`

Display format configuration for fields. Supported for `datetime`, `date`, `time`, `number`, and `integer` fields. This configuration affects how the field is displayed in the `render` method, the `Edit` control, and filter controls.

-   Type: `object`.
-   Optional.

For `datetime` fields:
-   Properties:
    -   `datetime`: The format string using PHP date format (e.g., `'M j, Y g:i a'` for `'Jan 1, 2021 2:30 pm'`). Optional, defaults to WordPress date format settings.
    -   `weekStartsOn`: Specifies the first day of the week for calendar controls. One of 0, 1, 2, 3, 4, 5, 6. Optional, defaults to WordPress "Week Starts On" setting, whose value is 0 (Sunday).

Example:

```js
{
	id: 'createdAt',
	type: 'datetime',
	label: 'Created At',
	format: {
		datetime: 'M j, Y g:i a',
		weekStartsOn: 1,
	},
}
```

For `date` fields:
-   Properties:
    -   `date`: The format string using PHP date format (e.g., 'F j, Y' for 'March 10, 2023'). Optional, defaults to WordPress "Date Format" setting.
    -   `weekStartsOn`: Specifies the first day of the week for calendar controls. One of 0, 1, 2, 3, 4, 5, 6. Optional, defaults to WordPress "Week Starts On" setting, whose value is 0 (Sunday).

Example:

```js
{
	id: 'publishDate',
	type: 'date',
	label: 'Publish Date',
	format: {
		date: 'F j, Y',
		weekStartsOn: 1,
	},
}
```

For `time` fields:

-   Properties:
    -   `time`: The format string using PHP date format (e.g., `'g:i a'` for `'2:30 pm'`). Optional, defaults to WordPress "Time Format" setting.

Whether the `Edit` control offers a seconds field follows this format: it does when the format string renders seconds (e.g. `'H:i:s'`), and does not otherwise.

Use time tokens only. Because a time carries no date, date and timezone tokens have nothing meaningful to render and will emit the placeholder date the value is internally anchored to — `'F j, Y g:i a'` renders `'January 1, 2000 2:30 pm'`. Use `datetime` if the field needs a date.

Example:

```js
{
	id: 'opensAt',
	type: 'time',
	label: 'Opens At',
	format: {
		time: 'g:i a',
	},
}
```

A `time` value is a time of day with no date attached, stored as `HH:mm` or `HH:mm:ss` (RFC 3339 `partial-time`). Values are wall-clock: a trailing UTC offset is accepted but ignored rather than applied, and the value renders identically no matter which timezone the visitor is in. If a time needs to denote a specific instant, use `datetime` instead.

For `number` fields:

-   Properties:
    -   `separatorThousand`: The character used as thousand separator (e.g., ',' for '1,234'). Optional, defaults to ','.
    -   `separatorDecimal`: The character used as decimal separator (e.g., '.' for '1.23'). Optional, defaults to '.'.
    -   `decimals`: Number of decimal places to display (0-100). Optional, defaults to 2.

Example:

```js
{
	id: 'price',
	type: 'number',
	label: 'Price',
	format: {
		separatorThousand: ',',
		separatorDecimal: '.',
		decimals: 2,
	},
}
```

For `integer` fields:

-   Properties:
    -   `separatorThousand`: The character used as thousand separator (e.g., ',' for '1,234'). Optional, defaults to ','.

Example:

```js
{
	id: 'quantity',
	type: 'integer',
	label: 'Quantity',
	format: {
		separatorThousand: ',',
	},
}
```

## Form Field API

### `id`

The unique identifier of the field.

-   Type: `string`.
-   Required.

Example:

```js
{
	id: 'field_id';
}
```

### `layout`

Represents the type of layout used to render the field. It'll be one of Regular, Panel, Card, Row, or Details. This prop is the same as the `form.layout` prop.

#### Regular

-   `type`: `regular`. Required.
-   `labelPosition`: one of `side`, `top`, or `none`. Optional. `top` by default.

For example:

```js
{
	id: 'field_id',
	layout: {
		type: 'regular',
		labelPosition: 'side'
	},
}
```

#### Panel

-   `type`: `panel`. Required.
-   `labelPosition`: one of `side`, `top`, or `none`. Optional. `side` by default.
-   `editVisibility`: one of `always`, or `on-hover`. Optional. `on-hover` by default.
-   `showPlaceholderIfEmpty`: boolean. Optional. `false` by default. Whether the summary shows the field's `placeholder` instead of its `render` output when the field's value is `undefined`, `null`, or an empty string, or when the `render` output is empty, like for an id matching no record.
-   `openAs`: one of `dropdown`, `modal`. Optional. `dropdown` by default.
-   `summary`: Summary field configuration. Optional. Specifies which field(s) to display in the panel header. Can be:
    -   A string (single field ID)
    -   An array of strings (multiple field IDs)

When no summary fields are explicitly configured, the panel automatically determines which fields to display using this priority:

1. Use `summary` fields if they exist
2. Fall back to the field definition that matches the form field's id
3. If the form field id doesn't exist, pick the first child field
4. If no field definition is found, return empty summary fields

For example:

```js
{
	id: 'field_id',
	layout: {
		type: 'panel',
		labelPosition: 'top'
	},
}
```

#### Card

-   `type`: `card`. Required.
-   `isOpened`: boolean. Optional. `true` by default.
-   `withHeader`: boolean. Optional. `true` by default.
-   `summary`: Summary field configuration. Optional. Specifies which field(s) to display in the card header. Can be:
    -   A string (single field ID)
    -   An array of strings (multiple field IDs)
    -   An array of objects for per-field visibility control `[{ id: string, visibility: 'always' | 'when-collapsed' }]`
-   `isCollapsible`: boolean. Optional. `true` by default. Specifies whether the card can be collapsed.
-   `headingLevel`: `1 | 2 | 3 | 4 | 5 | 6`. Optional. Renders the card's title as a heading of that level, so the card contributes to the document outline. For a collapsible card, the header that toggles the card is exposed as a heading of that level. Pick the level that fits the surrounding page. Without it, the title isn't a heading.
-   `descriptionVisibility`: `'when-open' | 'always'`. Optional. `'when-open'` by default. Specifies when the card's `description` is visible:
    -   `'when-open'`: At the top of the card's content, so only while the card is open. Use it for text about how to fill in the card's fields.
    -   `'always'`: In the card's header, below the title, whether the card is open or collapsed. Use it for short text about what the card is for, which helps people find the right card without opening each one. In a collapsible card, the header is the button that toggles the card and the description becomes that button's description, so keep it to a line of plain text without links. Put longer explanations and links at the top of the card's content instead.

Cards can be collapsed while visible, so you can control when summary fields appear:

-   `'always'`: Show the field in both expanded and collapsed states.
-   `'when-collapsed'`: Show the field only when the card is collapsed. This is the default.

For example:

```js
{
	id: 'field_id',
	layout: {
		type: 'card',
		isOpened: false,
		withHeader: true,
	},
}
```

#### Row

-   `type`: `row`. Required.
-   `alignment`: one of `start`, `center`, or `end`. Optional. `center` by default.
-   `styles`: an object mapping field IDs to style objects. Each style object supports a `flex` property (any valid CSS `flex` value) to control how the field sizes within the row. Optional.

The Row layout displays fields horizontally in a single row. It's particularly useful for grouping related fields that should be displayed side by side. This layout can be used both as a top-level form layout and for individual field groups.

For example:

```js
{
	id: 'field_id',
	layout: {
		type: 'row',
		alignment: 'start',
		styles: {
			field1: { flex: '1 1 auto' },
			field2: { flex: '0 0 200px' },
		},
	},
}
```

#### Details

-   `type`: `details`. Required.
-   `summary`: Summary field configuration. Optional. Specifies which field to display in the details summary. A string (single field ID)

The Details layout renders the field inside a collapsible `<details>` HTML element. The `summary` property controls the text shown in the disclosure summary.

For example:

```js
{
	id: 'field_id',
	layout: {
		type: 'details',
		summary: 'summaryFieldId'
	},
}
```

### `label`

The label used when displaying a combined field, this requires the use of `children` as well.

-   Type: `string`.

Example:

```js
{
	id: 'field_id',
	label: 'Combined Field',
	children: [ 'field1', 'field2' ]
}
```

### `description`

A string describing the form field's purpose or usage. Used to provide additional context.

-   Type: `string`.
-   Optional.

Example:

```js
{
	id: 'field_id',
	label: 'Status & Visibility',
	description: 'Control the publish status and visibility of the post.',
	children: [ 'status', 'password' ],
}
```

### `children`

Groups a set of fields defined within children. For example if you want to display multiple fields within the Panel dropdown you can use children ( see example ).

-   Type: `Array< string | FormField >`.

Example:

```js
{
	id: 'status',
	layout: {
		type: 'panel',
	},
	label: 'Combined Field',
	children: [ 'field1', 'field2' ],
}
```

## Contributing to this package

This is an individual package that's part of the Gutenberg project. The project is organized as a monorepo. It's made up of multiple self-contained software packages, each with a specific purpose. The packages in this monorepo are published to [npm](https://www.npmjs.com/) and used by [WordPress](https://make.wordpress.org/core/) as well as other software projects.

To find out more about contributing to this package or Gutenberg as a whole, please read the project's main [contributor guide](https://github.com/WordPress/gutenberg/tree/HEAD/CONTRIBUTING.md).

<br /><br /><p align="center"><img src="https://s.w.org/style/images/codeispoetry.png?1" alt="Code is Poetry." /></p>
