import { __unstableStripHTML as stripHTML, focus } from '@wordpress/dom';
import {
	Popover as WCPopover,
	Button as WCButton,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import {
	LinkControl,
	store as blockEditorStore,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import {
	useMemo,
	useState,
	useRef,
	useEffect,
	forwardRef,
} from '@wordpress/element';
import type { ForwardedRef, MouseEvent, RefObject } from 'react';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { plus } from '@wordpress/icons';
import { useInstanceId } from '@wordpress/compose';
import { InputControl, Stack, VisuallyHidden } from '@wordpress/ui';
import { isURL, prependHTTP } from '@wordpress/url';
import { LinkUIPageCreator } from './page-creator';
import LinkUIBlockInserter from './block-inserter';
import {
	isBlockSuggestion,
	useBlockSuggestions,
	useEntityBinding,
} from '../shared';
import { getSuggestionsQuery, useLinkPreview } from '../../utils/link-picker';
import isNavigationMenuEditingEnabled from '../../navigation/menu-list-view/is-enabled';
import type {
	CreatedPageLink,
	LinkUIProps,
	LinkUIToolsProps,
	NavigationLinkUpdatedValue,
} from '../types';

const NO_SUGGESTIONS = () => [];

/**
 * A new custom link's address and text, set together, so the link doesn't
 * show its URL as its text until it's renamed.
 *
 * @param props
 * @param props.onSubmit Called with the link's URL and text.
 * @param props.onCancel Called when the link isn't added.
 */
function CustomLinkForm( {
	onSubmit,
	onCancel,
}: {
	onSubmit: ( value: { url: string; title: string } ) => void;
	onCancel?: () => void;
} ) {
	const [ url, setUrl ] = useState( '' );
	const [ text, setText ] = useState( '' );
	const trimmedUrl = url.trim();
	return (
		<form
			className="navigation-link-ui__custom-link"
			style={ { padding: 16, width: 320 } }
			onSubmit={ ( event ) => {
				event.preventDefault();
				if ( ! trimmedUrl ) {
					return;
				}
				const href = prependHTTP( trimmedUrl );
				onSubmit( { url: href, title: text.trim() || trimmedUrl } );
			} }
		>
			<Stack direction="column" gap="md">
				<InputControl
					label={ __( 'URL' ) }
					placeholder={ __( 'Enter URL' ) }
					value={ url }
					onValueChange={ setUrl }
					autoComplete="off"
					// The first thing to fill in, as the popover opens.
					// eslint-disable-next-line jsx-a11y/no-autofocus
					autoFocus
				/>
				<InputControl
					label={ __( 'Link text' ) }
					value={ text }
					onValueChange={ setText }
					autoComplete="off"
				/>
				<Stack direction="row" justify="flex-end" gap="sm">
					{ onCancel && (
						<WCButton
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ onCancel }
						>
							{ __( 'Cancel' ) }
						</WCButton>
					) }
					<WCButton
						__next40pxDefaultSize
						variant="primary"
						type="submit"
						disabled={ ! trimmedUrl }
						accessibleWhenDisabled
					>
						{ __( 'Add link' ) }
					</WCButton>
				</Stack>
			</Stack>
		</form>
	);
}

function UnforwardedLinkUI(
	props: LinkUIProps,
	ref: ForwardedRef< HTMLDivElement >
) {
	const { label, url, opensInNewTab, type, kind, id } = props.link;

	const { entityRecord, hasBinding, isEntityAvailable } = props.entity || {};

	const { image, badges } = useLinkPreview( {
		url,
		entityRecord,
		type,
		hasBinding,
		isEntityAvailable,
	} );

	const { clientId } = props;
	const postType = type || 'page';
	// A custom link (#86177) is for typing an address, usually somewhere
	// else on the web, so it doesn't search the site's content or offer to
	// add pages or blocks.
	const isCustomLink = isNavigationMenuEditingEnabled() && kind === 'custom';

	const [ addingBlock, setAddingBlock ] = useState( false );
	const [ addingPage, setAddingPage ] = useState( false );
	const [ shouldFocusPane, setShouldFocusPane ] = useState<
		boolean | RefObject< HTMLButtonElement | null > | null
	>( null );
	// Stable initial value for LinkControl's uncontrolled inputValue prop.
	// We track the search with the searchInputValueRef, then update the
	// initialSearchValue state with the observed searchInputValueRef
	// when mounting the LinkControl. If LinkControl becomes a fully
	// controlled component, then we can remove this extra complexity.
	const [ initialSearchValue, setInitialSearchValue ] = useState( '' );
	// Tracks the live search input between renders without causing re-renders.
	const searchInputValueRef = useRef( '' );
	// Call this instead of setting searchInputValueRef.current and
	// setInitialSearchValue separately, to keep both in sync.
	const updateSearchValue = ( value: string ) => {
		searchInputValueRef.current = value;
		setInitialSearchValue( value );
	};
	const linkControlWrapperRef = useRef< HTMLDivElement | null >( null );
	const addPageButtonRef = useRef< HTMLButtonElement | null >( null );
	const addBlockButtonRef = useRef< HTMLButtonElement | null >( null );

	// Use the entity binding hook to get binding status
	const { isBoundEntityAvailable } = useEntityBinding( {
		clientId,
		attributes: props.link,
	} );

	// Memoize link value to avoid overriding the LinkControl's internal state.
	// This is a temporary fix. See https://github.com/WordPress/gutenberg/issues/50976#issuecomment-1568226407.
	const link = useMemo(
		() => ( {
			url,
			opensInNewTab,
			title: label && stripHTML( label ),
			entityTitle: entityRecord?.title?.rendered || entityRecord?.name,
			kind,
			type,
			id,
			image,
			badges,
		} ),
		[
			label,
			opensInNewTab,
			url,
			kind,
			type,
			id,
			image,
			badges,
			entityRecord,
		]
	);

	const { moveBlocksToPosition } = useDispatch( blockEditorStore );
	const {
		getBlockAttributes,
		getBlockIndex,
		getBlockName,
		getBlockOrder,
		getBlockParentsByBlockName,
		getBlockRootClientId,
		getClientIdsOfDescendants,
	} = useSelect( blockEditorStore );

	/**
	 * Turns the Page Lists of all pages in a new link's menu into links. Once
	 * published, the new page shows in such a Page List too, so the menu would
	 * list it twice. Editing a Page List's links replaces it with them (see
	 * the Page List block), so moving its first link out to where the Page
	 * List is converts it, as the menu's other edits do.
	 */
	const convertPageListsForNewLink = () => {
		if ( url || getBlockName( clientId ) !== 'core/navigation-link' ) {
			return;
		}
		const [ navigationClientId ] = getBlockParentsByBlockName(
			clientId,
			'core/navigation',
			true
		);
		if ( ! navigationClientId ) {
			return;
		}
		getClientIdsOfDescendants( navigationClientId )
			.filter(
				( descendantId: string ) =>
					getBlockName( descendantId ) === 'core/page-list' &&
					! getBlockAttributes( descendantId )?.parentPageID
			)
			.forEach( ( pageListClientId: string ) => {
				const [ firstLinkClientId ] = getBlockOrder( pageListClientId );
				if ( ! firstLinkClientId ) {
					return;
				}
				moveBlocksToPosition(
					[ firstLinkClientId ],
					pageListClientId,
					getBlockRootClientId( pageListClientId ) ?? '',
					getBlockIndex( pageListClientId )
				);
			} );
	};

	const handlePageCreated = ( pageLink: CreatedPageLink ) => {
		convertPageListsForNewLink();
		// Set the new page as the current link
		props.onChange( pageLink );
		// Return to main Link UI and focus the first focusable element
		setAddingPage( false );
		setShouldFocusPane( true );
		// Clear search input value
		updateSearchValue( '' );
	};

	const dialogTitleId = useInstanceId(
		LinkUI,
		'link-ui-link-control__title'
	);
	const dialogDescriptionId = useInstanceId(
		LinkUI,
		'link-ui-link-control__description'
	);

	// Focus management when transitioning between panes
	useEffect( () => {
		if ( shouldFocusPane && linkControlWrapperRef.current ) {
			// If we have a specific element to focus, focus it
			if (
				( shouldFocusPane as RefObject< HTMLButtonElement | null > )
					?.current
			) {
				// Focus the specific element passed
				(
					shouldFocusPane as RefObject< HTMLButtonElement | null >
				 ).current!.focus();
			} else {
				// Focus the first tabbable element (keyboard-accessible, excluding tabindex="-1")
				const tabbableElements = focus.tabbable.find(
					linkControlWrapperRef.current
				);
				const nextFocusTarget =
					tabbableElements[ 0 ] || linkControlWrapperRef.current;
				nextFocusTarget.focus();
			}

			// Reset the state
			setShouldFocusPane( false );
		}
	}, [ shouldFocusPane ] );

	const blockEditingMode = useBlockEditingMode();
	const canAddBlock = blockEditingMode !== 'disabled';
	const canAddPage = useSelect(
		( select ) => {
			if ( ! canAddBlock || type !== 'page' ) {
				return false;
			}

			return !! select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: 'page',
			} );
		},
		[ canAddBlock, type ]
	);

	// Blocks are listed in the search results only when the "Add block"
	// button would be shown: the link has no URL yet and the block is not
	// locked.
	const { transformSuggestions, insertBlockFromSuggestion } =
		useBlockSuggestions( {
			clientId,
			isEnabled: canAddBlock && ! isCustomLink && ! link?.url?.length,
			allowedBlockNames: props.allowedBlockNames,
			onBlockInsert: props.onBlockInsert,
			onClose: props.onClose,
		} );

	return (
		<WCPopover
			ref={ ref }
			placement="bottom"
			onClose={ props.onClose }
			anchor={ props.anchor }
			shift
		>
			{ ! addingBlock && ! addingPage && (
				<div
					ref={ linkControlWrapperRef }
					role="dialog"
					aria-labelledby={ dialogTitleId }
					aria-describedby={ dialogDescriptionId }
				>
					<VisuallyHidden>
						<h2 id={ dialogTitleId }>{ __( 'Add link' ) }</h2>

						<p id={ dialogDescriptionId }>
							{ isCustomLink
								? __( 'Enter the URL to link to.' )
								: __(
										'Search for and add a link to your Navigation.'
									) }
						</p>
					</VisuallyHidden>
					{ isCustomLink && ! link?.url ? (
						<CustomLinkForm
							onSubmit={ ( value ) =>
								props.onChange(
									value as NavigationLinkUpdatedValue
								)
							}
							onCancel={ props.onCancel ?? props.onClose }
						/>
					) : (
						<LinkControl
							hasTextControl
							hasRichPreviews
							value={
								link as Parameters<
									typeof LinkControl
								>[ 0 ][ 'value' ]
							}
							showInitialSuggestions={ ! isCustomLink }
							searchInputPlaceholder={
								isCustomLink ? __( 'Enter URL' ) : undefined
							}
							withCreateSuggestion={ false }
							noDirectEntry={ !! type }
							noURLSuggestion={ !! type }
							suggestionsQuery={
								getSuggestionsQuery(
									type,
									kind
								) as unknown as Parameters<
									typeof LinkControl
								>[ 0 ][ 'suggestionsQuery' ]
							}
							transformSuggestions={
								// Only the typed address is offered, not the
								// site's pages.
								( isCustomLink
									? NO_SUGGESTIONS
									: transformSuggestions ) as Parameters<
									typeof LinkControl
								>[ 0 ][ 'transformSuggestions' ]
							}
							onChange={ ( updatedValue ) => {
								if ( isBlockSuggestion( updatedValue ) ) {
									insertBlockFromSuggestion(
										updatedValue.blockItemId
									);
									return;
								}

								props.onChange(
									updatedValue as NavigationLinkUpdatedValue
								);
							} }
							onInputChange={ ( value: string ) => {
								// Observe the input value so we can pass the value to the page creator
								// and restore it on back button click
								searchInputValueRef.current = value;
							} }
							inputValue={ initialSearchValue }
							onRemove={ props.onRemove }
							onCancel={ props.onCancel }
							handleEntities={ isBoundEntityAvailable }
							forceIsEditingLink={ link?.url ? false : undefined }
							renderControlBottom={ () => {
								// Don't show the tools when there is submitted link (preview state).
								if ( link?.url?.length || isCustomLink ) {
									return null;
								}

								return (
									<LinkUITools
										addPageButtonRef={ addPageButtonRef }
										addBlockButtonRef={ addBlockButtonRef }
										setAddingBlock={ () => {
											setAddingBlock( true );
										} }
										setAddingPage={ () => {
											setAddingPage( true );
										} }
										canAddPage={ canAddPage }
										canAddBlock={ canAddBlock }
									/>
								);
							} }
						/>
					) }
				</div>
			) }

			{ addingBlock && (
				<LinkUIBlockInserter
					clientId={ props.clientId }
					onBack={ () => {
						setAddingBlock( false );
						setShouldFocusPane( addBlockButtonRef );
						updateSearchValue( searchInputValueRef.current );
					} }
					onBlockInsert={ props?.onBlockInsert }
				/>
			) }

			{ addingPage && (
				<LinkUIPageCreator
					postType={ postType }
					onBack={ () => {
						setAddingPage( false );
						setShouldFocusPane( addPageButtonRef );
						updateSearchValue( searchInputValueRef.current );
					} }
					onPageCreated={ handlePageCreated }
					initialTitle={
						searchInputValueRef.current &&
						! isURL( searchInputValueRef.current )
							? searchInputValueRef.current
							: ''
					}
				/>
			) }
		</WCPopover>
	);
}

