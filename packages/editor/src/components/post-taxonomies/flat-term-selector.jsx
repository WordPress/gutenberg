import { __, _n, _x, sprintf } from '@wordpress/i18n';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { withFilters } from '@wordpress/components';
import {
	SearchableChipSelectControl,
	Stack,
	VisuallyHidden,
} from '@wordpress/ui';
import { useSelect, useDispatch, useRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useDebounce } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import { store as noticesStore } from '@wordpress/notices';
import { store as editorStore } from '../../store';
import { unescapeString } from '../../utils/terms';
import MostUsedTerms from './most-used-terms';

/**
 * Shared reference to an empty array for cases where it is important to avoid
 * returning a new array reference on every invocation.
 *
 * @type {Array<any>}
 */
const EMPTY_ARRAY = [];

/**
 * How the max suggestions limit was chosen:
 *  - Matches the `per_page` range set by the REST API.
 *  - Can't use "unbound" query. The search needs a fixed number.
 */
const MAX_TERMS_SUGGESTIONS = 100;
const DEFAULT_QUERY = {
	per_page: MAX_TERMS_SUGGESTIONS,
	_fields: 'id,name',
	context: 'view',
};

/**
 * The assigned terms are requested in groups of at most this many IDs, the most
 * the REST API returns in one page. A request that fits in one page gets no
 * link to a next page: that link repeats every requested ID in a much longer
 * form, which servers reject as too long for a post with many terms.
 */
const MAX_TERMS_PER_REQUEST = 100;

const CREATE_TERM_VALUE = '__create__';
const PENDING_TERM_PREFIX = '__pending__:';
let pendingTermId = 0;

/**
 * Maps a term record to the `{ value, label }` shape the select works with.
 *
 * @param {Object} term The term record.
 *
 * @return {{value: string, label: string}} The select item.
 */
const termToItem = ( term ) => ( {
	value: String( term.id ),
	label: unescapeString( term.name ),
} );
const itemToTermId = ( item ) => Number( item.value );
const isSameTerm = ( termA, termB ) => termA.value === termB.value;
const isSameTermName = ( nameA, nameB ) =>
	nameA.toLowerCase() === nameB.toLowerCase();
const hasTermName = ( terms, name ) =>
	terms.some( ( term ) => isSameTermName( term.label, name ) );
const isPendingTerm = ( item ) => item.value.startsWith( PENDING_TERM_PREFIX );

/**
 * Builds the queries for the terms assigned to the post, one for each group of
 * at most `MAX_TERMS_PER_REQUEST` IDs.
 *
 * @param {number[]|undefined} termIds The assigned term IDs.
 *
 * @return {Object[]} The queries.
 */
function getAssignedTermsQueries( termIds ) {
	if ( ! termIds?.length ) {
		return EMPTY_ARRAY;
	}

	// Sort ids so reordering alone doesn't produce new query keys and re-fetch.
	const sortedIds = termIds.toSorted( ( a, b ) => a - b );
	const queries = [];
	for (
		let index = 0;
		index < sortedIds.length;
		index += MAX_TERMS_PER_REQUEST
	) {
		queries.push( {
			...DEFAULT_QUERY,
			include: sortedIds
				.slice( index, index + MAX_TERMS_PER_REQUEST )
				.join( ',' ),
			per_page: MAX_TERMS_PER_REQUEST,
		} );
	}
	return queries;
}

/**
 * Compares term names in the standard Unicode order, which the database
 * collation WordPress uses by default sorts them in too. It's fixed rather than
 * the browser's language, which can order letters differently: Swedish puts
 * "Å" after "Z", for example.
 */
const termNameCollator = new Intl.Collator( 'en' );

/**
 * Merges the terms of each assigned terms query. A single query keeps the
 * order the REST API returns them in, by name. Several are sorted by name
 * again, as they would be in one response.
 *
 * @param {Array<Object[]|null>} termGroups The terms of each query, `null` for
 *                                          one that has none.
 *
 * @return {Object[]} The terms.
 */
function mergeTermGroups( termGroups ) {
	if ( termGroups.length < 2 ) {
		return termGroups[ 0 ] ?? EMPTY_ARRAY;
	}

	return termGroups
		.flatMap( ( termGroup ) => termGroup ?? EMPTY_ARRAY )
		.sort( ( termA, termB ) =>
			termNameCollator.compare( termA.name, termB.name )
		);
}

function parseTermNames( input ) {
	const names = [];
	for ( const part of input.split( ',' ) ) {
		const name = part.trim();
		if ( name && ! names.some( ( n ) => isSameTermName( n, name ) ) ) {
			names.push( name );
		}
	}
	return names;
}

