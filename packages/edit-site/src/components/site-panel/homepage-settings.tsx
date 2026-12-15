import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	// The dialog is built with `@wordpress/ui`, as in the extensible site
	// editor's Pages view.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Dialog,
	Notice,
	RadioGroupControl,
	// eslint-disable-next-line @wordpress/use-recommended-components
	SearchableSelectControl,
	Stack,
} from '@wordpress/ui';

interface ReadingSettings {
	show_on_front?: string;
	page_on_front?: number | string;
	page_for_posts?: number | string;
}

interface PageOption {
	id: number;
	title: string;
}

const KEYS = [ 'show_on_front', 'page_on_front', 'page_for_posts' ];

// The posts page when it's a new page, made on save.
const NEW_PAGE = -1;
const NEW_PAGE_VALUE = '__new__';
const CREATE_VALUE = '__create__';

// A page id from site settings, where 0 means none.
const toPageId = ( value: unknown ) => {
	const id = Number( value );
	return Number.isInteger( id ) && id > 0 ? id : 0;
};

/*
 * A rejected save can be a REST error object, an `Error`, or anything a
 * fetch handler rejects with. Show its message when it has one.
 */
function errorMessage( error: unknown ) {
	const message = ( error as { message?: unknown } )?.message;
	return typeof message === 'string' && message
		? message
		: __( 'The homepage settings could not be saved.' );
}

/**
 * What the homepage shows, as in Settings › Reading: the latest posts, or a
 * static page, with another page for the posts.
 *
 * Saving saves these settings straight away, apart from anything else being
 * edited, and refreshes what the editor knows about the homepage.
 *
 * @param props         Component props.
 * @param props.open    Whether the dialog is open.
 * @param props.onClose Closes the dialog.
 * @param props.pages   The pages to choose from.
 */
