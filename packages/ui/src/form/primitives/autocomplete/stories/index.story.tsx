import type { Meta, StoryObj } from '@storybook/react-vite';
import type { CSSProperties } from 'react';
import { Fragment, useEffect, useRef, useState } from '@wordpress/element';
import { search } from '@wordpress/icons';
import * as Autocomplete from '../index';
import { Icon } from '../../../../icon';
import * as Popover from '../../../../popover';
import { VisuallyHidden } from '../../../../visually-hidden';
import { Input } from '../../input';
import { InputLayout } from '../../input-layout';
import {
	COMMANDS,
	EMOJI_GROUPS,
	GROUPED_COMMANDS,
	URLS,
	USERS,
	type FixtureGroup,
	type FixtureItem,
} from './fixtures';
import {
	longLabelPopupItems,
	narrowContainerDecorator,
} from '../../../stories/shared';

const meta: Meta< typeof Autocomplete.Root > = {
	tags: [ 'manifest' ],
	title: 'Components/@wordpress-ui/Form/Primitives/Autocomplete',
	id: 'design-system-components-form-primitives-autocomplete',
	component: Autocomplete.Root,
	subcomponents: {
		'Autocomplete.LoadingIndicator': Autocomplete.LoadingIndicator,
		'Autocomplete.Portal': Autocomplete.Portal,
		'Autocomplete.Positioner': Autocomplete.Positioner,
		'Autocomplete.Popup': Autocomplete.Popup,
		'Autocomplete.Input': Autocomplete.Input,
		'Autocomplete.InputGroup': Autocomplete.InputGroup,
		'Autocomplete.List': Autocomplete.List,
		'Autocomplete.ListBody': Autocomplete.ListBody,
		'Autocomplete.Collection': Autocomplete.Collection,
		'Autocomplete.Group': Autocomplete.Group,
		'Autocomplete.GroupLabel': Autocomplete.GroupLabel,
		'Autocomplete.Item': Autocomplete.Item,
		'Autocomplete.ItemLabel': Autocomplete.ItemLabel,
		'Autocomplete.ItemDescription': Autocomplete.ItemDescription,
		'Autocomplete.Row': Autocomplete.Row,
		'Autocomplete.Separator': Autocomplete.Separator,
		'Autocomplete.Value': Autocomplete.Value,
		'Autocomplete.Empty': Autocomplete.Empty,
		'Autocomplete.Status': Autocomplete.Status,
		'Autocomplete.Clear': Autocomplete.Clear,
	},
	argTypes: {
		onValueChange: { action: 'onValueChange' },
	},
	parameters: {
		componentStatus: {
			status: 'recommended',
			whereUsed: 'global',
		},
	},
};
export default meta;

type Story = StoryObj< typeof Autocomplete.Root >;

/**
 * The input accepts free-form text while suggesting matching items.
 */
