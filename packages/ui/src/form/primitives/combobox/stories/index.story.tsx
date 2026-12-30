import type { Meta, StoryObj } from '@storybook/react-vite';
import { Fragment, useEffect, useRef, useState } from '@wordpress/element';
import * as Combobox from '../index';
import { Avatar } from '../../../../avatar';
import { VisuallyHidden } from '../../../../visually-hidden';
import {
	ITEMS,
	GROUPED_ITEMS,
	type FixtureGroup,
	type FixtureItem,
} from './fixtures';
import {
	longLabelPopupItems,
	narrowContainerDecorator,
} from '../../../stories/shared';

const meta: Meta< typeof Combobox.Root > = {
	title: 'Components/@wordpress-ui/Form/Primitives/Combobox',
	id: 'design-system-components-form-primitives-combobox',
	component: Combobox.Root,
	subcomponents: {
		'Combobox.LoadingIndicator': Combobox.LoadingIndicator,
		'Combobox.Trigger': Combobox.Trigger,
		'Combobox.Portal': Combobox.Portal,
		'Combobox.Positioner': Combobox.Positioner,
		'Combobox.Popup': Combobox.Popup,
		'Combobox.InputGroup': Combobox.InputGroup,
		'Combobox.Input': Combobox.Input,
		'Combobox.List': Combobox.List,
		'Combobox.ListBody': Combobox.ListBody,
		'Combobox.ListFooter': Combobox.ListFooter,
		'Combobox.Collection': Combobox.Collection,
		'Combobox.Group': Combobox.Group,
		'Combobox.GroupLabel': Combobox.GroupLabel,
		'Combobox.Item': Combobox.Item,
		'Combobox.ItemLabel': Combobox.ItemLabel,
		'Combobox.ItemDescription': Combobox.ItemDescription,
		'Combobox.Separator': Combobox.Separator,
		'Combobox.Value': Combobox.Value,
		'Combobox.Chips': Combobox.Chips,
		'Combobox.ChipWithRemove': Combobox.ChipWithRemove,
		'Combobox.Empty': Combobox.Empty,
		'Combobox.Status': Combobox.Status,
		'Combobox.Clear': Combobox.Clear,
	},
	argTypes: {
		onValueChange: { action: 'onValueChange' },
	},
	parameters: {
		componentStatus: {
			status: 'use-with-caution',
			whereUsed: 'global',
			notes: 'Not yet recommended for use alongside components from `@wordpress/components`, pending review of style consistency with `@wordpress/components`, overlays compatibility, and component set completeness. See [WordPress/gutenberg#76135](https://github.com/WordPress/gutenberg/issues/76135).',
		},
	},
};
export default meta;

type Story = StoryObj< typeof Combobox.Root >;

const inputWrapperStyle = {
	padding:
		'var(--wpds-dimension-padding-sm) var(--wpds-dimension-padding-sm) var(--wpds-dimension-padding-xs)',
};

