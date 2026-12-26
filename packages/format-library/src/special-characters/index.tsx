import { __, sprintf } from '@wordpress/i18n';
import { RichTextToolbarButton } from '@wordpress/block-editor';
import { Path, SVG } from '@wordpress/components';
import {
	Autocomplete,
	Icon,
	// eslint-disable-next-line @wordpress/use-recommended-components -- The visible Close button that `trap-focus` requires; matches `Dialog.CloseIconButton`.
	IconButton,
	Input,
	InputLayout,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Hosts the inline Autocomplete at the caret; Popover is not allowlisted yet.
	Popover,
	Text,
	VisuallyHidden,
} from '@wordpress/ui';
import { useMemo, useRef, useState } from '@wordpress/element';
import { getActiveFormats, insert, useAnchor } from '@wordpress/rich-text';
import type { RichTextValue } from '@wordpress/rich-text';
import { close, search } from '@wordpress/icons';
import type { FormatEditProps } from '../types';
import {
	getSpecialCharacterCategories,
	searchSpecialCharacters,
} from './characters';
import type { SpecialCharacter } from './characters';

const name = 'core/special-characters';
const title = __( 'Special characters' );

/**
 * An omega (Ω), optically balanced against the text-based icons beside it,
 * such as Bold and Italic.
 */
const icon = (
	<SVG xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
		<Path d="M17.25 11.5001L18 11.5001L17.25 11.5001ZM12 5.99993L12 6.74993V6.74993L12 5.99993ZM13.25 18L13.25 17.25L13.25 18.75L13.25 18ZM17.25 18.7499L18 18.7499L18 17.2499L17.25 17.2499L17.25 17.9999L17.25 18.7499ZM6.75002 11.5L7.50002 11.5V11.5L6.75002 11.5ZM6.75 17.2499L6 17.2499L6 18.7499L6.75 18.7499L6.75 17.9999L6.75 17.2499ZM17.25 11.5001L18 11.5001C18 9.83936 17.4563 8.27798 16.4148 7.1228C15.3652 5.95851 13.8472 5.24993 12 5.24993L12 5.99993L12 6.74993C13.4402 6.74993 14.5473 7.29143 15.3007 8.1272C16.0625 8.97209 16.5 10.1608 16.5 11.5001L17.25 11.5001ZM13.25 18L13.25 18.75C13.4121 18.75 13.5526 18.7052 13.6334 18.6759C13.7288 18.6412 13.8248 18.5962 13.917 18.5473C14.1022 18.449 14.3124 18.3134 14.534 18.1483C14.9788 17.8169 15.5064 17.3389 16.0137 16.7302C17.0259 15.5155 18 13.7264 18 11.5001L17.25 11.5001L16.5 11.5001C16.5 13.2736 15.7241 14.7345 14.8613 15.7699C14.4312 16.2861 13.99 16.6831 13.6378 16.9455C13.461 17.0772 13.3158 17.1682 13.2139 17.2223C13.1625 17.2495 13.1321 17.2621 13.1213 17.266C13.0959 17.2752 13.1504 17.25 13.25 17.25L13.25 18ZM13.25 18L13.25 18.75L17.25 18.7499L17.25 17.9999L17.25 17.2499L13.25 17.25L13.25 18ZM6.75002 11.5L7.50002 11.5C7.50002 10.1607 7.93757 8.97204 8.69927 8.12717C9.45275 7.29142 10.5598 6.74993 12 6.74993L12 5.99993L12 5.24993C10.1528 5.24993 8.63485 5.95848 7.58519 7.12276C6.54375 8.27793 6.00002 9.83929 6.00002 11.5L6.75002 11.5ZM10.75 17.9999L10.75 17.2499C10.8745 17.2499 10.9456 17.2878 10.9189 17.2764C10.9109 17.2729 10.8818 17.259 10.8293 17.2265C10.7258 17.1624 10.5782 17.0554 10.3975 16.9031C10.0382 16.6002 9.58899 16.1523 9.15117 15.5977C8.26323 14.473 7.50002 13.0101 7.50002 11.5L6.75002 11.5L6.00002 11.5C6.00002 13.4899 6.9868 15.277 7.97385 16.5272C8.47352 17.1601 8.99306 17.681 9.43062 18.0499C9.64839 18.2335 9.85622 18.3882 10.0398 18.5019C10.1309 18.5583 10.2283 18.6122 10.3265 18.6544C10.4059 18.6886 10.563 18.7499 10.75 18.7499L10.75 17.9999ZM10.75 17.9999L10.75 17.2499L6.75 17.2499L6.75 17.9999L6.75 18.7499L10.75 18.7499L10.75 17.9999Z" />
	</SVG>
);

