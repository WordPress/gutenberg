import { __experimentalVStack as VStack } from '@wordpress/components';
import {
	Notice,
	SearchableChipSelectControl,
	VisuallyHidden,
} from '@wordpress/ui';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import {
	useState,
	useEffect,
	useMemo,
	useRef,
	Fragment,
} from '@wordpress/element';
import { useDebounce } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import { decodeEntities } from '@wordpress/html-entities';
import { sprintf, _n, _x, __ } from '@wordpress/i18n';
import { useTaxonomies } from '../../utils';
import type {
	FlatTerm,
	HierarchicalTerm,
	LimitedTermCountProps,
	QueryTaxQuery,
	TaxQueryTerms,
	TaxonomyControlsProps,
	TaxonomyItemProps,
	TermItem,
} from '../../types';

const EMPTY_ARRAY: never[] = [];
const EMPTY_MAP = new Map< number, TermItem >();
const BASE_QUERY = {
	order: 'asc',
	orderby: 'name',
	context: 'view',
};
const FLAT_QUERY = { ...BASE_QUERY, _fields: 'id,name' };
const TREE_QUERY = { ...BASE_QUERY, _fields: 'id,name,parent', per_page: -1 };

const MAX_TERMS_TO_LIST = 100;
const MAX_SEARCH_RESULTS = 20;

/**
 * Matches items by term id.
 *
 * @param item     An item from the list.
 * @param selected A currently selected item.
 * @return Whether both refer to the same term.
 */
const isItemEqualToValue = ( item: TermItem, selected: TermItem ) =>
	item.value === selected.value;

/**
 * Announces how many terms the list holds.
 *
 * @return The announcement, or nothing while the list is empty.
 */
function ListedTermCount() {
	const count = SearchableChipSelectControl.useFilteredItems().length;

	if ( ! count ) {
		return null;
	}

	return (
		<VisuallyHidden>
			{ sprintf(
				/* translators: %d: number of results. */
				_n( '%d result found.', '%d results found.', count ),
				count
			) }
		</VisuallyHidden>
	);
}

/**
 * Explains that the server returned only part of the matching terms, and how to find more.
 *
 * @param props
 * @param props.isSearch Whether the terms are search results.
 * @param props.shown    The number of terms shown.
 * @param props.total    The number of matching terms.
 */
function LimitedTermCount( { isSearch, shown, total }: LimitedTermCountProps ) {
	if ( ! isSearch ) {
		return sprintf(
			/* translators: %d: number of terms shown. */
			__( 'Showing the first %d. Search to find more.' ),
			shown
		);
	}
	return sprintf(
		/* translators: 1: number of terms shown. 2: number of matching terms. */
		_n(
			'Showing %1$d of %2$d result. Refine your search to see more.',
			'Showing %1$d of %2$d results. Refine your search to see more.',
			total
		),
		shown,
		total
	);
}

const termToItem = ( term: { id: number; name: string } ): TermItem => ( {
	value: String( term.id ),
	label: decodeEntities( term.name ),
} );

/**
 * Turns the terms of a hierarchical taxonomy into items, keyed by term id.
 * A nested term carries the terms it sits under as its description.
 *
 * @param terms All the terms of the taxonomy.
 * @return The items, keyed by term id.
 */
function getTreeItems( terms: HierarchicalTerm[] ): Map< number, TermItem > {
	const termById = new Map( terms.map( ( term ) => [ term.id, term ] ) );
	const items = new Map< number, TermItem >();
	for ( const term of terms ) {
		const ancestors: string[] = [];
		const visited = new Set( [ term.id ] );
		let parent = termById.get( term.parent );
		while ( parent && ! visited.has( parent.id ) ) {
			visited.add( parent.id );
			ancestors.unshift( decodeEntities( parent.name ) );
			parent = termById.get( parent.parent );
		}
		items.set( term.id, {
			value: String( term.id ),
			label: decodeEntities( term.name ),
			description: ancestors.length
				? ancestors.reduce( ( path, ancestor ) =>
						sprintf(
							/* translators: 1: a term. 2: the term it holds. */
							_x( '%1$s › %2$s', 'term ancestors' ),
							path,
							ancestor
						)
					)
				: undefined,
		} );
	}
	return items;
}

/**
 * Renders the selected terms of a hierarchical taxonomy as chips, showing the
 * terms a nested term sits under in a quieter style than its name.
 *
 * @param selected The selected items.
 * @return The chips.
 */
