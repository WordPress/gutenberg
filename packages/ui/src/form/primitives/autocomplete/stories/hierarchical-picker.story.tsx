import type { Meta, StoryObj } from '@storybook/react-vite';
import { Autocomplete as BaseAutocomplete } from '@base-ui/react/autocomplete';
import type { ComponentType, CSSProperties } from 'react';
import { Fragment, useId, useState } from '@wordpress/element';
import { check, chevronRight, reset, search } from '@wordpress/icons';
import * as Autocomplete from '../index';
import { Icon } from '../../../../icon';
import { Text } from '../../../../text';
import { VisuallyHidden } from '../../../../visually-hidden';
import { Input } from '../../input';
import { InputLayout } from '../../input-layout';
import { CATEGORY_TREE, type FixtureTreeItem } from './fixtures';

const meta: Meta< typeof Autocomplete.Root > = {
	title: 'Components/@wordpress-ui/Form/Primitives/Autocomplete/Hierarchical Picker',
	id: 'design-system-components-form-primitives-autocomplete-hierarchical-picker',
	tags: [ '!autodocs' ],
	component: Autocomplete.Root,
	parameters: {
		controls: { disable: true },
	},
	decorators: [
		( Story ) => (
			<div style={ { maxWidth: 320 } }>
				<Story />
			</div>
		),
	],
};
export default meta;

type Story = StoryObj< typeof Autocomplete.Root >;

type CheckedState = 'checked' | 'mixed' | 'unchecked';

interface PickerAction {
	id: string;
	item: FixtureTreeItem;
	action: 'toggle' | 'browse';
}

interface HeaderAction {
	id: string;
}

type PickerValue = PickerAction | HeaderAction;

function flattenTree( items: FixtureTreeItem[] ): FixtureTreeItem[] {
	return items.flatMap( ( item ) => [
		item,
		...flattenTree( item.children ?? [] ),
	] );
}

const ALL_ITEMS = flattenTree( CATEGORY_TREE );

const PARENT_BY_ID = new Map(
	ALL_ITEMS.flatMap( ( parent ) =>
		( parent.children ?? [] ).map( ( child ) => [ child.id, parent ] )
	)
);

// Base UI resolves a highlighted cell to `items[ domIndex ]`, so each item's
// actions must be in the same order as its cells in the DOM.
const ACTIONS_BY_ID = new Map(
	ALL_ITEMS.map( ( item ): [ string, PickerAction[] ] => [
		item.id,
		[
			{ id: `${ item.id }-toggle`, item, action: 'toggle' },
			...( item.children?.length
				? [
						{
							id: `${ item.id }-browse`,
							item,
							action: 'browse' as const,
						},
					]
				: [] ),
		],
	] )
);

const ALL_CATEGORIES_CRUMB: HeaderAction = { id: 'crumb-all' };
const CRUMB_BY_ID = new Map(
	ALL_ITEMS.map( ( item ): [ string, HeaderAction ] => [
		item.id,
		{ id: `${ item.id }-crumb` },
	] )
);
const SELECT_ALL_ACTION: HeaderAction = { id: 'select-all' };
const CLEAR_ALL_ACTION: HeaderAction = { id: 'clear-all' };

function getAncestors( item: FixtureTreeItem ): FixtureTreeItem[] {
	const parent = PARENT_BY_ID.get( item.id );
	return parent ? [ ...getAncestors( parent ), parent ] : [];
}

function getBranchIds( item: FixtureTreeItem ): string[] {
	return [ item.id, ...( item.children ?? [] ).flatMap( getBranchIds ) ];
}

function getCheckedState(
	item: FixtureTreeItem,
	topmostSelectedIds: string[]
): CheckedState {
	if (
		[ ...getAncestors( item ), item ].some( ( node ) =>
			topmostSelectedIds.includes( node.id )
		)
	) {
		return 'checked';
	}

	if ( ! item.children?.length ) {
		return 'unchecked';
	}

	const childStates = item.children.map( ( child ) =>
		getCheckedState( child, topmostSelectedIds )
	);

	if ( childStates.every( ( state ) => state === 'checked' ) ) {
		return 'checked';
	}

	return childStates.some( ( state ) => state !== 'unchecked' )
		? 'mixed'
		: 'unchecked';
}