/**
 * How many characters each grid row holds. Arrow keys move between rows, so
 * the rows here and the CSS column count must agree.
 */
const COLUMNS = 8;

/**
 * One grid cell, as handed to `Autocomplete.Root` through `items`.
 */
interface CharacterOption {
	// Unique per section; search results get their own prefix.
	key: string;
	value: string;
	label: string;
	// Shown instead of `value` when the character has no visible glyph.
	symbol?: string;
}

/**
 * A section of the grid while browsing.
 */
interface CharacterOptionGroup {
	key: string;
	label: string;
	items: CharacterOption[];
}

function chunkRows< T >( items: T[] ): T[][] {
	const rows: T[][] = [];
	for ( let i = 0; i < items.length; i += COLUMNS ) {
		rows.push( items.slice( i, i + COLUMNS ) );
	}
	return rows;
}

function toOption(
	character: SpecialCharacter,
	section: string
): CharacterOption {
	return {
		key: `${ section }-${ character.char }`,
		value: character.char,
		label: character.name,
		symbol: character.symbol,
	};
}

/**
 * Shows a character in a cell or the preview strip: its glyph, or its
 * abbreviation when it has none, such as "NBSP" for a non-breaking space.
 *
 * @param props        Component props.
 * @param props.option The character's grid cell.
 */
function CharacterGlyph( { option }: { option: CharacterOption } ) {
	if ( option.symbol ) {
		return (
			<span className="format-library-special-characters__symbol">
				{ option.symbol }
			</span>
		);
	}
	return <>{ option.value }</>;
}

/**
 * Reads the text direction of the element the character is inserted into.
 *
 * @param element The editable content element, if it has mounted.
 * @return "rtl" or "ltr".
 */
function getTextDirection( element: HTMLElement | null ): 'rtl' | 'ltr' {
	const style =
		element?.ownerDocument.defaultView?.getComputedStyle( element );
	return style?.direction === 'rtl' ? 'rtl' : 'ltr';
}

/**
 * Formats a character's Unicode code point, e.g. "U+2014".
 *
 * @param char A single character.
 * @return The code point label.
 */
function getCodePoint( char: string ): string {
	return (
		'U+' +
		( char.codePointAt( 0 ) ?? 0 )
			.toString( 16 )
			.toUpperCase()
			.padStart( 4, '0' )
	);
}

/**
 * A character's name with its code point, e.g. "Em dash (U+2014)". It is the
 * cell's accessible name and the preview strip's text, so both carry the
 * same information.
 *
 * @param option The character's grid cell.
 * @return The description.
 */
function describeCharacter( option: CharacterOption ): string {
	return sprintf(
		/* translators: 1: Character name, e.g. "Em dash". 2: Unicode code point, e.g. "U+2014". */
		__( '%1$s (%2$s)' ),
		option.label,
		getCodePoint( option.value )
	);
}

interface InlineUIProps {
	value: RichTextValue;
	onChange: ( value: RichTextValue ) => void;
	onFocus: () => void;
	onClose: () => void;
	contentRef: React.RefObject< HTMLElement >;
}