function renderTreeChips( selected: TermItem[] ) {
	return selected.map( ( item ) => (
		<SearchableChipSelectControl.ChipWithRemove
			key={ item.value }
			aria-label={
				item.description
					? sprintf(
							/* translators: 1: term name. 2: the terms it sits under, from the top level down. */
							_x( '%1$s (%2$s)', 'term' ),
							item.label,
							item.description
						)
					: undefined
			}
		>
			{ item.label }
			{ item.description && (
				<span className="block-library-query-inspector__taxonomy-control-path">
					{ item.description }
				</span>
			) }
		</SearchableChipSelectControl.ChipWithRemove>
	) );
}

export function TaxonomyControls( { onChange, query }: TaxonomyControlsProps ) {
	const { postType, taxQuery } = query;

	const taxonomies = useTaxonomies( postType );
	if ( ! taxonomies?.length ) {
		return null;
	}

	return (
		<VStack spacing={ 4 }>
			{ taxonomies.map( ( taxonomy ) => {
				const includeTermIds =
					taxQuery?.include?.[ taxonomy.slug ] || EMPTY_ARRAY;
				const excludeTermIds =
					taxQuery?.exclude?.[ taxonomy.slug ] || EMPTY_ARRAY;
				const onChangeTaxQuery = (
					newTermIds: number[],
					key: 'include' | 'exclude'
				) => {
					const newPartialTaxQuery: TaxQueryTerms = {
						...taxQuery?.[ key ],
						[ taxonomy.slug ]: newTermIds,
					};
					// Remove empty arrays from the partial `taxQuery` (include|exclude).
					if ( ! newTermIds.length ) {
						delete newPartialTaxQuery[ taxonomy.slug ];
					}
					const newTaxQuery: QueryTaxQuery = {
						...taxQuery,
						[ key ]: !! Object.keys( newPartialTaxQuery ).length
							? newPartialTaxQuery
							: undefined,
					};
					onChange( {
						// Clean up `taxQuery` if all filters are removed.
						taxQuery: Object.values( newTaxQuery ).every(
							( value ) => ! value
						)
							? undefined
							: newTaxQuery,
					} );
				};
				return (
					<Fragment key={ taxonomy.slug }>
						<TaxonomyItem
							taxonomy={ taxonomy }
							termIds={ includeTermIds }
							oppositeTermIds={ excludeTermIds }
							onChange={ ( value ) =>
								onChangeTaxQuery( value, 'include' )
							}
							label={ taxonomy.name }
						/>
						<TaxonomyItem
							taxonomy={ taxonomy }
							termIds={ excludeTermIds }
							oppositeTermIds={ includeTermIds }
							onChange={ ( value ) =>
								onChangeTaxQuery( value, 'exclude' )
							}
							label={
								/* translators: %s: taxonomy name */
								sprintf( __( 'Exclude: %s' ), taxonomy.name )
							}
						/>
					</Fragment>
				);
			} ) }
		</VStack>
	);
}

/**
 * Renders a `SearchableChipSelectControl` for a given taxonomy.
 *
 * The list of terms is browsable: opening the control lists the existing terms
 * without requiring the user to remember and type their names. Typing narrows
 * the list down, in the browser for a hierarchical taxonomy and through a
 * server side search for a flat one.
 *
 * @param props                 The props for the component.
 * @param props.taxonomy        The taxonomy object.
 * @param props.termIds         An array with the block's term ids for the given taxonomy.
 * @param props.oppositeTermIds An array with the opposite control's term ids (to exclude from suggestions).
 * @param props.onChange        Callback `onChange` function.
 * @param props.label           Label of the control.
 * @return The rendered component.
 */