function applyChecked(
	topmostSelectedIds: string[],
	item: FixtureTreeItem,
	checked: boolean
): string[] {
	const ancestors = getAncestors( item );
	const selectedAncestorIndex = ancestors.findIndex( ( ancestor ) =>
		topmostSelectedIds.includes( ancestor.id )
	);

	if ( selectedAncestorIndex !== -1 ) {
		if ( checked ) {
			return topmostSelectedIds;
		}

		const path = [ ...ancestors, item ];
		const siblingIds = ancestors
			.slice( selectedAncestorIndex )
			.flatMap( ( ancestor, index ) =>
				( ancestor.children ?? [] )
					.filter(
						( child ) =>
							child !== path[ selectedAncestorIndex + index + 1 ]
					)
					.map( ( child ) => child.id )
			);

		return [
			...topmostSelectedIds.filter(
				( id ) => id !== ancestors[ selectedAncestorIndex ].id
			),
			...siblingIds,
		];
	}

	const branchIds = getBranchIds( item );
	const nextSelectedIds = topmostSelectedIds.filter(
		( id ) => ! branchIds.includes( id )
	);

	return checked ? [ ...nextSelectedIds, item.id ] : nextSelectedIds;
}

function matchesQuery( item: FixtureTreeItem, query: string ) {
	return [ ...getAncestors( item ), item ].some( ( node ) =>
		node.value.toLowerCase().includes( query )
	);
}

const CHECKED_STATE_LABELS: Record< CheckedState, string > = {
	checked: 'selected',
	mixed: 'partially selected',
	unchecked: 'not selected',
};

const popupTitleStyle: CSSProperties = {
	paddingBlockStart: 'var(--wpds-dimension-padding-md)',
	paddingInline: 'var(--wpds-dimension-padding-md)',
};

const listStyle: CSSProperties = {
	gridTemplateRows: 'auto minmax(0, 1fr) auto',
	gridTemplateAreas: '"header" "scrollable" "footer"',
};

const listHeaderStyle: CSSProperties = {
	gridArea: 'header',
	paddingBlock: 'var(--wp-ui-popup-padding)',
	borderBlockEnd:
		'var(--wpds-border-width-xs) solid var(--wpds-color-stroke-surface-neutral)',
};

const headerRowStyle: CSSProperties = {
	display: 'flex',
	flexWrap: 'wrap',
	alignItems: 'center',
};

const crumbSeparatorStyle: CSSProperties = {
	color: 'var(--wpds-color-foreground-content-neutral-weak)',
};

const currentCrumbStyle: CSSProperties = {
	paddingInline: 'var(--wpds-dimension-padding-md)',
};

const summaryStyle: CSSProperties = {
	marginInlineStart: 'auto',
	paddingInline: 'var(--wpds-dimension-padding-md)',
	color: 'var(--wpds-color-foreground-content-neutral-weak)',
};

const rowStyle: CSSProperties = {
	display: 'flex',
};

const checkboxCellStyle: CSSProperties = {
	flexShrink: 0,
	justifyContent: 'center',
	width: 'var(--wpds-dimension-size-md)',
	marginInlineEnd: 0,
	paddingInline: 0,
};

const labelCellStyle: CSSProperties = {
	display: 'grid',
	gridTemplateColumns: 'minmax(0, 1fr)',
	flex: 1,
	minWidth: 0,
};

const leafLabelCellStyle: CSSProperties = {
	...labelCellStyle,
	alignItems: 'center',
	minHeight: 'var(--wpds-dimension-size-md)',
	marginInline: 'var(--wp-ui-popup-padding)',
	paddingBlock: 'var(--wpds-dimension-padding-xs)',
	paddingInline: 'var(--wpds-dimension-padding-sm)',
	color: 'var(--wpds-color-foreground-interactive-neutral)',
};

const labelLayoutStyle: CSSProperties = {
	display: 'flex',
	alignItems: 'center',
	gap: 'var(--wpds-dimension-gap-xs)',
};