export const Default: Story = {
	args: {
		items: ITEMS,
		children: [
			<Combobox.Trigger aria-label="Fruit" key="trigger" />,
			<Combobox.Popup aria-label="Fruit" key="popup">
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.Empty>No results found.</Combobox.Empty>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( item: FixtureItem ) => (
								<Combobox.Item
									key={ item.value }
									value={ item }
								>
									<Combobox.ItemLabel>
										{ item.label }
									</Combobox.ItemLabel>
								</Combobox.Item>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>,
		],
	},
};

export const Compact: Story = {
	args: {
		defaultValue: ITEMS[ 0 ],
		items: ITEMS,
		children: [
			<Combobox.Trigger
				size="compact"
				aria-label="Fruit"
				key="trigger"
			/>,
			<Combobox.Popup aria-label="Fruit" key="popup">
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.Empty>No results found.</Combobox.Empty>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( item: FixtureItem ) => (
								<Combobox.Item
									key={ item.value }
									value={ item }
								>
									<Combobox.ItemLabel>
										{ item.label }
									</Combobox.ItemLabel>
								</Combobox.Item>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>,
		],
	},
};

/**
 * For certain multiple select use cases, it may be better to design a custom
 * selection state UI, rather than using a chip-based selection state UI like `SearchableChipSelect`.
 * In such cases, the selector UI can be detached and inlined into a modal dialog, for example.
 *
 * To do this, omit the `Popup` and enable the `inline` prop on the `Root`.
 *
 * To keep the items clear of a classic scrollbar, give `Combobox.ListBody` an
 * inline-end padding. Also set `scrollbar-gutter: stable` on it, so that the
 * items keep their width when the scrollbar appears or disappears.
 */
export const DetachedInline: Story = {
	parameters: {
		// The input keeps focus and arrow keys move through the options, so
		// the scrollable list is reachable by keyboard.
		a11y: {
			config: {
				rules: [
					{ id: 'scrollable-region-focusable', enabled: false },
					// axe flags the focusable ListBody, which is a generic wrapper.
					// The listbox still owns its options.
					{ id: 'aria-required-children', enabled: false },
				],
			},
		},
	},
	args: {
		items: ITEMS,
		multiple: true,
		inline: true,
		// `inline` requires `open` so the input references the visible list
		// with `aria-controls`.
		open: true,
		children: [
			<Combobox.Input
				aria-label="Search items"
				placeholder="Search items"
				key="input"
			/>,
			<div style={ { marginTop: 8 } } key="div">
				<Combobox.Empty>No results found.</Combobox.Empty>
				<Combobox.List>
					<Combobox.ListBody
						style={ {
							maxHeight: 200,
							scrollbarGutter: 'stable',
							paddingInlineEnd:
								'var(--wpds-dimension-padding-xs)',
						} }
					>
						<Combobox.Collection>
							{ ( item: FixtureItem ) => (
								<Combobox.Item
									key={ item.value }
									value={ item }
								>
									<Combobox.ItemLabel>
										{ item.label }
									</Combobox.ItemLabel>
								</Combobox.Item>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</div>,
		],
	},
};

export const Creatable: Story = {
	render: function Template( args ) {
		const [ inputValue, setInputValue ] = useState( '' );
		const [ value, setValue ] = useState( ITEMS[ 0 ] );
		const hasNoExactMatch =
			inputValue.length > 0 &&
			! ITEMS.some( ( item ) => item.label === inputValue.trim() );
		const creatableItem = {
			value: 'create',
			label:
				'Create new item' + ( inputValue ? `: ${ inputValue }` : '' ),
		};

		return (
			<Combobox.Root
				{ ...args }
				inputValue={ inputValue }
				onInputValueChange={ setInputValue }
				value={ value }
				onValueChange={ ( newValue, event ) => {
					const typedValue = newValue as FixtureItem;
					if ( typedValue.value === 'create' ) {
						// eslint-disable-next-line no-alert
						alert( 'Show dialog to create new item!' );
					} else {
						setValue( typedValue );
					}
					args.onValueChange?.( newValue, event );
				} }
				items={
					! inputValue || hasNoExactMatch
						? [ ...ITEMS, creatableItem ]
						: ITEMS
				}
			>
				<Combobox.Trigger aria-label="Fruit" />
				<Combobox.Popup aria-label="Fruit">
					<div style={ inputWrapperStyle }>
						<Combobox.Input
							aria-label="Search"
							placeholder="Search"
						/>
					</div>
					<Combobox.Empty>No results found.</Combobox.Empty>
					<Combobox.List>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item: FixtureItem ) =>
									item.value !== creatableItem.value && (
										<Combobox.Item
											key={ item.value }
											value={ item }
										>
											<Combobox.ItemLabel>
												{ item.label }
											</Combobox.ItemLabel>
										</Combobox.Item>
									)
								}
							</Combobox.Collection>
						</Combobox.ListBody>
						<Combobox.ListFooter>
							<Combobox.Item
								variant="creatable"
								value={ creatableItem }
								key={ creatableItem.value }
							>
								<Combobox.ItemLabel>
									{ creatableItem.label }
								</Combobox.ItemLabel>
							</Combobox.Item>
						</Combobox.ListFooter>
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
		);
	},
};

function HiddenResultCount() {
	const count = Combobox.useFilteredItems< FixtureItem >().length;

	if ( count === 0 ) {
		return null;
	}

	return (
		<VisuallyHidden>
			{ count === 1 ? '1 result found.' : `${ count } results found.` }
		</VisuallyHidden>
	);
}

/**
 * Render `Combobox.LoadingIndicator` inside `Combobox.Status` while fetching
 * items. Pass `children` to customize its message. After loading, render a
 * visually hidden result count inside `Status` to announce it. Use `Empty`
 * for no results.
 */
export const AsyncItems: Story = {
	render: function Template( args ) {
		const [ loading, setLoading ] = useState( false );
		const [ items, setItems ] = useState< FixtureItem[] >( [] );
		const [ value, setValue ] = useState< FixtureItem | undefined >();
		const [ open, setOpen ] = useState( false );
		const timeoutRef = useRef< ReturnType< typeof setTimeout > >( null );

		return (
			<Combobox.Root
				{ ...args }
				items={ items }
				value={ value }
				open={ open }
				onValueChange={ ( newValue, ...changeArgs ) => {
					setValue(
						( newValue ?? undefined ) as FixtureItem | undefined
					);
					args.onValueChange?.( newValue, ...changeArgs );
				} }
				onOpenChange={ ( nextOpen ) => {
					if ( timeoutRef.current ) {
						clearTimeout( timeoutRef.current );
					}
					setOpen( nextOpen );
					if ( ! nextOpen ) {
						return;
					}
					setLoading( true );
					setItems( [] );
					timeoutRef.current = setTimeout( () => {
						setItems( ITEMS );
						setValue( ( current ) => current ?? ITEMS[ 0 ] );
						setLoading( false );
					}, 2000 );
				} }
			>
				<Combobox.Trigger aria-label="Fruit" />
				<Combobox.Popup aria-label="Fruit">
					<div style={ inputWrapperStyle }>
						<Combobox.Input
							aria-label="Search"
							placeholder="Search"
						/>
					</div>
					<Combobox.Status>
						{ loading ? (
							<Combobox.LoadingIndicator />
						) : (
							<HiddenResultCount />
						) }
					</Combobox.Status>
					<Combobox.Empty>
						{ loading ? null : 'No results found.' }
					</Combobox.Empty>
					<Combobox.List>
						<Combobox.ListBody>
							<Combobox.Collection>
								{ ( item: FixtureItem ) => (
									<Combobox.Item
										key={ item.value }
										value={ item }
									>
										<Combobox.ItemLabel>
											{ item.label }
										</Combobox.ItemLabel>
									</Combobox.Item>
								) }
							</Combobox.Collection>
						</Combobox.ListBody>
					</Combobox.List>
				</Combobox.Popup>
			</Combobox.Root>
		);
	},
};

/**
 * For custom needs, a `Combobox.Trigger` can take a custom render function as its children,
 * while `Combobox.Item` can take arbitrary content as children.
 * Wrap that content in `Combobox.ItemLabel`, followed by optional `Combobox.ItemDescription` components.
 *
 * In this example, some extra information is added to each list item as an ARIA description.
 */
export const WithCustomTriggerAndItem: Story = {
	args: {
		items: ITEMS,
		defaultValue: ITEMS[ 0 ],
		children: [
			<Combobox.Trigger aria-label="Fruit" key="trigger">
				{ ( item: FixtureItem ) => (
					<span
						style={ {
							display: 'flex',
							alignItems: 'center',
							gap: 8,
						} }
					>
						<Avatar name={ item.label } size="xs" aria-hidden />

						{ item.label }
					</span>
				) }
			</Combobox.Trigger>,
			<Combobox.Popup aria-label="Fruit" key="popup">
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( item: FixtureItem ) => (
								<Combobox.Item
									key={ item.value }
									value={ item }
								>
									<Combobox.ItemLabel>
										{ item.label }
									</Combobox.ItemLabel>
									<Combobox.ItemDescription>
										99 in stock
									</Combobox.ItemDescription>
								</Combobox.Item>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>,
		],
	},
};

/**
 * Renders nothing until typing pauses, so that the live region still changes
 * when the new count is the same as the previous one.
 */
function HiddenGroupedResultCount() {
	const groups = Combobox.useFilteredItems< { items: unknown[] } >();
	const [ settledGroups, setSettledGroups ] = useState< typeof groups >();

	useEffect( () => {
		const timeout = setTimeout( () => setSettledGroups( groups ), 500 );
		return () => clearTimeout( timeout );
	}, [ groups ] );

	const count = groups.reduce(
		( total, group ) => total + group.items.length,
		0
	);

	if ( groups !== settledGroups || count === 0 ) {
		return null;
	}

	return (
		<VisuallyHidden>
			{ count === 1 ? '1 result found.' : `${ count } results found.` }
		</VisuallyHidden>
	);
}

/**
 * Options can be organized into labeled groups with `Combobox.Group`
 * and `Combobox.GroupLabel`.
 *
 * Announce the number of results, because the position announced with each item
 * doesn't tell users the total. See the
 * [Usage Guidelines](?path=/docs/design-system-components-form-primitives-combobox--usage-guidelines).
 */
export const Grouped: Story = {
	args: {
		items: GROUPED_ITEMS,
		children: [
			<Combobox.Trigger aria-label="Fruit" key="trigger" />,
			<Combobox.Popup aria-label="Fruit" key="popup">
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.Status>
					<HiddenGroupedResultCount />
				</Combobox.Status>
				<Combobox.Empty>No results found.</Combobox.Empty>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( group: FixtureGroup ) => (
								<Combobox.Group
									key={ group.label }
									items={ group.items }
								>
									<Combobox.GroupLabel>
										{ group.label }
									</Combobox.GroupLabel>
									<Combobox.Collection>
										{ ( item: FixtureItem ) => (
											<Combobox.Item
												key={ item.value }
												value={ item }
											>
												<Combobox.ItemLabel>
													{ item.label }
												</Combobox.ItemLabel>
											</Combobox.Item>
										) }
									</Combobox.Collection>
								</Combobox.Group>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>,
		],
	},
};

/**
 * Use `Combobox.Separator` to set choices apart from each other.
 */
export const WithSeparator: Story = {
	args: {
		items: [ ...ITEMS.slice( 0, 3 ), { value: 'other', label: 'Other' } ],
		children: [
			<Combobox.Trigger aria-label="Fruit" key="trigger" />,
			<Combobox.Popup aria-label="Fruit" key="popup">
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( item: FixtureItem, index: number ) => (
								<Fragment key={ item.value }>
									{ item.value === 'other' && index > 0 && (
										<Combobox.Separator />
									) }
									<Combobox.Item value={ item }>
										<Combobox.ItemLabel>
											{ item.label }
										</Combobox.ItemLabel>
									</Combobox.Item>
								</Fragment>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>,
		],
	},
};

/**
 * Popovers in Gutenberg are managed with explicit z-index values, which can create
 * situations where a popover renders below another popover, when you want it to be rendered above.
 *
 * The `--wp-ui-combobox-z-index` CSS variable controls the z-index of the
 * `Combobox` positioner. Override it either:
 *
 * - **Globally**, by setting the variable on `:root` or `body` (raises every
 *   `Combobox` popup in the page), or
 * - **Per instance**, by passing a `Combobox.Positioner` with a `style` (or
 *   `className`) to `Combobox.Popup`'s `positioner` prop.
 *
 * This story demonstrates the per-instance approach.
 */
export const WithCustomZIndex: Story = {
	name: 'With Custom z-index',
	args: {
		defaultValue: ITEMS[ 0 ],
		items: ITEMS,
		children: [
			<Combobox.Trigger aria-label="Fruit" key="trigger" />,
			<Combobox.Popup
				aria-label="Fruit"
				positioner={
					<Combobox.Positioner
						style={ {
							'--wp-ui-combobox-z-index': '9999',
						} }
					/>
				}
				key="popup"
			>
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ ( item: FixtureItem ) => (
								<Combobox.Item
									key={ item.value }
									value={ item }
								>
									<Combobox.ItemLabel>
										{ item.label }
									</Combobox.ItemLabel>
								</Combobox.Item>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>,
		],
	},
};

/**
 * Use `width` on `Combobox.Popup` to constrain the popup relative to a narrow anchor.
 */
export const PopupWidth: Story = {
	decorators: [ narrowContainerDecorator ],
	args: {
		items: longLabelPopupItems,
	},
	render: ( args ) => (
		<Combobox.Root { ...args }>
			<Combobox.Trigger aria-label="Label" />
			<Combobox.Popup aria-label="Label" width="sm">
				<div style={ inputWrapperStyle }>
					<Combobox.Input aria-label="Search" placeholder="Search" />
				</div>
				<Combobox.List>
					<Combobox.ListBody>
						<Combobox.Collection>
							{ (
								item: ( typeof longLabelPopupItems )[ number ]
							) => (
								<Combobox.Item
									key={ item.value }
									value={ item }
								>
									<Combobox.ItemLabel>
										{ item.label }
									</Combobox.ItemLabel>
								</Combobox.Item>
							) }
						</Combobox.Collection>
					</Combobox.ListBody>
				</Combobox.List>
			</Combobox.Popup>
		</Combobox.Root>
	),
};