function TaxonomyItem( {
	taxonomy,
	termIds,
	oppositeTermIds,
	onChange,
	label,
}: TaxonomyItemProps ) {
	const [ hasOpened, setHasOpened ] = useState( false );
	const [ inputValue, setInputValue ] = useState( '' );
	const [ search, setSearch ] = useState( '' );
	const [ value, setValue ] = useState< TermItem[] >( EMPTY_ARRAY );
	const wrapperRef = useRef< HTMLDivElement >( null );
	const debouncedSearch = useDebounce( setSearch, 250 );
	const isHierarchical = !! taxonomy.hierarchical;
	const needsTree = isHierarchical && ( hasOpened || !! termIds?.length );
	const { tree, treeHasResolved } = useSelect(
		( select ) => {
			if ( ! needsTree ) {
				return { tree: null, treeHasResolved: false };
			}
			const { getEntityRecords, hasFinishedResolution } =
				select( coreStore );
			const selectorArgs: [ string, string, Record< string, unknown > ] =
				[ 'taxonomy', taxonomy.slug, TREE_QUERY ];
			const records = getEntityRecords( ...selectorArgs ) as
				{ id: number; name: string; parent: number }[] | null;
			const hasResolved = hasFinishedResolution(
				'getEntityRecords',
				selectorArgs
			);
			return {
				tree: hasResolved ? records : null,
				treeHasResolved: hasResolved,
			};
		},
		[ needsTree, taxonomy.slug ]
	);
	const treeItemById = useMemo(
		() => ( tree ? getTreeItems( tree ) : EMPTY_MAP ),
		[ tree ]
	);
	const { listedTerms, listTotal, listHasResolved } = useSelect(
		( select ) => {
			if ( isHierarchical || ! hasOpened ) {
				return {
					listedTerms: EMPTY_ARRAY,
					listTotal: null,
					listHasResolved: false,
				};
			}
			const {
				getEntityRecords,
				getEntityRecordsTotalItems,
				hasFinishedResolution,
			} = select( coreStore );

			const selectorArgs: [ string, string, Record< string, unknown > ] =
				[
					'taxonomy',
					taxonomy.slug,
					{
						...FLAT_QUERY,
						...( search && { search } ),
						// Leave out the opposite control's terms on the server, so
						// they don't use up places in the page.
						...( oppositeTermIds.length && {
							exclude: oppositeTermIds,
						} ),
						per_page: search
							? MAX_SEARCH_RESULTS
							: MAX_TERMS_TO_LIST,
					},
				];
			return {
				listedTerms:
					( getEntityRecords( ...selectorArgs ) as
						FlatTerm[] | null ) || EMPTY_ARRAY,
				listTotal: getEntityRecordsTotalItems( ...selectorArgs ),
				listHasResolved: hasFinishedResolution(
					'getEntityRecords',
					selectorArgs
				),
			};
		},
		[ isHierarchical, hasOpened, search, taxonomy.slug, oppositeTermIds ]
	);
	const [ lastListedTerms, setLastListedTerms ] =
		useState< FlatTerm[] >( EMPTY_ARRAY );
	useEffect( () => {
		if ( listHasResolved ) {
			setLastListedTerms( listedTerms );
		}
	}, [ listHasResolved, listedTerms ] );
	const shownTerms = listHasResolved ? listedTerms : lastListedTerms;
	// `existingTerms` are the selected terms of a flat taxonomy, fetched with the same fields as the list.
	// They are used to extract the terms' names to populate the control properly
	// and to sanitize the provided `termIds`, by setting only the ones that exist.
	const existingTerms = useSelect(
		( select ) => {
			if ( isHierarchical || ! termIds?.length ) {
				return EMPTY_ARRAY;
			}
			const { getEntityRecords } = select( coreStore );
			return getEntityRecords( 'taxonomy', taxonomy.slug, {
				...FLAT_QUERY,
				include: termIds,
				per_page: termIds.length,
			} ) as FlatTerm[] | null;
		},
		[ isHierarchical, taxonomy.slug, termIds ]
	);
	const selectedItemById = useMemo( () => {
		if ( isHierarchical ) {
			return treeItemById;
		}
		return new Map(
			( existingTerms || EMPTY_ARRAY ).map( ( term ) => [
				term.id,
				termToItem( term ),
			] )
		);
	}, [ isHierarchical, treeItemById, existingTerms ] );
	// Update the `value` state only after the selectors are resolved
	// to avoid emptying the input when we're changing terms.
	useEffect( () => {
		if ( ! termIds?.length ) {
			setValue( EMPTY_ARRAY );
		}
		if ( ! selectedItemById.size ) {
			return;
		}
		// Returns only the existing entity ids. This prevents the component
		// from crashing in the editor, when non existing ids are provided.
		setValue(
			termIds
				.map( ( id ) => selectedItemById.get( id ) )
				.filter( ( item ): item is TermItem => Boolean( item ) )
		);
	}, [ termIds, selectedItemById ] );
	// The selected terms that no longer exist, e.g. because they were deleted.
	// They are left out of the control, but stay in the query, where an
	// included one alone makes the block show no posts, so the user is
	// offered to remove them.
	// The terms are checked only once they have loaded, and not when the
	// request failed, so that a term is never reported missing by mistake.
	const missingTermIds = useMemo( () => {
		if ( ! termIds?.length ) {
			return EMPTY_ARRAY;
		}
		if ( isHierarchical ? ! tree : ! existingTerms ) {
			return EMPTY_ARRAY;
		}
		const missing = termIds.filter(
			( id ) => ! selectedItemById.has( id )
		);
		return missing.length ? missing : EMPTY_ARRAY;
	}, [ termIds, isHierarchical, tree, existingTerms, selectedItemById ] );
	const onRemoveMissingTerms = () => {
		onChange( termIds.filter( ( id ) => ! missingTermIds.includes( id ) ) );
		speak(
			sprintf(
				/* translators: %d: number of terms removed. */
				_n(
					'%d deleted term removed.',
					'%d deleted terms removed.',
					missingTermIds.length
				),
				missingTermIds.length
			),
			'assertive'
		);
		// The notice and its button go away, so keep the focus on the control.
		wrapperRef.current
			?.querySelector< HTMLElement >( '[role="combobox"]' )
			?.focus();
	};
	const items = useMemo( () => {
		// A flat taxonomy's list leaves out the opposite control's terms on the
		// server, but the previous list stays on screen while the next loads.
		const excludedIds = new Set( oppositeTermIds.map( String ) );
		const listed = isHierarchical
			? Array.from( treeItemById.values() )
			: shownTerms.map( termToItem );
		return listed.filter( ( item ) => ! excludedIds.has( item.value ) );
	}, [ isHierarchical, treeItemById, shownTerms, oppositeTermIds ] );
	const onInputValueChange = ( nextInputValue: string ) => {
		setInputValue( nextInputValue );
		if ( ! isHierarchical ) {
			debouncedSearch( nextInputValue );
		}
	};
	const onTermsChange = ( newValue: TermItem[] ) => {
		if ( newValue.length !== value.length ) {
			const singularName = taxonomy.labels?.singular_name ?? __( 'Term' );
			speak(
				newValue.length > value.length
					? sprintf(
							/* translators: %s: taxonomy singular name, e.g. "Tag". */
							_x( '%s added', 'term' ),
							singularName
						)
					: sprintf(
							/* translators: %s: taxonomy singular name, e.g. "Tag". */
							_x( '%s removed', 'term' ),
							singularName
						),
				'assertive'
			);
		}
		debouncedSearch.cancel();
		setInputValue( '' );
		setSearch( '' );
		// Show the selection right away, before the selected terms resolve.
		setValue( newValue );
		onChange( newValue.map( ( item ) => Number( item.value ) ) );
	};
	const isDebouncing = ! isHierarchical && inputValue !== search;
	const isPending = isHierarchical
		? ! treeHasResolved
		: isDebouncing || ! listHasResolved;
	// The server limits how many terms of a flat taxonomy are listed. When
	// there are more, say so.
	const isLimited = ! isHierarchical && listTotal! > shownTerms.length;
	let statusContent = <ListedTermCount />;
	if ( isPending ) {
		statusContent = <SearchableChipSelectControl.LoadingIndicator />;
	} else if ( isLimited ) {
		statusContent = (
			<div className="block-library-query-inspector__taxonomy-control-limited-count">
				<LimitedTermCount
					isSearch={ !! search }
					shown={ items.length }
					total={ listTotal! }
				/>
			</div>
		);
	}
	return (
		<div
			ref={ wrapperRef }
			className="block-library-query-inspector__taxonomy-control"
			onKeyDownCapture={ ( event ) => {
				if (
					event.key === 'Enter' &&
					isPending &&
					( event.target as HTMLElement ).getAttribute( 'role' ) ===
						'combobox' &&
					! ( event.target as HTMLElement ).getAttribute(
						'aria-activedescendant'
					)
				) {
					event.preventDefault();
					event.stopPropagation();
				}
			} }
		>
			<SearchableChipSelectControl
				label={ label }
				items={ items }
				value={ value }
				onValueChange={ onTermsChange }
				inputValue={ inputValue }
				onInputValueChange={ onInputValueChange }
				onOpenChange={ ( isOpen ) => {
					if ( isOpen ) {
						setHasOpened( true );
					}
				} }
				filter={ isHierarchical || isPending ? undefined : null }
				autoHighlight={ ( inputValue ? 'always' : true ) as boolean }
				isItemEqualToValue={ isItemEqualToValue }
				chipsContent={ isHierarchical ? renderTreeChips : undefined }
				statusContent={ statusContent }
				emptyContent={ isPending ? null : undefined }
			/>
			{ !! missingTermIds.length && (
				<Notice.Root
					intent="warning"
					className="block-library-query-inspector__taxonomy-control-missing-terms"
				>
					<Notice.Description>
						{ sprintf(
							/* translators: %d: number of selected terms that no longer exist. */
							_n(
								'%d selected term no longer exists.',
								'%d selected terms no longer exist.',
								missingTermIds.length
							),
							missingTermIds.length
						) }
					</Notice.Description>
					<Notice.Actions>
						<Notice.ActionButton
							variant="outline"
							onClick={ onRemoveMissingTerms }
						>
							{ 1 === missingTermIds.length
								? __( 'Remove deleted term' )
								: __( 'Remove deleted terms' ) }
						</Notice.ActionButton>
					</Notice.Actions>
				</Notice.Root>
			) }
		</div>
	);
}