const countStyle: CSSProperties = {
	marginInlineStart: 'auto',
};

const weakTextStyle: CSSProperties = {
	color: 'var(--wpds-color-foreground-content-neutral-weak)',
};

const chevronSpacerStyle: CSSProperties = {
	flexShrink: 0,
	width: 16,
};

const checkboxStyle: CSSProperties = {
	position: 'relative',
	display: 'block',
	flexShrink: 0,
	width: 'var(--wpds-dimension-size-2xs)',
	aspectRatio: 1,
	boxSizing: 'border-box',
	borderRadius: 'min(var(--wpds-border-radius-sm), 2px)',
	border: 'var(--wpds-border-width-xs) solid var(--wpds-color-stroke-interactive-neutral)',
	backgroundColor: 'var(--wpds-color-background-interactive-neutral)',
};

const checkboxCheckedStyle: CSSProperties = {
	...checkboxStyle,
	borderColor: 'transparent',
	backgroundColor: 'var(--wpds-color-background-interactive-brand-strong)',
	color: 'var(--wpds-color-foreground-interactive-brand-strong)',
};

const checkboxIconStyle: CSSProperties = {
	position: 'absolute',
	inset: 'calc(0px - var(--wpds-border-width-xs))',
};

function CheckboxIndicator( {
	checkedState,
	style,
}: {
	checkedState: CheckedState;
	style?: CSSProperties;
} ) {
	return (
		<span
			aria-hidden="true"
			style={ {
				...( checkedState === 'unchecked'
					? checkboxStyle
					: checkboxCheckedStyle ),
				...style,
			} }
		>
			{ checkedState !== 'unchecked' && (
				<Icon
					icon={ checkedState === 'mixed' ? reset : check }
					viewBox="4 4 16 16"
					size={ 16 }
					style={ checkboxIconStyle }
				/>
			) }
		</span>
	);
}

function RowLabel( {
	item,
	hasChevron,
	isHighlighted = false,
}: {
	item: FixtureTreeItem;
	hasChevron: boolean;
	isHighlighted?: boolean;
} ) {
	return (
		<>
			{ item.value }
			<span
				style={
					isHighlighted
						? countStyle
						: { ...countStyle, ...weakTextStyle }
				}
			>
				{ item.count }
			</span>
			{ hasChevron ? (
				<Icon icon={ chevronRight } size={ 16 } />
			) : (
				<span style={ chevronSpacerStyle } />
			) }
		</>
	);
}

interface PickerRowProps {
	item: FixtureTreeItem;
	checkedState: CheckedState;
	toggleAction: PickerAction;
	browseAction?: PickerAction;
	pathLabel?: string;
	pathId: string;
	isBrowseHighlighted: boolean;
	onToggle: () => void;
	onBrowse: () => void;
}

function UIPickerRow( {
	item,
	checkedState,
	toggleAction,
	browseAction,
	pathLabel,
	pathId,
	isBrowseHighlighted,
	onToggle,
	onBrowse,
}: PickerRowProps ) {
	return (
		<Autocomplete.Row style={ rowStyle }>
			<Autocomplete.Item
				value={ toggleAction }
				aria-label={ `${ item.value }, ${ CHECKED_STATE_LABELS[ checkedState ] }` }
				aria-describedby={ pathLabel ? pathId : undefined }
				style={ checkboxCellStyle }
				onClick={ onToggle }
			>
				<Autocomplete.ItemLabel>
					<CheckboxIndicator checkedState={ checkedState } />
				</Autocomplete.ItemLabel>
			</Autocomplete.Item>
			{ browseAction ? (
				<Autocomplete.Item
					value={ browseAction }
					aria-label={ `Browse ${ item.value }` }
					style={ labelCellStyle }
					onClick={ onBrowse }
				>
					<Autocomplete.ItemLabel style={ labelLayoutStyle }>
						<RowLabel
							item={ item }
							hasChevron
							isHighlighted={ isBrowseHighlighted }
						/>
					</Autocomplete.ItemLabel>
					{ !! pathLabel && (
						<Autocomplete.ItemDescription id={ pathId }>
							{ pathLabel }
						</Autocomplete.ItemDescription>
					) }
				</Autocomplete.Item>
			) : (
				<div aria-hidden="true" style={ leafLabelCellStyle }>
					<Text variant="body-md" style={ labelLayoutStyle }>
						<RowLabel item={ item } hasChevron={ false } />
					</Text>
					{ pathLabel && (
						<Text
							id={ pathId }
							variant="body-sm"
							style={ weakTextStyle }
						>
							{ pathLabel }
						</Text>
					) }
				</div>
			) }
		</Autocomplete.Row>
	);
}

