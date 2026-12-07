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
import type { Taxonomy, Term } from '@wordpress/core-data';
import { useDebounce } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import { store as noticesStore } from '@wordpress/notices';
import type { KeyboardEvent } from 'react';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import { EDITOR_INTENT_SUGGEST } from '../../store/constants';
import { unescapeString } from '../../utils/terms';
import MostUsedTerms from './most-used-terms';

interface TermItem {
	value: string;
	label: string;
	creatable?: boolean;
}

type FlatTerm = Pick< Term< 'view' >, 'id' | 'name' >;
// A term proposed while suggesting, not yet created. See issue #73411.
type ProposedNewTerm = { name: string };

/**
 * Shared reference to an empty array for cases where it is important to avoid
 * returning a new array reference on every invocation.
 */
const EMPTY_ARRAY: never[] = [];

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

const CREATE_TERM_VALUE = '__create__';
const PENDING_TERM_PREFIX = '__pending__:';
let pendingTermId = 0;

/**
 * Maps a term record to the `{ value, label }` shape the select works with.
 *
 * @param term The term record.
 *
 * @return The select item.
 */
const termToItem = ( term: FlatTerm ): TermItem => ( {
	value: String( term.id ),
	label: unescapeString( term.name ),
} );
const itemToTermId = ( item: TermItem ): number => Number( item.value );
const isSameTerm = ( termA: TermItem, termB: TermItem ): boolean =>
	termA.value === termB.value;
const isSameTermName = ( nameA: string, nameB: string ): boolean =>
	nameA.toLowerCase() === nameB.toLowerCase();
const hasTermName = ( terms: TermItem[], name: string ): boolean =>
	terms.some( ( term ) => isSameTermName( term.label, name ) );
const isPendingTerm = ( item: TermItem ): boolean =>
	item.value.startsWith( PENDING_TERM_PREFIX );
// A term proposed while suggesting, which does not exist until a reviewer
// accepts the suggestion. See issue #73411.
const NEW_TERM_PREFIX = '__new__:';
const newTermToItem = ( term: ProposedNewTerm ): TermItem => ( {
	value: NEW_TERM_PREFIX + term.name,
	label: term.name,
} );
const isNewTerm = ( item: TermItem ): boolean =>
	item.value.startsWith( NEW_TERM_PREFIX );