export function HomepageSettings( {
	open,
	onClose,
	pages,
}: {
	open: boolean;
	onClose: () => void;
	pages: PageOption[];
} ) {
	const settings = useSelect(
		( select ) =>
			select( coreStore ).getEntityRecord( 'root', 'site' ) as
				ReadingSettings | undefined,
		[]
	);
	const {
		editEntityRecord,
		saveEntityRecord,
		__experimentalSaveSpecifiedEntityEdits: saveSpecifiedEntityEdits,
		invalidateResolution,
		invalidateResolutionForStoreSelector,
	} = useDispatch( coreStore );
	const { createSuccessNotice } = useDispatch( noticesStore );

	const [ showOnFront, setShowOnFront ] = useState( 'posts' );
	const [ pageOnFront, setPageOnFront ] = useState( 0 );
	const [ pageForPosts, setPageForPosts ] = useState( 0 );
	// The title of a new posts page, made when the settings are saved.
	const [ newPageTitle, setNewPageTitle ] = useState( '' );
	const [ postsPageSearch, setPostsPageSearch ] = useState( '' );
	const [ isPostsPageOpen, setIsPostsPageOpen ] = useState( false );
	// Picking "Create page" before typing a name keeps the list open, so
	// the name can be typed in its search.
	const keepPostsPageOpenRef = useRef( false );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ error, setError ] = useState< string | null >( null );

	// Start from the saved settings each time the dialog opens.
	useEffect( () => {
		if ( open && settings ) {
			setShowOnFront(
				settings.show_on_front === 'page' ? 'page' : 'posts'
			);
			setPageOnFront( toPageId( settings.page_on_front ) );
			setPageForPosts( toPageId( settings.page_for_posts ) );
			setNewPageTitle( '' );
			setError( null );
		}
	}, [ open, settings ] );

	const items = useMemo(
		() =>
			pages.map( ( { id, title } ) => ( {
				value: String( id ),
				label: title,
			} ) ),
		[ pages ]
	);
	const none = { value: '0', label: __( 'None' ) };
	const itemFor = ( id: number ) =>
		items.find( ( item ) => item.value === String( id ) ) ?? null;

	/*
	 * The posts page can be a new page, named in the search: it's offered
	 * when no page has that title, and made when the settings are saved.
	 */
	const typedTitle = postsPageSearch.trim();
	const newPageItem = newPageTitle
		? { value: NEW_PAGE_VALUE, label: newPageTitle }
		: null;
	// Always offered, as in the creatable Combobox, unless a page already
	// has the typed title.
	const canCreate =
		! typedTitle ||
		! [ ...items, ...( newPageItem ? [ newPageItem ] : [] ) ].some(
			( item ) =>
				item.label.toLocaleLowerCase() ===
				typedTitle.toLocaleLowerCase()
		);
	const postsPageItems = [
		none,
		...items,
		...( newPageItem ? [ newPageItem ] : [] ),
		...( canCreate
			? [
					{
						value: CREATE_VALUE,
						label: typedTitle
							? sprintf(
									/* translators: %s: The title of the page to create. */
									__( 'Create page: %s' ),
									typedTitle
								)
							: __( 'Create page' ),
						creatable: true,
					},
				]
			: [] ),
	];
	const postsPageValue =
		pageForPosts === NEW_PAGE ? newPageItem : itemFor( pageForPosts );

	function onPostsPageOpenChange( isOpen: boolean ) {
		if ( ! isOpen && keepPostsPageOpenRef.current ) {
			keepPostsPageOpenRef.current = false;
			return;
		}
		setIsPostsPageOpen( isOpen );
	}

	function onPostsPageChange( item: { value: string } | null ) {
		if ( item?.value === CREATE_VALUE ) {
			if ( ! typedTitle ) {
				// Nothing to name the page yet.
				keepPostsPageOpenRef.current = true;
				return;
			}
			setNewPageTitle( typedTitle );
			setPageForPosts( NEW_PAGE );
		} else if ( item?.value === NEW_PAGE_VALUE ) {
			setPageForPosts( NEW_PAGE );
		} else {
			setPageForPosts( Number( item?.value ?? 0 ) );
		}
	}

	const isStatic = showOnFront === 'page';
	const isSamePage =
		isStatic && !! pageOnFront && pageOnFront === pageForPosts;

	const save = async () => {
		setIsSaving( true );
		setError( null );
		try {
			let postsPageId = pageForPosts;
			if ( isStatic && pageForPosts === NEW_PAGE ) {
				// A posts page needs no content: the site lists the posts.
				const page = ( await saveEntityRecord(
					'postType',
					'page',
					{ title: newPageTitle, status: 'publish' },
					{ throwOnError: true }
				) ) as { id: number };
				postsPageId = page.id;
				// So the Pages view lists it.
				invalidateResolutionForStoreSelector( 'getEntityRecords' );
			}
			editEntityRecord( 'root', 'site', undefined, {
				show_on_front: showOnFront,
				page_on_front: pageOnFront,
				page_for_posts: Math.max( postsPageId, 0 ),
			} );
			// Only these settings: others, such as the site title, may have
			// unsaved changes that belong to the editor's save.
			await saveSpecifiedEntityEdits( 'root', 'site', undefined, KEYS, {
				throwOnError: true,
			} );
			// The editor and the Pages list read the homepage from the
			// site's base record, which this doesn't update by itself.
			invalidateResolution( 'getEntityRecord', [
				'root',
				'__unstableBase',
			] );
			onClose();
			// The settings apply straight away, apart from the editor's save,
			// so say so: the Pages view's homepage row is the only other sign.
			createSuccessNotice( __( 'Homepage settings saved.' ), {
				type: 'snackbar',
			} );
		} catch ( saveError ) {
			setError( errorMessage( saveError ) );
		} finally {
			setIsSaving( false );
		}
	};

	return (
		<Dialog.Root
			open={ open }
			onOpenChange={ ( isOpen ) => ! isOpen && onClose() }
		>
			<Dialog.Popup size="small">
				<Dialog.Header>
					<Dialog.Title>{ __( 'Homepage settings' ) }</Dialog.Title>
					<Dialog.CloseIconButton />
				</Dialog.Header>
				<Dialog.Content>
					<Stack direction="column" gap="lg">
						{ error && (
							<Notice.Root intent="error">
								<Notice.Description>
									{ error }
								</Notice.Description>
							</Notice.Root>
						) }
						<RadioGroupControl
							label={ __( 'Your homepage displays' ) }
							value={ showOnFront }
							onValueChange={ ( value ) =>
								setShowOnFront( String( value ) )
							}
							items={ [
								{
									value: 'posts',
									label: __( 'Your latest posts' ),
								},
								{ value: 'page', label: __( 'A static page' ) },
							] }
							disabled={ ! settings }
						/>
						{ isStatic && (
							<>
								<SearchableSelectControl
									label={ __( 'Homepage' ) }
									items={ items }
									value={ itemFor( pageOnFront ) }
									onValueChange={ ( item ) =>
										setPageOnFront(
											Number( item?.value ?? 0 )
										)
									}
									placeholder={ __( 'Choose a page' ) }
									searchPlaceholder={ __( 'Search pages' ) }
								/>
								<SearchableSelectControl
									label={ __( 'Posts page' ) }
									items={ postsPageItems }
									value={ postsPageValue ?? none }
									inputValue={ postsPageSearch }
									onInputValueChange={ setPostsPageSearch }
									open={ isPostsPageOpen }
									onOpenChange={ onPostsPageOpenChange }
									onValueChange={ onPostsPageChange }
									description={
										pageForPosts === NEW_PAGE
											? __(
													'The new page is published when you save.'
												)
											: undefined
									}
									searchPlaceholder={ __(
										'Search or create a page'
									) }
								/>
							</>
						) }
						{ isSamePage && (
							<Notice.Root intent="warning">
								<Notice.Description>
									{ __(
										'The homepage and the posts page are the same page. Choose a different page for one of them.'
									) }
								</Notice.Description>
							</Notice.Root>
						) }
					</Stack>
				</Dialog.Content>
				<Dialog.Footer>
					<Button variant="outline" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						onClick={ save }
						disabled={ ! settings || isSaving }
						loading={ isSaving }
					>
						{ __( 'Save' ) }
					</Button>
				</Dialog.Footer>
			</Dialog.Popup>
		</Dialog.Root>
	);
}