const baseRowStyle: CSSProperties = {
	display: 'flex',
	gap: 'var(--wp-ui-popup-padding)',
	marginInline: 'var(--wp-ui-popup-padding)',
};

const baseCellStyle = {
	'--_picker-weak-color': 'var(--wpds-color-foreground-content-neutral-weak)',
	display: 'flex',
	alignItems: 'center',
	gap: 'var(--wpds-dimension-gap-xs)',
	minWidth: 0,
	minHeight: 'var(--wpds-dimension-size-md)',
	paddingBlock: 'var(--wpds-dimension-padding-xs)',
	paddingInline: 'var(--wpds-dimension-padding-sm)',
	borderRadius: 'var(--wpds-border-radius-sm)',
	lineHeight: 'var(--wpds-typography-line-height-xs)',
	userSelect: 'none',
} as CSSProperties;

const baseHighlightedCellStyle = {
	'--_picker-weak-color': 'currentColor',
	'--_picker-checkbox-outline':
		'var(--wpds-border-width-xs) solid currentColor',
	backgroundColor:
		'var(--wpds-color-background-interactive-brand-strong-active)',
	color: 'var(--wpds-color-foreground-interactive-brand-strong-active)',
	outline: 'var(--wpds-border-width-focus) solid transparent',
	outlineOffset: 'calc(-1 * var(--wpds-border-width-focus))',
} as CSSProperties;

const baseDisabledCellStyle: CSSProperties = {
	color: 'var(--wpds-color-foreground-interactive-neutral-disabled)',
};

const baseHighlightedDisabledCellStyle: CSSProperties = {
	outline:
		'var(--wpds-border-width-focus) solid var(--wpds-color-stroke-focus)',
	outlineOffset: 'calc(-1 * var(--wpds-border-width-focus))',
};

function getBaseCellStyle(
	layout: CSSProperties
): ( state: BaseAutocomplete.Item.State ) => CSSProperties {
	return ( state ) => {
		if ( state.disabled ) {
			return {
				...baseCellStyle,
				...layout,
				...baseDisabledCellStyle,
				...( state.highlighted && baseHighlightedDisabledCellStyle ),
			};
		}

		return {
			...baseCellStyle,
			cursor: 'var(--wpds-cursor-control)',
			...layout,
			...( state.highlighted && baseHighlightedCellStyle ),
		};
	};
}

const headerCellStyle: CSSProperties = {
	color: 'var(--wpds-color-foreground-interactive-brand)',
};

const baseHeaderCellStyle = getBaseCellStyle( {
	...headerCellStyle,
	marginInline: 'var(--wp-ui-popup-padding)',
} );

const baseCheckboxCellStyle = getBaseCellStyle( {
	flexShrink: 0,
	justifyContent: 'center',
	width: 'var(--wpds-dimension-size-md)',
	paddingInline: 0,
} );

const baseLabelCellStyle = getBaseCellStyle( { flex: 1 } );

const baseCheckboxOutlineStyle: CSSProperties = {
	outline: 'var(--_picker-checkbox-outline, none)',
	outlineOffset: 'var(--wpds-border-width-xs)',
};

const baseTextStyle: CSSProperties = {
	display: 'flex',
	flexDirection: 'column',
	flex: 1,
	minWidth: 0,
};

const baseWeakTextStyle: CSSProperties = {
	color: 'var(--_picker-weak-color)',
};

const baseDescriptionStyle: CSSProperties = {
	...baseWeakTextStyle,
	fontSize: 'var(--wpds-typography-font-size-sm)',
};