export const LinkUI = forwardRef( UnforwardedLinkUI );

const LinkUITools = ( {
	addPageButtonRef,
	addBlockButtonRef,
	setAddingBlock,
	setAddingPage,
	canAddPage,
	canAddBlock,
}: LinkUIToolsProps ) => {
	const blockInserterAriaRole = 'listbox';

	// Don't render anything if neither button should be shown
	if ( ! canAddPage && ! canAddBlock ) {
		return null;
	}

	return (
		<VStack spacing={ 0 } className="link-ui-tools">
			{ canAddPage && (
				<WCButton
					__next40pxDefaultSize
					ref={ addPageButtonRef }
					icon={ plus }
					onClick={ ( e: MouseEvent< HTMLButtonElement > ) => {
						e.preventDefault();
						setAddingPage( true );
					} }
					aria-haspopup={ blockInserterAriaRole }
				>
					{ __( 'Create page' ) }
				</WCButton>
			) }
			{ canAddBlock && (
				<WCButton
					__next40pxDefaultSize
					ref={ addBlockButtonRef }
					icon={ plus }
					onClick={ ( e: MouseEvent< HTMLButtonElement > ) => {
						e.preventDefault();
						setAddingBlock( true );
					} }
					aria-haspopup={ blockInserterAriaRole }
				>
					{ __( 'Add block' ) }
				</WCButton>
			) }
		</VStack>
	);
};

export default LinkUITools;