function parseTermNames( input: string ): string[] {
	const names: string[] = [];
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
 * @param props      The component props.
 * @param props.slug The slug of the taxonomy.
 *
 * @return The rendered flat term selector component.
 */
export function FlatTermSelector( { slug }: { slug: string } ) {
	const [ values, setValues ] = useState< TermItem[] >( EMPTY_ARRAY );
	const [ inputValue, setInputValue ] = useState( '' );
	const [ suggestions, setSuggestions ] =
		useState< TermItem[] >( EMPTY_ARRAY );
	const [ isSearching, setIsSearching ] = useState( false );
	const lastSearchRef = useRef( '' );
	// Terms being created, so that a request that resolves can tell whether its
	// term is still shown by the time it does.
	const pendingTermsRef = useRef( new Set< string >() );
	const registry = useRegistry();

	const { editPost, lockPostSaving, unlockPostSaving } =
		useDispatch( editorStore );
	const { saveEntityRecord } = useDispatch( coreStore );
	const { createErrorNotice } = useDispatch( noticesStore );
	const {
		terms,
		termIds,
		newTerms = EMPTY_ARRAY,
		isSuggesting,
		taxonomy,
		hasAssignAction,
		hasCreateAction,
		hasResolvedTerms,
	} = useSelect(
		( select ) => {
			const { getCurrentPost, getEditedPostAttribute } =
				select( editorStore );
			const { getEntityRecords, getEntityRecord, hasFinishedResolution } =
				select( coreStore );
			const post = getCurrentPost();
			// `getEditorIntent` is private while Suggestion mode is experimental.
			const _isSuggesting =
				unlock( select( editorStore ) ).getEditorIntent() ===
				EDITOR_INTENT_SUGGEST;
			const _taxonomy = getEntityRecord< Taxonomy >(
				'root',
				'taxonomy',
				slug
			);
			const _termIds = (
				_taxonomy
					? getEditedPostAttribute( _taxonomy.rest_base )
					: EMPTY_ARRAY
			) as number[] | undefined;
			const canAssign =
				!! _taxonomy &&
				!! post._links?.[ 'wp:action-assign-' + _taxonomy.rest_base ];
			// A new term suggested while suggesting is not created: it rides
			// on the terms proposal until a reviewer accepts it, so assigning
			// terms is all a suggester needs. See issue #73411.
			const canCreate = _isSuggesting
				? canAssign
				: !! _taxonomy &&
					!! post._links?.[
						'wp:action-create-' + _taxonomy.rest_base
					];

			// If the user can't assign terms, there's no need to fetch them.
			if ( ! canAssign ) {
				return {
					hasAssignAction: canAssign,
				};
			}

			const query = {
				...DEFAULT_QUERY,
				// Sort ids so reordering alone doesn't produce a new query key and re-fetch.
				include: _termIds?.length
					? _termIds.toSorted( ( a, b ) => a - b ).join( ',' )
					: undefined,
				per_page: -1,
			};

			return {
				hasCreateAction: canCreate,
				hasAssignAction: canAssign,
				taxonomy: _taxonomy,
				termIds: _termIds,
				newTerms: unlock( select( editorStore ) ).getProposedNewTerms(
					_taxonomy.rest_base
				),
				isSuggesting: _isSuggesting,
				terms: _termIds?.length
					? getEntityRecords< FlatTerm >( 'taxonomy', slug, query )
					: EMPTY_ARRAY,
				hasResolvedTerms: hasFinishedResolution( 'getEntityRecords', [
					'taxonomy',
					slug,
					query,
				] ),
			};
		},
		[ slug ]
	);

	// Update terms state only after the selectors are resolved.
	// We're using this to avoid terms temporarily disappearing on slow networks
	// while core data makes REST API requests.
	useEffect( () => {
		if ( hasResolvedTerms ) {
			setValues( ( currentValues ) => [
				...( terms ?? [] ).map( termToItem ),
				// Terms that are still being created, or only proposed,
				// aren't in the store.
				...currentValues.filter(
					( item ) => isPendingTerm( item ) || isNewTerm( item )
				),
			] );
		}
	}, [ terms, hasResolvedTerms ] );

	// Proposed new terms show like the terms they would become.
	useEffect( () => {
		setValues( ( currentValues ) => {
			const kept = currentValues.filter(
				( item ) => ! isNewTerm( item )
			);
			if ( kept.length === currentValues.length && ! newTerms.length ) {
				return currentValues;
			}
			return [ ...kept, ...newTerms.map( newTermToItem ) ];
		} );
	}, [ newTerms ] );

	const searchTerms = useCallback(
		async ( search: string ) => {
			const records = await registry
				.resolveSelect( coreStore )
				.getEntityRecords< FlatTerm >( 'taxonomy', slug, {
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

	async function findOrCreateTerm( name: string ): Promise< TermItem > {
		try {
			const newTerm = ( await saveEntityRecord(
				'taxonomy',
				slug,
				{ name },
				{ throwOnError: true }
			) ) as FlatTerm;
			return termToItem( newTerm );
		} catch ( error ) {
			const err = error as {
				code?: string;
				data: { term_id: number };
			};
			if ( err.code !== 'term_exists' ) {
				throw error;
			}

			return { value: String( err.data.term_id ), label: name };
		}
	}

	/**
	 * Assign terms.
	 *
	 * @param newTermIds     Term ids.
	 * @param [nextNewTerms] The proposed new terms to keep while suggesting;
	 *                       the current ones when omitted.
	 */
	function onUpdateTerms(
		newTermIds: number[],
		nextNewTerms?: ProposedNewTerm[]
	) {
		const keptNewTerms: ProposedNewTerm[] =
			nextNewTerms ??
			unlock( registry.select( editorStore ) ).getProposedNewTerms(
				taxonomy!.rest_base
			);
		editPost( {
			[ taxonomy!.rest_base ]: keptNewTerms.length
				? [ ...newTermIds, ...keptNewTerms ]
				: newTermIds,
		} );
	}

	// Proposes a term that does not exist yet, while suggesting.
	function proposeTerm( name: string ) {
		const proposed: ProposedNewTerm[] = unlock(
			registry.select( editorStore )
		).getProposedNewTerms( taxonomy!.rest_base );
		if ( proposed.some( ( term ) => isSameTermName( term.name, name ) ) ) {
			return;
		}
		onUpdateTerms(
			( registry
				.select( editorStore )
				.getEditedPostAttribute( taxonomy!.rest_base ) as
				| number[]
				| undefined ) ?? EMPTY_ARRAY,
			[ ...proposed, { name } ]
		);
		speak( termAddedLabel, 'assertive' );
	}

	// Assigns a term on top of the terms assigned at that moment, rather than
	// the ones a request closed over: a term created in parallel, or picked
	// from the most used ones, may have been assigned in the meantime.
	function assignTerm( termId: number ) {
		const assignedTermIds = registry
			.select( editorStore )
			.getEditedPostAttribute( taxonomy!.rest_base ) as
			number[] | undefined;

		if ( ! assignedTermIds?.includes( termId ) ) {
			onUpdateTerms( [ ...( assignedTermIds ?? EMPTY_ARRAY ), termId ] );
		}
	}

	async function createTerm( name: string ): Promise< boolean > {
		const pendingTerm: TermItem = {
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
			let savedTerm: TermItem;
			try {
				savedTerm = await findOrCreateTerm( name );
			} catch ( error ) {
				createErrorNotice( ( error as Error ).message, {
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

	async function createTerms( names: string[] ) {
		const results = await Promise.all(
			names.map( ( name ) => createTerm( name ) )
		);
		// A single announcement, so that the ones for terms added together
		// don't cut each other off.
		if ( results.includes( true ) ) {
			speak( termAddedLabel, 'assertive' );
		}
	}

	function onKeyDownCapture( event: KeyboardEvent< HTMLDivElement > ) {
		const target = event.target as HTMLElement;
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
		if ( isSuggesting ) {
			newTermNames.forEach( proposeTerm );
			return;
		}
		createTerms( newTermNames );
	}

	async function onChange( newValues: TermItem[] ) {
		const isCreatingTerm = newValues.some(
			( item ) => item.value === CREATE_TERM_VALUE
		);
		if ( isCreatingTerm ) {
			if ( isSuggesting ) {
				newTermNames.forEach( proposeTerm );
				return;
			}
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
		onUpdateTerms(
			// Terms that are still being created, or only proposed, have no
			// id to assign yet.
			newValues
				.filter(
					( item ) => ! isPendingTerm( item ) && ! isNewTerm( item )
				)
				.map( itemToTermId ),
			newTerms.filter( ( term: ProposedNewTerm ) =>
				newValues.some(
					( item ) => item.value === newTermToItem( term ).value
				)
			)
		);
	}

	function appendTerm( newTerm: FlatTerm ) {
		if ( termIds!.includes( newTerm.id ) ) {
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

	function onInputValueChange( nextInputValue: string ) {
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