function BaseRowContent( {
	item,
	pathLabel,
	pathId,
	hasChevron,
}: Pick< PickerRowProps, 'item' | 'pathLabel' | 'pathId' > & {
	hasChevron: boolean;
} ) {
	return (
		<>
			<span style={ baseTextStyle }>
				<span>{ item.value }</span>
				{ pathLabel && (
					<span id={ pathId } style={ baseDescriptionStyle }>
						{ pathLabel }
					</span>
				) }
			</span>
			<span style={ baseWeakTextStyle }>{ item.count }</span>
			{ hasChevron ? (
				<Icon icon={ chevronRight } size={ 16 } />
			) : (
				<span style={ chevronSpacerStyle } />
			) }
		</>
	);
}

function BaseUIPickerRow( {
	item,
	checkedState,
	toggleAction,
	browseAction,
	pathLabel,
	pathId,
	onToggle,
	onBrowse,
}: PickerRowProps ) {
	return (
		<Autocomplete.Row style={ baseRowStyle }>
			<BaseAutocomplete.Item
				value={ toggleAction }
				aria-label={ `${ item.value }, ${ CHECKED_STATE_LABELS[ checkedState ] }` }
				aria-describedby={ pathLabel ? pathId : undefined }
				style={ baseCheckboxCellStyle }
				onClick={ onToggle }
			>
				<CheckboxIndicator
					checkedState={ checkedState }
					style={ baseCheckboxOutlineStyle }
				/>
			</BaseAutocomplete.Item>
			{ browseAction ? (
				<BaseAutocomplete.Item
					value={ browseAction }
					aria-label={ `Browse ${ item.value }` }
					aria-describedby={ pathLabel ? pathId : undefined }
					style={ baseLabelCellStyle }
					onClick={ onBrowse }
				>
					<BaseRowContent
						item={ item }
						pathLabel={ pathLabel }
						pathId={ pathId }
						hasChevron
					/>
				</BaseAutocomplete.Item>
			) : (
				<div aria-hidden="true" style={ { ...baseCellStyle, flex: 1 } }>
					<BaseRowContent
						item={ item }
						pathLabel={ pathLabel }
						pathId={ pathId }
						hasChevron={ false }
					/>
				</div>
			) }
		</Autocomplete.Row>
	);
}

interface HeaderCellProps {
	action: HeaderAction;
	label: string;
	disabled?: boolean;
	isHighlighted: boolean;
	onClick: () => void;
}

function UIHeaderCell( {
	action,
	label,
	disabled,
	isHighlighted,
	onClick,
}: HeaderCellProps ) {
	return (
		<Autocomplete.Item
			value={ action }
			disabled={ disabled }
			style={ disabled || isHighlighted ? undefined : headerCellStyle }
			onClick={ onClick }
		>
			<Autocomplete.ItemLabel>{ label }</Autocomplete.ItemLabel>
		</Autocomplete.Item>
	);
}

function BaseUIHeaderCell( {
	action,
	label,
	disabled,
	onClick,
}: HeaderCellProps ) {
	return (
		<BaseAutocomplete.Item
			value={ action }
			disabled={ disabled }
			style={ baseHeaderCellStyle }
			onClick={ onClick }
		>
			{ label }
		</BaseAutocomplete.Item>
	);
}

interface PickerParts {
	Row: ComponentType< PickerRowProps >;
	HeaderCell: ComponentType< HeaderCellProps >;
}

const UI_PARTS: PickerParts = { Row: UIPickerRow, HeaderCell: UIHeaderCell };

const BASE_UI_PARTS: PickerParts = {
	Row: BaseUIPickerRow,
	HeaderCell: BaseUIHeaderCell,
};

