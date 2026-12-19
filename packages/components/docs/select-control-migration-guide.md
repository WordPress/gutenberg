# SelectControl migration guide

Migrate from [`SelectControl`](https://wordpress.github.io/gutenberg/?path=/docs/components-selectcontrol--docs) in `@wordpress/components` to [`SelectControl`](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-form-selectcontrol--docs) in `@wordpress/ui` for a standard labeled, single-selection field. For the legacy `minimal` variant, use the [`Select`](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-form-primitives-select--docs) primitive.

The legacy control wraps a native `<select>`. The new control uses a button with combobox semantics and a portaled listbox. The new control does not support `multiple`. Choose a suitable multi-selection component, such as [`SearchableChipSelectControl`](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-form-searchablechipselectcontrol--docs), or retain the legacy control for that use case.

Requires `@wordpress/ui` 0.25.0 or later.

## Basic migration

Before:

```jsx
import { SelectControl } from '@wordpress/components';

const sizeOptions = [
	{ value: 'small', label: 'Small' },
	{ value: 'large', label: 'Large' },
];

<SelectControl
	label="Size"
	options={ sizeOptions }
	value={ size }
	onChange={ setSize }
	help="Choose the display size."
/>;
```

After:

```jsx
import { SelectControl } from '@wordpress/ui';

const sizeItems = [
	{ value: 'small', label: 'Small' },
	{ value: 'large', label: 'Large' },
];

<SelectControl
	label="Size"
	items={ sizeItems }
	value={ sizeItems.find( ( item ) => item.value === size ) ?? null }
	onValueChange={ ( item ) => {
		if ( item && item.value !== null ) {
			setSize( item.value );
		}
	} }
	description="Choose the display size."
/>;
```

The selected `value` and `defaultValue` are item objects, and `onValueChange` receives an item or `null`. Keep the application's stored string by reading `item.value`. Use explicit null checks so valid values such as `''` and `'0'` are not discarded. Convert numeric identifiers to strings when building `SelectControl` items and convert them back at the application boundary if needed.

Object values are compared by identity by default. Resolve the selected object from the same array used for `items` and custom item children. If that is not possible, supply `isItemEqualToValue` to compare stable identifiers. `itemToStringValue` controls serialization, not object equality.

## Prop mapping

| Legacy control | New control | Notes |
| --- | --- | --- |
| `options` | `items` | Items have `label`, `value`, optional `disabled`, and optional `description`. Arbitrary native option attributes are not forwarded by the array API. |
| String `value` / `defaultValue` | Item `value` / `defaultValue` | Resolve an object from `items`, or pass `null` for no selection. |
| `onChange` | `onValueChange` | Receives the item or `null`, followed by event details. See [Adapt change callbacks](#adapt-change-callbacks). |
| `help` | `description` or `details` | Use `description` for plain text and `details` for links or other semantic content. |
| `label` | `label` | Required plain string. `hideLabelFromVision` keeps it accessible while visually hidden. |
| `disabled`, `name`, `required` | Same prop names | Review form behavior, especially when changing serialization. |
| `onFocus`, `onBlur`, `id`, trigger ARIA attributes | `trigger` element props | Put button-specific props on `SelectControl.Trigger`. |
| `className` | `className` or trigger `className` | The control class styles the field wrapper. Trigger classes style the trigger layout wrapper. Revisit native-element selectors. |
| `size="default"` / `size="compact"` | Same values | The control does not support `size="small"`. The primitive supports a small trigger and items. |
| `variant="minimal"` | `Select.Trigger variant="minimal"` | Compose the primitive. See [Migrate minimal controls with Select](#migrate-minimal-controls-with-select). |
| `prefix`, `suffix`, `labelPosition` | Custom composition | There is no direct prop mapping. Check trigger customization before using primitives. |
| `__next*` opt-ins | Remove | Legacy size and margin opt-ins do not apply to the new control. |
| Native `option` / `optgroup` children | Compound components | Use `SelectControl.Item`, `Group`, and `GroupLabel`. |

## Migrate empty-string options

Decide what each existing empty-string option means before migrating it. An empty string may be a real application value, such as the saved value for a default template, or it may mean that nothing is selected.

With default serialization, an item with `value: ''` is treated as an empty selection. Its label may be replaced by the placeholder, and supplying custom trigger text does not remove placeholder semantics or styling. Do not replace every empty string with `null`.

### Preserve an empty string as a real choice

For application state saved through `onValueChange`, keep the domain values and supply a serializer that returns a unique, non-empty string for each ordinary choice:

<!-- story: WithEmptyStringValue sourceState="none" -->
<!-- /story -->

```jsx
const positionItems = [
	{ value: '', label: 'Default' },
	{ value: 'sticky', label: 'Sticky' },
];

<SelectControl
	label="Position"
	items={ positionItems }
	value={ positionItems.find( ( item ) => item.value === position ) ?? null }
	itemToStringValue={ ( item ) =>
		item.value === null ? '' : `option:${ item.value }`
	}
	onValueChange={ ( item ) => {
		if ( item && item.value !== null ) {
			setPosition( item.value );
		}
	} }
/>;
```

Prefixing every non-null value avoids collisions with a special value such as `__default` that might also occur in application data. Keep serialization stable and unique across the item collection.

When submitting a form, `itemToStringValue` also determines the submitted field value. In this example, Default submits `option:`, while `onValueChange` still receives the original item with `value: ''`. Convert the serialized value back to the application's stored value in your form handler. Check required-field validation separately, because the non-empty serialization makes Default count as a selection.

### Provide an option that clears the selection

Use an item with `value: null` when the choice means no selection. Its label overrides the placeholder, but it retains empty-selection semantics:

<!-- story: WithNullValueOption sourceState="shown" -->

```jsx
const themeItems = [
	{ value: null, label: 'Select theme' },
	{ value: 'system', label: 'System default' },
	{ value: 'light', label: 'Light' },
	{ value: 'dark', label: 'Dark' },
];

<SelectControl
	label="Theme"
	description="Choose a theme preference."
	items={ themeItems }
	defaultValue={ themeItems[ 0 ] }
/>;
```

<!-- /story -->

If the application's existing empty state is `''`, translate it to `null` when resolving the selection and back to `''` in the callback. Do this only for an actual empty state, not a named default choice.

### Show a placeholder before selection

If there is no clearable item, pass `placeholder` for the unselected prompt instead of retaining a disabled empty-string option. A placeholder is not a selectable item.

<!-- story: WithCustomPlaceholder sourceState="shown" -->

```jsx
<SelectControl
	label="Label"
	description="This is the description."
	items={ [
		{ value: '1', label: 'Item 1' },
		{ value: '2', label: 'Item 2' },
	] }
	placeholder="Choose an item"
/>
```

<!-- /story -->

The development warning catches empty-string values in `items` when default serialization is used. It skips custom serializers and cannot inspect arbitrary custom children.

## Set an initial selection

Without `value` or `defaultValue`, a native single select normally displays its first enabled option. This does not call `onChange` or initialize application state. The new control starts with no selection and shows its placeholder, or the label of a null-valued item.

For uncontrolled usage, make the initial selection explicit:

```jsx
<SelectControl
	label="Size"
	items={ sizeItems }
	defaultValue={ sizeItems.find( ( item ) => ! item.disabled ) ?? null }
/>
```

For controlled usage, initialize application state deliberately and resolve it to an item. Do not replace a missing initial value with a fixed `value={ items[ 0 ] }`, which prevents subsequent changes. `defaultValue` only initializes the selection. When items arrive asynchronously, manage the selection after loading or mount the control once the initial items are ready.

## Handle unavailable values

Preserve the consumer's policy for unavailable saved values. A missing template may need to display the default template rather than a blank trigger. A custom aspect ratio may need a display-only item instead of the first item.

The legacy control renders nothing when both its options and children are empty. The new control still renders a field with an empty popup. Keep an explicit rendering guard when the old omission was intentional. Guard failed lookups before reading properties such as `selectedItem.label`.

## Preserve labels and descriptions

Pass a descriptive string to `label`, even if `hideLabelFromVision` is set. Use `description` for plain-text help and `details` for links or other semantic content.

For a hidden description or a label containing markup, compose [`Field`](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-form-primitives-field--docs) with `Select` and, where needed, [`VisuallyHidden`](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-visuallyhidden--docs).

## Move button props to the trigger

Use the `trigger` slot for focus handlers, hover previews, button IDs, or ARIA attributes. Props passed to the control generally reach `Select.Root`, not its button:

```jsx
<SelectControl
	label="Size"
	items={ sizeItems }
	value={ selectedItem }
	onValueChange={ handleValueChange }
	trigger={
		<SelectControl.Trigger
			onFocus={ showPreview }
			onBlur={ hidePreview }
			onMouseOver={ showPreview }
			onMouseOut={ hidePreview }
		/>
	}
/>
```

Props on the supplied trigger override the control's `size` and `placeholder`.

## Migrate grouped options

Replace native `<optgroup>` children with `SelectControl.Group` and `SelectControl.GroupLabel`, and native `<option>` children with `SelectControl.Item` containing `SelectControl.ItemLabel`. Pass a flat `items` array for trigger label resolution and use those same objects as item values. See the [grouped options story](https://wordpress.github.io/gutenberg/?path=/story/design-system-components-form-selectcontrol--grouped).

## Migrate minimal controls with Select

Use minimal select triggers sparingly, because users may not recognize them as interactive controls. A small minimal trigger can suit compact pagination controls. When migrating a legacy `variant="minimal"` control, compose the `Select` primitive and give its trigger an accessible name.

<!-- story: Minimal sourceState="shown" -->

```jsx
import { Select } from '@wordpress/ui';

<Select.Root defaultValue="1">
	<Select.Trigger size="small" variant="minimal" aria-label="Item" />
	<Select.Popup width="content">
		{ [ '1', '2', '3', '4', '5', '6' ].map( ( value ) => (
			<Select.Item key={ value } value={ value } size="small">
				<Select.ItemLabel>{ value }</Select.ItemLabel>
			</Select.Item>
		) ) }
	</Select.Popup>
</Select.Root>;
```

<!-- /story -->

The primitive accepts string values directly. With string item values as in this story, `onValueChange` receives a string or `null`.

## Adapt change callbacks

The legacy `onChange` receives the selected string and an optional `{ event }` envelope containing a select change event. The new `onValueChange` receives the selected item and event details. That event comes from the popup interaction and is not a native select change event. Read the value from the callback's first argument, not `event.target.value`.

The legacy control calls `onChange` only when the selection changes. The new control also calls `onValueChange` when the user selects the item that is already selected. If the callback does more than store the value, such as resetting view state, compare the new item with the current selection before acting on it.

When migrating a component that exposes its own callback to plugins, preserve its documented value and argument shape where possible. If forwarding an event is required, adapt the envelope explicitly and document the change in event semantics.

## Update refs and DOM access

Refs now target `HTMLButtonElement` instead of `HTMLSelectElement`. Update ref types and replace reads of `.value`, `.options`, or `.selectedOptions` with application state. Audit code that finds the native select through CSS selectors or DOM traversal.

## Check popup sizing

`SelectControl` defaults to `popupWidth="content"`: the popup is at least as wide as the trigger and may grow for long or translated labels. Use `popupWidth="anchor"` only when matching the trigger width is intentional. The primitive uses `Select.Popup width="content"` for the corresponding behavior.

Revisit legacy CSS hooks and native select resets. Check sizing and shrinking within the actual container, especially beside long labels. Avoid carrying over one-off popup height, positioning, or z-index workarounds without checking the shared component's current behavior.

## Check popups inside existing overlays

The popup is portaled outside the field's DOM subtree. Check surrounding outside-click handlers, block selection, focus containment, and form submission in the real consumer. A click on a popup option must not dismiss its parent popover, deselect its block, or submit the surrounding form unexpectedly.

For directly bundled applications mixing `@wordpress/components` overlays with `@wordpress/ui`, enable `useEnableWpCompatOverlaySlot()` once at a long-lived application root as described in the [setup guide](https://github.com/WordPress/gutenberg/blob/trunk/packages/ui/README.md#mixing-with-wordpresscomponents). Standard WordPress editor screens enable it automatically. Test the full overlay chain, including a select inside a popover inside a modal.

## Verify a migration

- Select each meaningful default, empty, zero, inherited, mixed, and custom value. Confirm the label, stored value, and selection survive saving and reopening. Include missing saved values, empty item arrays, disabled choices, and asynchronously loaded items where supported.
- Open and select with both pointer and keyboard. Reselect the current item and confirm that the stored value and other view state stay unchanged. Check Escape dismissal, focus return, Tab navigation, typeahead, accessible names and descriptions, and any focus or hover preview callbacks.
- Exercise the actual parent popover, modal, editor, or form. Check stacking, outside-click behavior, scrolling to the last option near viewport edges, and native submission or validation when used.
- Check long labels and constrained layouts. In Storybook, include WordPress Global CSS and forced colors for migrated styling. Use browser checks for layout, scrolling, and focus behavior.

Update tests to interact with the combobox and popup options instead of native select APIs:

```js
const sizeControl = page.getByRole( 'combobox', { name: 'Size', exact: true } );
await sizeControl.click();
await page.getByRole( 'option', { name: 'Large', exact: true } ).click();
await expect( sizeControl ).toHaveText( 'Large' );
```

Replace Playwright `selectOption()` and Testing Library `selectOptions()` with popup interactions, and replace native `.toHaveValue()` assertions with trigger text and application-state assertions. Popup options are portaled, so query them from the page or screen rather than only within the field container. Keep native-select helpers for controls that still render a native select.