/**
 * Renders a flat term selector component.
 *
 * @param {Object} props      The component props.
 * @param {string} props.slug The slug of the taxonomy.
 *
 * @return {React.ReactNode} The rendered flat term selector component.
 */
export function FlatTermSelector( { slug } ) {
	const [ values, setValues ] = useState( EMPTY_ARRAY );
	const [ inputValue, setInputValue ] = useState( '' );
	const [ suggestions, setSuggestions ] = useState( EMPTY_ARRAY );
	const [ isSearching, setIsSearching ] = useState( false );
	const lastSearchRef = useRef( '' );
	// Terms being created, so that a request that resolves can tell whether its
	// term is still shown by the time it does.
	const pendingTermsRef = useRef( new Set() );
	const registry = useRegistry();

	const { editPost, lockPostSaving, unlockPostSaving } =
		useDispatch( editorStore );
	const { saveEntityRecord } = useDispatch( coreStore );
	const { createErrorNotice } = useDispatch( noticesStore );
	const { termIds, taxonomy, hasAssignAction, hasCreateAction } = useSelect(
		( select ) => {
			const { getCurrentPost, getEditedPostAttribute } =
				select( editorStore );
			const { getEntityRecord } = select( coreStore );
			const post = getCurrentPost();
			const _taxonomy = getEntityRecord( 'root', 'taxonomy', slug );
			const _termIds = _taxonomy
				? getEditedPostAttribute( _taxonomy.rest_base )
				: EMPTY_ARRAY;
			const canCreate =
				!! _taxonomy &&
				!! post._links?.[ 'wp:action-create-' + _taxonomy.rest_base ];
			const canAssign =
				!! _taxonomy &&
				!! post._links?.[ 'wp:action-assign-' + _taxonomy.rest_base ];

			// If the user can't assign terms, there's no need to fetch them.
			if ( ! canAssign ) {
				return {
					hasAssignAction: canAssign,
				};
			}

			return {
				hasCreateAction: canCreate,
				hasAssignAction: canAssign,
				taxonomy: _taxonomy,
				termIds: _termIds,
			};
		},
		[ slug ]
	);

	const assignedTermsQueries = useMemo(
		() => getAssignedTermsQueries( termIds ),
		[ termIds ]
	);
	// Returned as an array of each query's terms, so the result stays the same
	// while none of them changes.
	const termGroups = useSelect(
		( select ) =>
			assignedTermsQueries.map( ( query ) =>
				select( coreStore ).getEntityRecords( 'taxonomy', slug, query )
			),
		[ slug, assignedTermsQueries ]
	);
	const hasResolvedTerms = useSelect(
		( select ) =>
			assignedTermsQueries.length > 0 &&
			assignedTermsQueries.every( ( query ) =>
				select( coreStore ).hasFinishedResolution( 'getEntityRecords', [
					'taxonomy',
					slug,
					query,
				] )
			),
		[ slug, assignedTermsQueries ]
	);
	const terms = useMemo(
		() => mergeTermGroups( termGroups ),
		[ termGroups ]
	);

	// Update terms state only after the selectors are resolved.
	// We're using this to avoid terms temporarily disappearing on slow networks
	// while core data makes REST API requests.
	useEffect( () => {
		if ( hasResolvedTerms ) {
			setValues( ( currentValues ) => [
				...( terms ?? [] ).map( termToItem ),
				// Terms that are still being created aren't in the store yet.
				...currentValues.filter( isPendingTerm ),
			] );
		}
	}, [ terms, hasResolvedTerms ] );

	const searchTerms = useCallback(
		async ( search ) => {
			const records = await registry
				.resolveSelect( coreStore )
				.getEntityRecords( 'taxonomy', slug, {
					...DEFAULT_QUERY,
					search,
				} );

			// Ignore a request whose search no longer matches the input.
			if ( lastSearchRef.current === search ) {
				setSuggestions( ( records ?? [] ).map( termToItem ) );
				setIsSearching( false );
			}
		},
		[ registry, slug ]
	);
	const debouncedSearch = useDebounce( searchTerms, 500 );

	// The typed terms can be created when they aren't selected already. The
	// create item is left out when they can all be picked from the suggestions.
	const newTermNames = parseTermNames( inputValue ).filter(
		( name ) => ! hasTermName( values, name )
	);
	const showCreatableItem =
		hasCreateAction &&
		! isSearching &&
		newTermNames.some( ( name ) => ! hasTermName( suggestions, name ) );
	const newTermNamesLabel = newTermNames.join( ', ' );
	const creatableItem = useMemo(
		() =>
			showCreatableItem
				? {
						value: CREATE_TERM_VALUE,
						label: sprintf(
							/* translators: %s: term name, or a comma-separated list of term names. */
							_x( 'Create: %s', 'term' ),
							newTermNamesLabel
						),
						creatable: true,
					}
				: undefined,
		[ newTermNamesLabel, showCreatableItem ]
	);
	const items = useMemo(
		() =>
			creatableItem ? [ ...suggestions, creatableItem ] : suggestions,
		[ suggestions, creatableItem ]
	);

	if ( ! hasAssignAction ) {
		return null;
	}

	async function findOrCreateTerm( name ) {
		try {
			const newTerm = await saveEntityRecord(
				'taxonomy',
				slug,
				{ name },
				{ throwOnError: true }
			);
			return termToItem( newTerm );
		} catch ( error ) {
			if ( error.code !== 'term_exists' ) {
				throw error;
			}

			return { value: String( error.data.term_id ), label: name };
		}
	}

	function onUpdateTerms( newTermIds ) {
		editPost( { [ taxonomy.rest_base ]: newTermIds } );
	}

	// Assigns a term on top of the terms assigned at that moment, rather than
	// the ones a request closed over: a term created in parallel, or picked
	// from the most used ones, may have been assigned in the meantime.
	function assignTerm( termId ) {
		const assignedTermIds = registry
			.select( editorStore )
			.getEditedPostAttribute( taxonomy.rest_base );

		if ( ! assignedTermIds?.includes( termId ) ) {
			onUpdateTerms( [ ...( assignedTermIds ?? EMPTY_ARRAY ), termId ] );
		}
	}

	async function createTerm( name ) {
		const pendingTerm = {
			// A term removed and created again shouldn't share a key with the
			// earlier request, which may still resolve.
			value: PENDING_TERM_PREFIX + ++pendingTermId,
			label: name,
		};
		// Show the term right away, it is assigned once it exists.
		pendingTermsRef.current.add( pendingTerm.value );
		setValues( ( currentValues ) => [ ...currentValues, pendingTerm ] );

		// Lock saving until the term is assigned, so the post isn't saved
		// without it.
		lockPostSaving( pendingTerm.value );
		try {
			let savedTerm;
			try {
				savedTerm = await findOrCreateTerm( name );
			} catch ( error ) {
				createErrorNotice( error.message, {
					type: 'snackbar',
				} );
				// Nothing was assigned, so only the shown term has to go.
				pendingTermsRef.current.delete( pendingTerm.value );
				setValues( ( currentValues ) =>
					currentValues.filter(
						( item ) => ! isSameTerm( item, pendingTerm )
					)
				);
				return false;
			}

			// The term was removed while it was being created.
			if ( ! pendingTermsRef.current.has( pendingTerm.value ) ) {
				return false;
			}

			pendingTermsRef.current.delete( pendingTerm.value );
			setValues( ( currentValues ) =>
				currentValues
					// An existing term can come back for a name that only differs
					// by case or accent, and it may already be shown.
					.filter(
						( item ) =>
							isSameTerm( item, pendingTerm ) ||
							! isSameTerm( item, savedTerm )
					)
					.map( ( item ) =>
						isSameTerm( item, pendingTerm ) ? savedTerm : item
					)
			);
			assignTerm( itemToTermId( savedTerm ) );
			return true;
		} finally {
			unlockPostSaving( pendingTerm.value );
		}
	}

	async function createTerms( names ) {
		const results = await Promise.all(
			names.map( ( name ) => createTerm( name ) )
		);
		// A single announcement, so that the ones for terms added together
		// don't cut each other off.
		if ( results.includes( true ) ) {
			speak( termAddedLabel, 'assertive' );
		}
	}

	function onKeyDownCapture( event ) {
		const { target } = event;
		if (
			event.key !== 'Enter' ||
			// Enter confirms the composed text.
			event.nativeEvent.isComposing ||
			event.keyCode === 229 ||
			! hasCreateAction ||
			! inputValue.trim() ||
			target.getAttribute( 'role' ) !== 'combobox' ||
			// The select picks a highlighted option.
			target.getAttribute( 'aria-activedescendant' )
		) {
			return;
		}

		event.preventDefault();
		onInputValueChange( '' );
		createTerms( newTermNames );
	}

	async function onChange( newValues ) {
		const isCreatingTerm = newValues.some(
			( item ) => item.value === CREATE_TERM_VALUE
		);
		if ( isCreatingTerm ) {
			// Picking the create item leaves the assigned terms untouched, and
			// the terms are only announced once they exist.
			await createTerms( newTermNames );
			return;
		}

		if ( newValues.length !== values.length ) {
			speak(
				newValues.length > values.length
					? termAddedLabel
					: termRemovedLabel,
				'assertive'
			);
		}

		pendingTermsRef.current = new Set(
			newValues.filter( isPendingTerm ).map( ( item ) => item.value )
		);

		// Optimistically update term values.
		// The selector will always re-fetch terms later.
		setValues( newValues );

		// Only the terms added or removed here change, so assigned terms that
		// aren't shown, for example because they couldn't be loaded, are kept.
		// Terms that are still being created have no id to assign yet.
		const shownTerms = values.filter( ( item ) => ! isPendingTerm( item ) );
		const nextShownTerms = newValues.filter(
			( item ) => ! isPendingTerm( item )
		);
		const hasTerm = ( termItems, item ) =>
			termItems.some( ( other ) => isSameTerm( other, item ) );
		const removedTermIds = shownTerms
			.filter( ( item ) => ! hasTerm( nextShownTerms, item ) )
			.map( itemToTermId );
		const addedTermIds = nextShownTerms
			.filter( ( item ) => ! hasTerm( shownTerms, item ) )
			.map( itemToTermId );
		const assignedTermIds =
			registry
				.select( editorStore )
				.getEditedPostAttribute( taxonomy.rest_base ) ?? EMPTY_ARRAY;

		onUpdateTerms( [
			...assignedTermIds.filter(
				( termId ) => ! removedTermIds.includes( termId )
			),
			...addedTermIds.filter(
				( termId ) => ! assignedTermIds.includes( termId )
			),
		] );
	}

	function appendTerm( newTerm ) {
		if ( termIds.includes( newTerm.id ) ) {
			return;
		}

		speak( termAddedLabel, 'assertive' );
		assignTerm( newTerm.id );
	}

	const newTermLabel =
		taxonomy?.labels?.add_new_item ??
		( slug === 'post_tag' ? __( 'Add Tag' ) : __( 'Add Term' ) );
	const singularName =
		taxonomy?.labels?.singular_name ??
		( slug === 'post_tag' ? __( 'Tag' ) : __( 'Term' ) );
	const termAddedLabel = sprintf(
		/* translators: %s: taxonomy singular name, e.g. "Tag". */
		_x( '%s added', 'term' ),
		singularName
	);
	const termRemovedLabel = sprintf(
		/* translators: %s: taxonomy singular name, e.g. "Tag". */
		_x( '%s removed', 'term' ),
		singularName
	);
	const notFoundLabel =
		taxonomy?.labels?.not_found ?? __( 'No results found.' );

	function onInputValueChange( nextInputValue ) {
		setInputValue( nextInputValue );
		// Tracked here rather than in the search, so that a request already in
		// flight is discarded once it resolves.
		lastSearchRef.current = nextInputValue;
		// The suggestions are searched through the REST API and nothing filters
		// them on the client, so the ones for the previous input have to go
		// before they can be picked by mistake.
		setSuggestions( EMPTY_ARRAY );

		// Nothing to search for when the input is cleared, either by the user or
		// after a selection.
		if ( ! nextInputValue ) {
			debouncedSearch.cancel();
			setIsSearching( false );
			return;
		}

		setIsSearching( true );
		debouncedSearch( nextInputValue );
	}

	return (
		<Stack
			direction="column"
			gap="lg"
			onKeyDownCapture={ onKeyDownCapture }
		>
			<SearchableChipSelectControl
				openOnInputClick={ false }
				// Terms are searched through the REST API.
				filter={ null }
				label={ newTermLabel }
				description={ __( 'Separate with commas or the Enter key.' ) }
				items={ items }
				value={ values }
				onValueChange={ onChange }
				isItemEqualToValue={ isSameTerm }
				inputValue={ inputValue }
				onInputValueChange={ onInputValueChange }
				statusContent={
					isSearching ? (
						<SearchableChipSelectControl.LoadingIndicator>
							{ __( 'Searching…' ) }
						</SearchableChipSelectControl.LoadingIndicator>
					) : (
						suggestions.length > 0 && (
							<VisuallyHidden>
								{ sprintf(
									/* translators: %d: number of results. */
									_n(
										'%d result found.',
										'%d results found.',
										suggestions.length
									),
									suggestions.length
								) }
							</VisuallyHidden>
						)
					)
				}
				emptyContent={ isSearching ? null : notFoundLabel }
				showClearButton={ false }
			/>
			<MostUsedTerms taxonomy={ taxonomy } onSelect={ appendTerm } />
		</Stack>
	);
}

export default withFilters( 'editor.PostTaxonomyType' )( FlatTermSelector );