function HierarchicalPicker( {
	parts: { Row, HeaderCell },
}: {
	parts: PickerParts;
} ) {
	const descriptionIdPrefix = useId();
	const [ query, setQuery ] = useState( '' );
	const [ path, setPath ] = useState< FixtureTreeItem[] >( [] );
	const [ topmostSelectedIds, setTopmostSelectedIds ] = useState< string[] >(
		[]
	);
	const [ highlightedAction, setHighlightedAction ] =
		useState< PickerValue >();

	const normalizedQuery = query.trim().toLowerCase();
	const isSearching = normalizedQuery.length > 0;
	const currentNode = path.at( -1 );
	const visibleItems = isSearching
		? ALL_ITEMS.filter( ( item ) => matchesQuery( item, normalizedQuery ) )
		: ( currentNode?.children ?? CATEGORY_TREE );
	const visibleCheckedStates = visibleItems.map( ( item ) =>
		getCheckedState( item, topmostSelectedIds )
	);
	const crumbs =
		currentNode && ! isSearching
			? [
					{
						action: ALL_CATEGORIES_CRUMB,
						label: 'All categories',
						path: [],
					},
					...path.slice( 0, -1 ).map( ( node, index ) => ( {
						action: CRUMB_BY_ID.get( node.id )!,
						label: node.value,
						path: path.slice( 0, index + 1 ),
					} ) ),
				]
			: [];
	const hasRows = visibleItems.length > 0;
	const headerActions = [
		...crumbs.map( ( crumb ) => crumb.action ),
		...( hasRows ? [ SELECT_ALL_ACTION, CLEAR_ALL_ACTION ] : [] ),
	];
	const visibleActions: PickerValue[] = [
		...headerActions,
		...visibleItems.flatMap(
			( item ) => ACTIONS_BY_ID.get( item.id ) ?? []
		),
	];

	function browseTo( nextPath: FixtureTreeItem[] ) {
		setPath( nextPath );
		setQuery( '' );
	}

	function setVisibleChecked( checked: boolean ) {
		setTopmostSelectedIds( ( currentSelectedIds ) =>
			visibleItems.reduce(
				( nextSelectedIds, item ) =>
					applyChecked( nextSelectedIds, item, checked ),
				currentSelectedIds
			)
		);
	}

	const isChecked = ( item?: FixtureTreeItem ) =>
		!! item && getCheckedState( item, topmostSelectedIds ) === 'checked';
	const selectedCount = ALL_ITEMS.filter(
		( item ) =>
			isChecked( item ) && ! isChecked( PARENT_BY_ID.get( item.id ) )
	).length;
	const selectionSummary =
		selectedCount === 0
			? 'No categories selected'
			: `${ selectedCount } ${
					selectedCount === 1 ? 'category' : 'categories'
				} selected`;

	let title: string | undefined;
	if ( isSearching ) {
		title = `Results for “${ query.trim() }”`;
	} else if ( ! currentNode ) {
		title = 'All categories';
	}

	return (
		<Autocomplete.Root
			items={ visibleActions }
			mode="none"
			grid
			openOnInputClick
			value={ query }
			itemToStringValue={ ( value: PickerValue ) => value.id }
			onItemHighlighted={ setHighlightedAction }
			onValueChange={ ( nextValue, eventDetails ) => {
				if ( eventDetails.reason === 'item-press' ) {
					return;
				}
				setQuery( nextValue );
			} }
			onOpenChange={ ( nextOpen, eventDetails ) => {
				if ( ! nextOpen && eventDetails.reason === 'item-press' ) {
					eventDetails.cancel();
				}
			} }
		>
			<Autocomplete.InputGroup>
				<Autocomplete.Input
					aria-label="Categories"
					placeholder="Search or browse categories"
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
			</Autocomplete.InputGroup>
			<Autocomplete.Popup width="md">
				{ title && (
					<Text variant="body-md" style={ popupTitleStyle }>
						{ title }
					</Text>
				) }
				<Autocomplete.Status>
					<VisuallyHidden>{ selectionSummary }</VisuallyHidden>
				</Autocomplete.Status>
				<Autocomplete.Empty>No matching categories.</Autocomplete.Empty>
				<Autocomplete.List
					aria-label={
						isSearching
							? 'Matching categories'
							: ( currentNode?.value ?? 'All categories' )
					}
					style={ listStyle }
				>
					{ headerActions.length > 0 && (
						<div style={ listHeaderStyle }>
							{ currentNode && crumbs.length > 0 && (
								<Autocomplete.Row style={ headerRowStyle }>
									{ crumbs.map( ( crumb ) => (
										<Fragment key={ crumb.action.id }>
											<HeaderCell
												action={ crumb.action }
												isHighlighted={
													highlightedAction ===
													crumb.action
												}
												label={ crumb.label }
												onClick={ () =>
													browseTo( crumb.path )
												}
											/>
											<span
												aria-hidden="true"
												style={ crumbSeparatorStyle }
											>
												/
											</span>
										</Fragment>
									) ) }
									<span
										aria-hidden="true"
										style={ currentCrumbStyle }
									>
										{ currentNode.value }
									</span>
								</Autocomplete.Row>
							) }
							{ hasRows && (
								<Autocomplete.Row style={ headerRowStyle }>
									<HeaderCell
										action={ SELECT_ALL_ACTION }
										isHighlighted={
											highlightedAction ===
											SELECT_ALL_ACTION
										}
										label={
											isSearching
												? 'Select matches'
												: 'Select all'
										}
										disabled={ visibleCheckedStates.every(
											( state ) => state === 'checked'
										) }
										onClick={ () =>
											setVisibleChecked( true )
										}
									/>
									<HeaderCell
										action={ CLEAR_ALL_ACTION }
										isHighlighted={
											highlightedAction ===
											CLEAR_ALL_ACTION
										}
										label={
											isSearching
												? 'Clear matches'
												: 'Clear all'
										}
										disabled={ visibleCheckedStates.every(
											( state ) => state === 'unchecked'
										) }
										onClick={ () =>
											setVisibleChecked( false )
										}
									/>
									<span
										aria-hidden="true"
										style={ summaryStyle }
									>
										{ selectionSummary }
									</span>
								</Autocomplete.Row>
							) }
						</div>
					) }
					<Autocomplete.ListBody>
						{ visibleItems.map( ( item, index ) => {
							const checkedState = visibleCheckedStates[ index ];
							const [ toggleAction, browseAction ] =
								ACTIONS_BY_ID.get( item.id ) ?? [];
							const ancestors = getAncestors( item );
							const pathLabel =
								isSearching && ancestors.length
									? ancestors
											.map( ( node ) => node.value )
											.join( ' › ' )
									: undefined;
							const pathId = `${ descriptionIdPrefix }-${ item.id }`;

							return (
								<Row
									key={ item.id }
									item={ item }
									checkedState={ checkedState }
									toggleAction={ toggleAction }
									browseAction={ browseAction }
									pathLabel={ pathLabel }
									pathId={ pathId }
									isBrowseHighlighted={
										!! browseAction &&
										highlightedAction === browseAction
									}
									onToggle={ () =>
										setTopmostSelectedIds(
											( currentSelectedIds ) =>
												applyChecked(
													currentSelectedIds,
													item,
													checkedState !== 'checked'
												)
										)
									}
									onBrowse={ () =>
										browseTo( [ ...ancestors, item ] )
									}
								/>
							);
						} ) }
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</Autocomplete.Popup>
		</Autocomplete.Root>
	);
}

/**
 * A feasibility study for a hierarchical, multi-select category picker built
 * from the Autocomplete primitives. It is not a recommended pattern yet.
 *
 * Each row is an `Autocomplete.Row` in a grid. Its first cell toggles the
 * category and shows a checked, mixed, or unchecked state. Branches have a
 * second cell that browses into the category. Leaves have a non-interactive
 * label in its place. While searching, the list shows matches from every level
 * with their path. An item matches when its own name or the name of one of its
 * ancestors contains the query, so searching for a branch also lists everything
 * under it.
 */
export const Default: Story = {
	render: function Template() {
		return <HierarchicalPicker parts={ UI_PARTS } />;
	},
};

/**
 * The same picker, with each cell rendered by Base UI's unstyled
 * `Autocomplete.Item` instead of `Autocomplete.Item` from this package. The
 * cells take any content and style themselves from the item state, so they
 * need no `ItemLabel`, layout overrides, or highlight tracking. In exchange,
 * the story re-creates the item's layout, highlight, and forced-colors styles.
 */
export const WithBaseUIItems: Story = {
	render: function Template() {
		return <HierarchicalPicker parts={ BASE_UI_PARTS } />;
	},
};
