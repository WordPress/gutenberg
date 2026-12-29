import clsx from 'clsx';
import { forwardRef, useId, useRef, useState } from '@wordpress/element';
import { __, _n, isRTL, sprintf } from '@wordpress/i18n';
import { Stack } from '../../../stack';
import { VisuallyHidden } from '../../../visually-hidden';
import defenseStyles from '../../../utils/css/global-css-defense.module.css';
import focusStyles from '../../../utils/css/focus.module.scss';
import * as Combobox from '../combobox';
import { ITEM_POPUP_POSITIONER_PROPS } from '../constants';
import { InputLayout } from '../input-layout';
import { SearchableResults } from '../searchable-results';
import styles from './style.module.css';
import { warnSearchableChipSelectProps } from './dev-warnings';
import type { Item, SearchableChipSelectProps } from './types';

function getChipsToolbarLabel( selectedCount: number ): string | undefined {
	if ( selectedCount === 0 ) {
		return undefined;
	}
	return __( 'Selected items' );
}

function getInputSelectionHint( selectedCount: number ): string | undefined {
	if ( selectedCount === 0 ) {
		return undefined;
	}

	return sprintf(
		/* translators: 1: number of selected items. 2: arrow key name ("Left Arrow" or "Right Arrow"). */
		_n(
			'%1$d item selected. From the start of the input, press %2$s to move to the selected item.',
			'%1$d items selected. From the start of the input, press %2$s to move to the selected items.',
			selectedCount
		),
		selectedCount,
		isRTL() ? __( 'Right Arrow' ) : __( 'Left Arrow' )
	);
}

/**
 * Picks the side of the popup from the space a full list needs, rather than
 * from the size of the content at that moment. Otherwise a short loading
 * status opens below the field, and the popup then jumps above it once the
 * results arrive.
 */
function getPopupSide( anchor: HTMLElement ): 'top' | 'bottom' {
	const viewportHeight = anchor.ownerDocument.documentElement.clientHeight;
	const { top, bottom } = anchor.getBoundingClientRect();
	const { sideOffset, collisionPadding } = ITEM_POPUP_POSITIONER_PROPS;
	const spaceAbove = top - sideOffset - collisionPadding;
	const spaceBelow = viewportHeight - bottom - sideOffset - collisionPadding;
	// Keep in sync with the popup's `max-height` in `item-popup.module.scss`.
	const fullHeight = Math.min( 480, viewportHeight * 0.6 );

	return spaceBelow < fullHeight && spaceAbove > spaceBelow
		? 'top'
		: 'bottom';
}

/**
 * A low-level primitive for a searchable multi-selection field with chips, with
 * support for a creatable footer action. Prefer `SearchableChipSelectControl`
 * when using with a standard label and description.
 */
export const SearchableChipSelect = forwardRef<
	HTMLInputElement,
	SearchableChipSelectProps
>( function UnforwardedSearchableChipSelect(
	{
		children,
		disabled,
		emptyContent = __( 'No results found.' ),
		statusContent,
		items,
		onValueChange,
		onOpenChange,
		chipsContent,
		searchPlaceholder = __( 'Search' ),
		popupWidth,
		showClearButton = true,
		clearButtonLabel = __( 'Clear all' ),
		'aria-label': ariaLabel,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedby,
		...restProps
	},
	ref
) {
	const inputHintId = useId();
	const inputGroupRef = useRef< HTMLDivElement >( null );
	const isOpenRef = useRef( false );
	const [ popupSide, setPopupSide ] = useState< 'top' | 'bottom' >(
		'bottom'
	);

	warnSearchableChipSelectProps( items, children );

	return (
		<Combobox.Root
			items={ items }
			multiple
			disabled={ disabled }
			{ ...restProps }
			onValueChange={ ( value, eventDetails ) => {
				if ( eventDetails.reason === 'escape-key' ) {
					eventDetails.cancel();
					return;
				}
				onValueChange?.( value, eventDetails );
			} }
			onOpenChange={ ( open, eventDetails ) => {
				// Only when opening, so the popup stays put while it's open.
				if ( open && ! isOpenRef.current && inputGroupRef.current ) {
					setPopupSide( getPopupSide( inputGroupRef.current ) );
				}
				onOpenChange?.( open, eventDetails );
				if ( ! eventDetails.isCanceled ) {
					isOpenRef.current = open;
				}
			} }
			readOnly={ undefined }
		>
			<Combobox.InputGroup ref={ inputGroupRef }>
				<Combobox.Value>
					{ ( value: Item[] ) => {
						const selectedCount = value.length;
						const selectionHint =
							getInputSelectionHint( selectedCount );

						return (
							<>
								<Combobox.Chips
									render={
										<InputLayout
											className={ clsx(
												focusStyles[
													'outset-ring--focus-within'
												],
												styles[ 'input-layout' ]
											) }
											visuallyDisabled={ disabled }
										/>
									}
									aria-label={ getChipsToolbarLabel(
										selectedCount
									) }
								>
									{ selectedCount > 0 && (
										<Stack
											align="start"
											className={
												styles[ 'chips-edit-area' ]
											}
										>
											<Stack
												gap="xs"
												wrap="wrap"
												className={
													styles[ 'chips-list' ]
												}
											>
												{ chipsContent
													? chipsContent( value )
													: value.map( ( item ) => (
															<Combobox.ChipWithRemove
																key={
																	item.value
																}
															>
																{ item.label }
															</Combobox.ChipWithRemove>
														) ) }
											</Stack>
											{ showClearButton && (
												<Combobox.Clear
													aria-label={
														clearButtonLabel
													}
												/>
											) }
										</Stack>
									) }

									<Combobox.Input
										key="searchable-chip-select-input"
										ref={ ref }
										render={
											<input
												type="text"
												className={ clsx(
													defenseStyles.input,
													styles.input
												) }
											/>
										}
										placeholder={ searchPlaceholder }
										aria-label={ ariaLabel }
										aria-labelledby={ ariaLabelledby }
										aria-describedby={
											clsx(
												ariaDescribedby,
												selectionHint && inputHintId
											) || undefined
										}
									/>
								</Combobox.Chips>
								{ selectionHint && (
									<VisuallyHidden
										id={ inputHintId }
										aria-hidden="true"
									>
										{ selectionHint }
									</VisuallyHidden>
								) }
							</>
						);
					} }
				</Combobox.Value>
			</Combobox.InputGroup>

			<Combobox.Popup
				width={ popupWidth }
				positioner={ <Combobox.Positioner side={ popupSide } /> }
			>
				<SearchableResults
					emptyContent={ emptyContent }
					statusContent={ statusContent }
				>
					{ children }
				</SearchableResults>
			</Combobox.Popup>
		</Combobox.Root>
	);
} );