function InlineUI( {
	value,
	onChange,
	onFocus,
	onClose,
	contentRef,
}: InlineUIProps ) {
	const popoverAnchor = useAnchor( {
		// eslint-disable-next-line react-hooks/refs
		editableContentElement: contentRef.current,
		settings: specialCharacters,
	} );
	const inputRef = useRef< HTMLInputElement >( null );
	const categories = useMemo( getSpecialCharacterCategories, [] );
	const [ query, setQuery ] = useState( '' );
	const [ highlighted, setHighlighted ] = useState< CharacterOption >();
	/*
	 * Mirrored characters such as "<", "«" and "≤" are drawn flipped in
	 * right-to-left text. The glyphs follow the paragraph being edited, not
	 * the admin, so that in an RTL admin with an LTR paragraph the cell that
	 * looks like ">" also inserts ">". Read once, when the picker opens.
	 */
	const [ direction ] = useState( () =>
		getTextDirection( contentRef.current )
	);
	const isSearching = query.trim() !== '';

	/*
	 * The items handed to `Autocomplete.Root`: sections while browsing, one
	 * flat list while searching. Filtering is ours (`filter={ null }`), so
	 * these are already the visible results.
	 */
	const items = useMemo( (): CharacterOptionGroup[] | CharacterOption[] => {
		if ( isSearching ) {
			return searchSpecialCharacters( categories, query ).map(
				( character ) => toOption( character, 'search' )
			);
		}
		return categories.map( ( category ) => ( {
			key: category.slug,
			label: category.label,
			items: category.characters.map( ( character ) =>
				toOption( character, category.slug )
			),
		} ) );
	}, [ categories, isSearching, query ] );

	function onSelect( option: CharacterOption ) {
		// Give the character the formats at the caret, as typing does, so
		// inserting inside a link or bold text doesn't split it.
		const formats = getActiveFormats( value );
		onChange(
			insert( value, {
				text: option.value,
				formats: Array( option.value.length ).fill( formats ),
				replacements: Array( option.value.length ),
			} )
		);
		onClose();
		onFocus();
	}

	/*
	 * Rows are named after their section, so moving through the grid reads
	 * "Em dash (U+2014)" and the section rather than every name in the row,
	 * and moving into the next section announces it.
	 */
	const renderRows = ( options: CharacterOption[], rowLabel: string ) =>
		chunkRows( options ).map( ( row, rowIndex ) => (
			<Autocomplete.Row
				key={ rowIndex }
				aria-label={ rowLabel }
				className="format-library-special-characters__row"
			>
				{ row.map( ( option ) => (
					<Autocomplete.Item
						key={ option.key }
						value={ option }
						className="format-library-special-characters__character"
						// Enter on the highlighted cell clicks it too.
						onClick={ () => onSelect( option ) }
					>
						<Autocomplete.ItemLabel className="format-library-special-characters__character-label">
							<span aria-hidden="true" dir={ direction }>
								<CharacterGlyph option={ option } />
							</span>
							{ /* The cell's name, as text, so screen readers don't
							report the hidden glyph as blank. */ }
							<VisuallyHidden>
								{ describeCharacter( option ) }
							</VisuallyHidden>
						</Autocomplete.ItemLabel>
					</Autocomplete.Item>
				) ) }
			</Autocomplete.Row>
		) );

	return (
		<Popover.Root
			// Mounted only while visible, so it is always open.
			open
			// Keeps Tab inside, since there is no trigger for focus to return
			// to. Unlike `modal`, clicks and scrolling outside still work.
			modal="trap-focus"
			onOpenChange={ ( nextOpen: boolean, { reason } ) => {
				if ( nextOpen ) {
					return;
				}
				onClose();
				// Escape or Close: put the caret back where the character
				// would have gone. Clicking elsewhere leaves focus where it
				// landed.
				if ( reason === 'escape-key' || reason === 'close-press' ) {
					onFocus();
				}
			} }
		>
			<Popover.Popup
				className="format-library-special-characters__popover"
				// There is no trigger to return to: the format puts the caret
				// back itself, and only after Escape or a pick.
				initialFocus={ inputRef }
				finalFocus={ false }
				positioner={
					// Below the caret, rather than below a trigger button.
					<Popover.Positioner anchor={ popoverAnchor } />
				}
			>
				<VisuallyHidden render={ <Popover.Title /> }>
					{ title }
				</VisuallyHidden>
				<Autocomplete.Root
					inline
					open
					grid
					// Sections while browsing, a flat list while searching. Base
					// UI takes either at runtime, but its overloads can't take
					// the union.
					items={ items as readonly CharacterOption[] }
					filter={ null }
					// Enter picks the top result once the user has typed.
					autoHighlight
					value={ query }
					onValueChange={ setQuery }
					onItemHighlighted={ ( option?: CharacterOption ) =>
						setHighlighted( option )
					}
				>
					{ /* Caps the content at the space the positioner leaves,
					so the preview stays on screen on small viewports. */ }
					<div className="format-library-special-characters__content">
						<div className="format-library-special-characters__search">
							<Autocomplete.InputGroup className="format-library-special-characters__search-field">
								<Autocomplete.Input
									ref={ inputRef }
									aria-label={ __(
										'Search special characters'
									) }
									placeholder={ __( 'Search' ) }
									render={
										<Input
											prefix={
												<InputLayout.Slot padding="minimal">
													<Icon icon={ search } />
												</InputLayout.Slot>
											}
											suffix={
												isSearching ? (
													<InputLayout.Slot padding="minimal">
														<Autocomplete.Clear
															aria-label={ __(
																'Reset search'
															) }
														/>
													</InputLayout.Slot>
												) : undefined
											}
										/>
									}
								/>
							</Autocomplete.InputGroup>
							{ /* Required by `trap-focus`, so keyboard and screen
						reader users can leave. Like a skip link, it shows only
						while focused, so it doesn't crowd the search field. */ }
							<Popover.Close
								render={
									<IconButton
										className="format-library-special-characters__close"
										variant="minimal"
										size="compact"
										tone="neutral"
										icon={ close }
										label={ __( 'Close' ) }
									/>
								}
							/>
						</div>
						<div className="format-library-special-characters__results">
							<Autocomplete.Empty>
								{ __( 'No characters found.' ) }
							</Autocomplete.Empty>
							<Autocomplete.List
								aria-label={ __( 'Characters' ) }
							>
								<Autocomplete.ListBody
									className={
										isSearching
											? 'format-library-special-characters__list-body is-searching'
											: 'format-library-special-characters__list-body'
									}
								>
									{ isSearching ? (
										renderRows(
											items as CharacterOption[],
											__( 'Search results' )
										)
									) : (
										<Autocomplete.Collection>
											{ (
												group: CharacterOptionGroup
											) => (
												<Autocomplete.Group
													key={ group.key }
													items={ group.items }
													className="format-library-special-characters__group"
												>
													<Autocomplete.GroupLabel>
														{ group.label }
													</Autocomplete.GroupLabel>
													{ renderRows(
														group.items,
														group.label
													) }
												</Autocomplete.Group>
											) }
										</Autocomplete.Collection>
									) }
								</Autocomplete.ListBody>
							</Autocomplete.List>
						</div>
						{ /* A sighted-user aid only: each cell's accessible name
					already carries the same name and code point. */ }
						<div
							className="format-library-special-characters__preview"
							aria-hidden="true"
						>
							{ highlighted && (
								<>
									<span
										className="format-library-special-characters__preview-character"
										dir={ direction }
									>
										<CharacterGlyph
											option={ highlighted }
										/>
									</span>
									<Text
										variant="body-sm"
										className="format-library-special-characters__preview-name"
									>
										{ describeCharacter( highlighted ) }
									</Text>
								</>
							) }
						</div>
					</div>
				</Autocomplete.Root>
			</Popover.Popup>
		</Popover.Root>
	);
}

function Edit( { value, onChange, onFocus, contentRef }: FormatEditProps ) {
	const [ isPopoverVisible, setIsPopoverVisible ] = useState( false );

	return (
		<>
			<RichTextToolbarButton
				name="special-characters"
				icon={ icon }
				title={ title }
				onClick={ () => setIsPopoverVisible( true ) }
				role="menuitem"
			/>
			{ isPopoverVisible && (
				<InlineUI
					value={ value }
					onChange={ onChange }
					onFocus={ onFocus }
					onClose={ () => setIsPopoverVisible( false ) }
					contentRef={ contentRef }
				/>
			) }
		</>
	);
}

/**
 * Inserts special characters as plain text. The format is never applied to
 * content: it registers only to add its toolbar item, so the tag and class
 * name are placeholders that real markup is unlikely to match.
 */
export const specialCharacters = {
	name,
	title,
	tagName: 'span',
	className: 'wp-special-characters',
	edit: Edit,
};