export const Default: Story = {
	args: {
		items: URLS,
		children: [
			<Autocomplete.Input
				aria-label="URL"
				placeholder="Enter a URL"
				key="input"
			/>,
			<Autocomplete.Popup key="popup">
				<Autocomplete.Empty>No matching items.</Autocomplete.Empty>
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( item: FixtureItem ) => (
								<Autocomplete.Item
									key={ item.id }
									value={ item }
								>
									<Autocomplete.ItemLabel>
										{ item.value }
									</Autocomplete.ItemLabel>
								</Autocomplete.Item>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>,
		],
	},
};

/**
 * Item descriptions contribute to each suggestion's accessible description.
 */
export const WithItemDescriptions: Story = {
	args: {
		items: URLS.slice( 0, 3 ),
		children: [
			<Autocomplete.Input aria-label="URL" key="input" />,
			<Autocomplete.Popup key="popup">
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( item: FixtureItem ) => (
								<Autocomplete.Item
									key={ item.id }
									value={ item }
								>
									<Autocomplete.ItemLabel>
										{ item.value }
									</Autocomplete.ItemLabel>
									<Autocomplete.ItemDescription>
										Suggested URL
									</Autocomplete.ItemDescription>
								</Autocomplete.Item>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>,
		],
	},
};

/**
 * Controls the popup so it only opens when there is at least one match.
 */
export const OpenOnlyOnMatch: Story = {
	render: function Template( args ) {
		const [ open, setOpen ] = useState( false );
		const [ filteredItems, setFilteredItems ] = useState( URLS );

		return (
			<Autocomplete.Root
				{ ...args }
				items={ URLS }
				open={ open }
				onOpenChange={ ( nextOpen ) => {
					setOpen( nextOpen && filteredItems.length > 0 );
				} }
				onValueChange={ ( value, ...changeArgs ) => {
					const matches = URLS.filter( ( bookmark ) =>
						bookmark.value
							.toLowerCase()
							.includes( value.toLowerCase() )
					);
					setFilteredItems( matches );
					setOpen( value.length > 0 && matches.length > 0 );
					args.onValueChange?.( value, ...changeArgs );
				} }
				filteredItems={ filteredItems }
			>
				<Autocomplete.Input
					aria-label="URL"
					placeholder="Enter a URL"
				/>
				<Autocomplete.Popup>
					<Autocomplete.List>
						<Autocomplete.ListBody>
							<Autocomplete.Collection>
								{ ( item: FixtureItem ) => (
									<Autocomplete.Item
										key={ item.id }
										value={ item }
									>
										<Autocomplete.ItemLabel>
											{ item.value }
										</Autocomplete.ItemLabel>
									</Autocomplete.Item>
								) }
							</Autocomplete.Collection>
						</Autocomplete.ListBody>
					</Autocomplete.List>
				</Autocomplete.Popup>
			</Autocomplete.Root>
		);
	},
};

function HiddenResultCount() {
	const count = Autocomplete.useFilteredItems< FixtureItem >().length;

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
 * Render `Autocomplete.LoadingIndicator` inside `Autocomplete.Status` while fetching
 * items. Pass `children` to customize its message. After loading, render a
 * visually hidden result count inside `Status` to announce it. Use `Empty`
 * for no results.
 */
export const AsyncItems: Story = {
	render: function Template( args ) {
		const [ query, setQuery ] = useState( '' );
		const [ loading, setLoading ] = useState( false );
		const [ results, setResults ] = useState< typeof URLS >( [] );
		const timeoutRef = useRef< ReturnType< typeof setTimeout > >( null );

		return (
			<Autocomplete.Root
				{ ...args }
				items={ results }
				value={ query }
				onValueChange={ ( newValue, ...changeArgs ) => {
					setQuery( newValue );
					setLoading( true );
					setResults( [] );
					if ( timeoutRef.current ) {
						clearTimeout( timeoutRef.current );
					}
					timeoutRef.current = setTimeout( () => {
						setResults(
							URLS.filter( ( item ) =>
								item.value
									.toLowerCase()
									.includes( newValue.toLowerCase() )
							)
						);
						setLoading( false );
					}, 2000 );
					args.onValueChange?.( newValue, ...changeArgs );
				} }
			>
				<Autocomplete.Input
					aria-label="URL"
					placeholder="Enter a URL"
				/>
				<Autocomplete.Popup>
					<Autocomplete.Status>
						{ loading ? (
							<Autocomplete.LoadingIndicator />
						) : (
							<HiddenResultCount />
						) }
					</Autocomplete.Status>
					<Autocomplete.Empty>
						{ loading ? null : 'No matching items.' }
					</Autocomplete.Empty>
					<Autocomplete.List>
						<Autocomplete.ListBody>
							<Autocomplete.Collection>
								{ ( item: FixtureItem ) => (
									<Autocomplete.Item
										key={ item.id }
										value={ item }
									>
										<Autocomplete.ItemLabel>
											{ item.value }
										</Autocomplete.ItemLabel>
									</Autocomplete.Item>
								) }
							</Autocomplete.Collection>
						</Autocomplete.ListBody>
					</Autocomplete.List>
				</Autocomplete.Popup>
			</Autocomplete.Root>
		);
	},
};

/**
 * The suggestion list can be rendered inline by enabling `inline` and `open`.
 *
 * To keep the items clear of a classic scrollbar, give `Autocomplete.ListBody` an
 * inline-end padding. Also set `scrollbar-gutter: stable` on it, so that the
 * items keep their width when the scrollbar appears or disappears.
 */
export const Inline: Story = {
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
		items: COMMANDS,
		inline: true,
		open: true,
	},
	render: function Template( args ) {
		const [ value, setValue ] = useState( '' );

		return (
			<Autocomplete.Root
				{ ...args }
				value={ value }
				onValueChange={ ( newValue, ...changeArgs ) => {
					setValue( newValue );
					args.onValueChange?.( newValue, ...changeArgs );
				} }
			>
				<Autocomplete.Input
					aria-label="Command"
					placeholder="Type a command"
				/>
				<div style={ { marginTop: 8 } }>
					<Autocomplete.Empty>No commands found.</Autocomplete.Empty>
					<Autocomplete.List>
						<Autocomplete.ListBody
							style={ {
								maxHeight: 200,
								scrollbarGutter: 'stable',
								paddingInlineEnd:
									'var(--wpds-dimension-padding-xs)',
							} }
						>
							<Autocomplete.Collection>
								{ ( command: FixtureItem ) => (
									<Autocomplete.Item
										key={ command.id }
										value={ command }
									>
										<Autocomplete.ItemLabel>
											{ command.value }
										</Autocomplete.ItemLabel>
									</Autocomplete.Item>
								) }
							</Autocomplete.Collection>
						</Autocomplete.ListBody>
					</Autocomplete.List>
				</div>
			</Autocomplete.Root>
		);
	},
};

/**
 * Wrap `Autocomplete.Input` in `Autocomplete.InputGroup` when it has a prefix or
 * suffix, so that the popup aligns with the whole field.
 *
 * Avoid adding a clear button in most cases. See the
 * [Usage Guidelines](?path=/docs/design-system-components-form-primitives-autocomplete--usage-guidelines)
 * for the reasons and exceptions.
 */
export const WithSearchIcon: Story = {
	args: {
		items: COMMANDS,
		children: [
			<Autocomplete.InputGroup key="inputGroup">
				<Autocomplete.Input
					aria-label="Search commands"
					placeholder="Search commands"
					render={
						<Input
							prefix={
								<InputLayout.Slot padding="minimal">
									<Icon icon={ search } />
								</InputLayout.Slot>
							}
						/>
					}
				/>
			</Autocomplete.InputGroup>,
			<Autocomplete.Popup key="popup">
				<Autocomplete.Empty>No matching items.</Autocomplete.Empty>
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( item: FixtureItem ) => (
								<Autocomplete.Item
									key={ item.id }
									value={ item }
								>
									<Autocomplete.ItemLabel>
										{ item.value }
									</Autocomplete.ItemLabel>
								</Autocomplete.Item>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>,
		],
	},
};

/**
 * Experimental: Inline autocomplete triggered by `@`.
 */
export const InlineMentionAutocomplete: Story = {
	render: function Template( args ) {
		const inputRef = useRef< HTMLInputElement >( null );
		const [ value, setValue ] = useState( '' );
		const [ open, setOpen ] = useState( false );
		const [ filteredItems, setFilteredItems ] = useState< FixtureItem[] >(
			[]
		);
		const triggerInfo = useRef< {
			offset: number;
			query: string;
		} | null >( null );

		function findTrigger( text: string, caretPos: number ) {
			const textBeforeCaret = text.slice( 0, caretPos );
			const triggerIndex = textBeforeCaret.lastIndexOf( '@' );
			if ( triggerIndex < 0 ) {
				return null;
			}

			const query = textBeforeCaret.slice( triggerIndex + 1 );
			if ( /\s/.test( query ) ) {
				return null;
			}
			if ( triggerIndex > 0 && ! /\s/.test( text[ triggerIndex - 1 ] ) ) {
				return null;
			}

			return { offset: triggerIndex, query };
		}

		function handleValueChange(
			newValue: string,
			details: { reason: string }
		) {
			const trigger = triggerInfo.current;

			if ( details.reason === 'item-press' && trigger ) {
				const before = value.slice( 0, trigger.offset );
				const afterEndPos = trigger.offset + 1 + trigger.query.length;
				const after = value.slice( afterEndPos );
				const needsSpace = after.length > 0 && after[ 0 ] !== ' ';
				const inserted = `@${ newValue }${ needsSpace ? ' ' : '' }`;
				const fullValue = before + inserted + after;

				setValue( fullValue );
				triggerInfo.current = null;
				setOpen( false );

				const caretPos = before.length + inserted.length;
				requestAnimationFrame( () => {
					inputRef.current?.setSelectionRange( caretPos, caretPos );
					inputRef.current?.focus();
				} );
				return;
			}

			setValue( newValue );

			const input = inputRef.current;
			if ( ! input ) {
				return;
			}

			const caretPos = input.selectionStart ?? 0;
			const detected = findTrigger( newValue, caretPos );

			if ( detected ) {
				triggerInfo.current = detected;
				const matches = USERS.filter( ( user ) =>
					user.value
						.toLowerCase()
						.startsWith( detected.query.toLowerCase() )
				);
				setFilteredItems( matches );
				setOpen( matches.length > 0 );
			} else {
				triggerInfo.current = null;
				setOpen( false );
			}
		}

		return (
			<Autocomplete.Root
				items={ USERS }
				value={ value }
				onValueChange={ ( newValue, ...changeArgs ) => {
					handleValueChange( newValue, ...changeArgs );
					args.onValueChange?.( newValue, ...changeArgs );
				} }
				filteredItems={ filteredItems }
				open={ open }
				onOpenChange={ ( nextOpen ) => {
					if ( ! nextOpen ) {
						setOpen( false );
						triggerInfo.current = null;
					}
				} }
				mode="none"
				openOnInputClick={ false }
				autoHighlight
			>
				<Autocomplete.Input
					ref={ inputRef }
					aria-label="Comment"
					placeholder="Type @ to mention someone"
				/>

				<Autocomplete.Popup>
					<Autocomplete.List>
						<Autocomplete.ListBody>
							<Autocomplete.Collection>
								{ ( item: FixtureItem ) => (
									<Autocomplete.Item
										key={ item.id }
										value={ item }
									>
										<Autocomplete.ItemLabel>
											{ item.value }
										</Autocomplete.ItemLabel>
									</Autocomplete.Item>
								) }
							</Autocomplete.Collection>
						</Autocomplete.ListBody>
					</Autocomplete.List>
				</Autocomplete.Popup>
			</Autocomplete.Root>
		);
	},
};

/**
 * Popovers in Gutenberg are managed with explicit z-index values, which can
 * create situations where an autocomplete popup renders below another popover
 * when you want it above.
 *
 * The `--wp-ui-autocomplete-z-index` CSS variable controls the z-index of the
 * `Autocomplete` positioner. Override it either:
 *
 * - **Globally**, by setting the variable on `:root` or `body` (raises every
 *   `Autocomplete` popup in the page), or
 * - **Per instance**, by passing an `Autocomplete.Portal` with a `style` (or
 *   `className`) to `Autocomplete.Popup`'s `portal` prop. The variable cascades
 *   from the portal wrapper to everything rendered inside it.
 *
 * This story demonstrates the per-instance approach.
 */
export const WithCustomZIndex: Story = {
	name: 'With Custom z-index',
	args: {
		items: URLS,
		children: [
			<Autocomplete.Input
				aria-label="URL"
				placeholder="Enter a URL"
				key="input"
			/>,
			<Autocomplete.Popup
				portal={
					<Autocomplete.Portal
						style={ { '--wp-ui-autocomplete-z-index': '9999' } }
					/>
				}
				key="popup"
			>
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( item: FixtureItem ) => (
								<Autocomplete.Item
									key={ item.id }
									value={ item }
								>
									<Autocomplete.ItemLabel>
										{ item.value }
									</Autocomplete.ItemLabel>
								</Autocomplete.Item>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>,
		],
	},
};

/**
 * Renders nothing until typing pauses, so that the live region still changes
 * when the new count is the same as the previous one.
 */
function HiddenGroupedResultCount() {
	const groups = Autocomplete.useFilteredItems< { items: unknown[] } >();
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
 * Suggestions can be organized into labeled groups with `Autocomplete.Group`
 * and `Autocomplete.GroupLabel`.
 *
 * Announce the number of results, because the position announced with each item
 * doesn't tell users the total. See the
 * [Usage Guidelines](?path=/docs/design-system-components-form-primitives-autocomplete--usage-guidelines).
 */
export const Grouped: Story = {
	args: {
		items: GROUPED_COMMANDS,
		children: [
			<Autocomplete.Input
				aria-label="Command"
				placeholder="Type a command"
				key="input"
			/>,
			<Autocomplete.Popup key="popup">
				<Autocomplete.Status>
					<HiddenGroupedResultCount />
				</Autocomplete.Status>
				<Autocomplete.Empty>No matching items.</Autocomplete.Empty>
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( group: FixtureGroup ) => (
								<Autocomplete.Group
									key={ group.label }
									items={ group.items }
								>
									<Autocomplete.GroupLabel>
										{ group.label }
									</Autocomplete.GroupLabel>
									<Autocomplete.Collection>
										{ ( item: FixtureItem ) => (
											<Autocomplete.Item
												key={ item.id }
												value={ item }
											>
												<Autocomplete.ItemLabel>
													{ item.value }
												</Autocomplete.ItemLabel>
											</Autocomplete.Item>
										) }
									</Autocomplete.Collection>
								</Autocomplete.Group>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>,
		],
	},
};

/**
 * Use `Autocomplete.Separator` to set choices apart from each other.
 */
export const WithSeparator: Story = {
	args: {
		items: [ ...COMMANDS.slice( 0, 3 ), { id: 'help', value: 'Get help' } ],
		openOnInputClick: true,
		children: [
			<Autocomplete.Input
				aria-label="Command"
				placeholder="Type a command"
				key="input"
			/>,
			<Autocomplete.Popup key="popup">
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( item: FixtureItem, index: number ) => (
								<Fragment key={ item.id }>
									{ item.id === 'help' && index > 0 && (
										<Autocomplete.Separator />
									) }
									<Autocomplete.Item value={ item }>
										<Autocomplete.ItemLabel>
											{ item.value }
										</Autocomplete.ItemLabel>
									</Autocomplete.Item>
								</Fragment>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>,
		],
	},
};

const EMOJI_COLUMNS = 8;
const EMOJI_TILE_SIZE = 'var(--wpds-dimension-size-lg)';

const emojiPickerRowStyle: CSSProperties = {
	display: 'grid',
	gridTemplateColumns: `repeat(${ EMOJI_COLUMNS }, ${ EMOJI_TILE_SIZE })`,
	gap: 'var(--wpds-dimension-gap-xs)',
	width: 'fit-content',
};

const emojiPickerCellStyle: CSSProperties = {
	display: 'flex',
	alignItems: 'center',
	justifyContent: 'center',
	width: EMOJI_TILE_SIZE,
	aspectRatio: '1 / 1',
	marginInline: 0,
	padding: 'var(--wpds-dimension-padding-xs)',
};

const emojiPickerLabelStyle: CSSProperties = {
	fontSize: 'var(--wpds-typography-font-size-xl)',
};

function chunkItems< T >( items: T[], size: number ): T[][] {
	const rows: T[][] = [];

	for ( let index = 0; index < items.length; index += size ) {
		rows.push( items.slice( index, index + size ) );
	}

	return rows;
}

/**
 * `Autocomplete.Row` groups multiple `Autocomplete.Item` cells into grid rows.
 * Enable `grid` on `Autocomplete.Root` so the listbox uses grid navigation.
 *
 * Announce the number of results, because the position announced with each item
 * doesn't tell users the total. See the
 * [Usage Guidelines](?path=/docs/design-system-components-form-primitives-autocomplete--usage-guidelines).
 */
export const Grid: Story = {
	parameters: {
		// The input keeps focus and arrow keys move through the options, so
		// the scrollable list is reachable by keyboard.
		a11y: {
			config: {
				rules: [
					{ id: 'scrollable-region-focusable', enabled: false },
					// axe flags the focusable ListBody, which is a generic wrapper.
					// The grid still owns its rows.
					{ id: 'aria-required-children', enabled: false },
				],
			},
		},
	},
	args: {
		items: EMOJI_GROUPS,
		inline: true,
		open: true,
		grid: true,
	},
	render: function Template( args ) {
		return (
			<Autocomplete.Root { ...args }>
				<Autocomplete.Input
					aria-label="Search emojis"
					placeholder="Search emojis"
				/>
				<div
					style={ {
						marginTop: 'var(--wpds-dimension-gap-sm)',
					} }
				>
					<Autocomplete.Status>
						<HiddenGroupedResultCount />
					</Autocomplete.Status>
					<Autocomplete.Empty>No matching emojis.</Autocomplete.Empty>
					<Autocomplete.List aria-label="Emojis">
						<Autocomplete.ListBody style={ { maxHeight: 240 } }>
							<Autocomplete.Collection>
								{ (
									group: ( typeof EMOJI_GROUPS )[ number ]
								) => (
									<Autocomplete.Group
										key={ group.value }
										items={ group.items }
									>
										<Autocomplete.GroupLabel>
											{ group.label }
										</Autocomplete.GroupLabel>
										{ chunkItems(
											group.items,
											EMOJI_COLUMNS
										).map( ( row, rowIndex ) => (
											<Autocomplete.Row
												key={ rowIndex }
												style={ emojiPickerRowStyle }
											>
												{ row.map( ( emoji ) => (
													<Autocomplete.Item
														key={ emoji.value }
														value={ emoji }
														aria-label={
															emoji.label
														}
														style={
															emojiPickerCellStyle
														}
													>
														<Autocomplete.ItemLabel
															style={
																emojiPickerLabelStyle
															}
														>
															<span aria-hidden="true">
																{ emoji.emoji }
															</span>
														</Autocomplete.ItemLabel>
													</Autocomplete.Item>
												) ) }
											</Autocomplete.Row>
										) ) }
									</Autocomplete.Group>
								) }
							</Autocomplete.Collection>
						</Autocomplete.ListBody>
					</Autocomplete.List>
				</div>
			</Autocomplete.Root>
		);
	},
};

/**
 * For a searchable picker that opens from a button, render an inline
 * `Autocomplete` inside a `Popover`, not an `Autocomplete.Popup`. To close the
 * popover after a pick, control `open` on `Popover.Root` and set it to `false`
 * from each item's `onClick`. To open the popover somewhere other than its
 * trigger, such as at the caret, pass an `anchor` to `Popover.Positioner`.
 *
 * If the list scrolls, set `scrollbar-gutter: stable` on `Autocomplete.ListBody`
 * to prevent width changes when its scrollbar appears or disappears. To keep
 * the scrollbar clear of the last column, extend the list body into the popover's
 * padding with a negative inline-end margin and the same inline-end padding.
 */
export const InlineInPopover: Story = {
	parameters: {
		// The input keeps focus and arrow keys move through the options, so
		// the scrollable list is reachable by keyboard.
		a11y: {
			config: {
				rules: [
					{ id: 'scrollable-region-focusable', enabled: false },
				],
			},
		},
	},
	args: {
		items: EMOJI_GROUPS,
		inline: true,
		open: true,
		grid: true,
	},
	render: function Template( args ) {
		const [ isPopoverOpen, setIsPopoverOpen ] = useState( false );
		const [ pickedEmoji, setPickedEmoji ] = useState< string >();

		return (
			<>
				<Popover.Root
					open={ isPopoverOpen }
					onOpenChange={ setIsPopoverOpen }
				>
					<Popover.Trigger>Insert emoji</Popover.Trigger>
					<Popover.Popup>
						<VisuallyHidden render={ <Popover.Title /> }>
							Insert emoji
						</VisuallyHidden>
						<Autocomplete.Root { ...args }>
							<Autocomplete.Input
								aria-label="Search emojis"
								placeholder="Search emojis"
							/>
							<div
								style={ {
									marginTop: 'var(--wpds-dimension-gap-sm)',
								} }
							>
								<Autocomplete.Status>
									<HiddenGroupedResultCount />
								</Autocomplete.Status>
								<Autocomplete.Empty>
									No matching emojis.
								</Autocomplete.Empty>
								<Autocomplete.List aria-label="Emojis">
									<Autocomplete.ListBody
										style={ {
											maxHeight: 240,
											scrollbarGutter: 'stable',
											marginInlineEnd:
												'calc(-1 * var(--wpds-dimension-padding-lg))',
											paddingInlineEnd:
												'var(--wpds-dimension-padding-lg)',
										} }
									>
										<Autocomplete.Collection>
											{ (
												group: ( typeof EMOJI_GROUPS )[ number ]
											) => (
												<Autocomplete.Group
													key={ group.value }
													items={ group.items }
												>
													<Autocomplete.GroupLabel>
														{ group.label }
													</Autocomplete.GroupLabel>
													{ chunkItems(
														group.items,
														EMOJI_COLUMNS
													).map(
														( row, rowIndex ) => (
															<Autocomplete.Row
																key={ rowIndex }
																style={
																	emojiPickerRowStyle
																}
															>
																{ row.map(
																	(
																		emoji
																	) => (
																		<Autocomplete.Item
																			key={
																				emoji.value
																			}
																			value={
																				emoji
																			}
																			aria-label={
																				emoji.label
																			}
																			style={
																				emojiPickerCellStyle
																			}
																			onClick={ () => {
																				setPickedEmoji(
																					emoji.emoji
																				);
																				setIsPopoverOpen(
																					false
																				);
																			} }
																		>
																			<Autocomplete.ItemLabel
																				style={
																					emojiPickerLabelStyle
																				}
																			>
																				<span aria-hidden="true">
																					{
																						emoji.emoji
																					}
																				</span>
																			</Autocomplete.ItemLabel>
																		</Autocomplete.Item>
																	)
																) }
															</Autocomplete.Row>
														)
													) }
												</Autocomplete.Group>
											) }
										</Autocomplete.Collection>
									</Autocomplete.ListBody>
								</Autocomplete.List>
							</div>
						</Autocomplete.Root>
					</Popover.Popup>
				</Popover.Root>
				<p>Picked emoji: { pickedEmoji ?? 'None' }</p>
			</>
		);
	},
};

/**
 * Use `width` on `Autocomplete.Popup` to constrain the popup relative to a narrow anchor.
 */
export const PopupWidth: Story = {
	decorators: [ narrowContainerDecorator ],
	args: {
		items: longLabelPopupItems.map( ( item ) => item.label ),
	},
	render: ( args ) => (
		<Autocomplete.Root { ...args }>
			<Autocomplete.Input aria-label="Label" />
			<Autocomplete.Popup width="sm">
				<Autocomplete.List>
					<Autocomplete.ListBody>
						<Autocomplete.Collection>
							{ ( item: string ) => (
								<Autocomplete.Item key={ item } value={ item }>
									<Autocomplete.ItemLabel>
										{ item }
									</Autocomplete.ItemLabel>
								</Autocomplete.Item>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>
		</Autocomplete.Root>
	),
};
