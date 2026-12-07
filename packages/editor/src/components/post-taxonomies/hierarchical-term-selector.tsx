import { __, _n, _x, sprintf } from '@wordpress/i18n';
import {
	memo,
	useDeferredValue,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import { store as noticesStore } from '@wordpress/notices';
import {
	Button,
	CheckboxControl as WCCheckboxControl,
	TreeSelect,
	withFilters,
	SearchControl,
} from '@wordpress/components';
import { InputControl, Spinner, Stack } from '@wordpress/ui';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useDebounce, useEvent } from '@wordpress/compose';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import type { Taxonomy, Term } from '@wordpress/core-data';
import { speak } from '@wordpress/a11y';
import { decodeEntities } from '@wordpress/html-entities';
import type { ComponentProps, FormEvent } from 'react';
import { buildTermsTree } from '../../utils/terms';
import type { TermTreeNode } from '../../utils/types';
import { normalizeTextString } from '../../utils/normalize-text-string';
import { store as editorStore } from '../../store';
import { EDITOR_INTENT_SUGGEST } from '../../store/constants';
import { unlock } from '../../lock-unlock';

const { RECEIVE_INTERMEDIATE_RESULTS } = unlock( coreDataPrivateApis );

type HierarchicalTerm = Pick< Term< 'view' >, 'id' | 'name' | 'parent' >;
type HierarchicalTermNode = TermTreeNode< HierarchicalTerm >;
// A term proposed while suggesting, not yet created. See issue #73411.
type ProposedNewTerm = { name: string; parent?: number };

/**
 * Module Constants
 */
const DEFAULT_QUERY = {
	per_page: -1,
	orderby: 'name',
	order: 'asc',
	_fields: 'id,name,parent',
	context: 'view',
	[ RECEIVE_INTERMEDIATE_RESULTS ]: true,
};
const MIN_TERMS_COUNT_FOR_FILTER = 8;
const EMPTY_ARRAY: never[] = [];
const SPEAK_DEBOUNCE_MS = 500;

function getResultCount( termsTree: HierarchicalTermNode[] ): number {
	let count = 0;
	for ( const term of termsTree ) {
		count++;
		if ( undefined !== term.children ) {
			count += getResultCount( term.children );
		}
	}
	return count;
}

// Memoized on primitive props, so toggling one term does not re-render every
// checkbox in the list.
const TermCheckbox = memo( function Checkbox( {
	id,
	name,
	checked,
	onToggle,
}: {
	id: number;
	name: string;
	checked: boolean;
	onToggle: ( id: number ) => void;
} ) {
	return (
		<WCCheckboxControl
			checked={ checked }
			onChange={ () => onToggle( id ) }
			label={ decodeEntities( name ) }
		/>
	);
} );

function TermRow( {
	term,
	selectedTerms,
	onToggle,
}: {
	term: HierarchicalTermNode;
	selectedTerms: Set< number >;
	onToggle: ( id: number ) => void;
} ) {
	return (
		<div className="editor-post-taxonomies__hierarchical-terms-choice">
			<TermCheckbox
				id={ term.id }
				name={ term.name }
				checked={ selectedTerms.has( term.id ) }
				onToggle={ onToggle }
			/>
			{ !! term.children.length && (
				<div className="editor-post-taxonomies__hierarchical-terms-subchoices">
					{ term.children.map( ( child ) => (
						<TermRow
							key={ child.id }
							term={ child }
							selectedTerms={ selectedTerms }
							onToggle={ onToggle }
						/>
					) ) }
				</div>
			) }
		</div>
	);
}

/**
 * Sort Terms by Selected.
 *
 * @param termsTree Array of terms in tree format.
 * @param terms     Selected terms.
 *
 * @return Sorted array of terms.
 */
export function sortBySelected< T extends { id: number; children?: T[] } >(
	termsTree: T[],
	terms: number[]
): T[] {
	const selectedTerms = new Set( terms );
	const treeHasSelection = ( termTree: T ): boolean => {
		if ( selectedTerms.has( termTree.id ) ) {
			return true;
		}
		return !! termTree.children?.some( treeHasSelection );
	};

	// Partition rather than sort: each subtree is walked once, and terms keep
	// their relative order within each group.
	const selected: T[] = [];
	const unselected: T[] = [];
	for ( const termTree of termsTree ) {
		if ( treeHasSelection( termTree ) ) {
			selected.push( termTree );
		} else {
			unselected.push( termTree );
		}
	}

	return [ ...selected, ...unselected ];
}

/**
 * Find term by parent id or name.
 *
 * @param terms  Array of Terms.
 * @param parent id.
 * @param name   Term name.
 * @return Term object.
 */
export function findTerm(
	terms: HierarchicalTerm[],
	parent: number | string,
	name: string
): HierarchicalTerm | undefined {
	return terms.find( ( term ) => {
		return (
			( ( ! term.parent && ! parent ) ||
				parseInt( String( term.parent ) ) ===
					parseInt( String( parent ) ) ) &&
			decodeEntities( term.name ).toLowerCase() === name.toLowerCase()
		);
	} );
}

/**
 * Get filter matcher function.
 *
 * @param filterValue Filter value.
 * @return Matcher function.
 */
export function getFilterMatcher(
	filterValue: string
): ( originalTerm: HierarchicalTermNode ) => HierarchicalTermNode | false {
	// Normalize once rather than per visited term.
	const normalizedFilterValue = normalizeTextString( filterValue );
	const matchTermsForFilter = (
		originalTerm: HierarchicalTermNode
	): HierarchicalTermNode | false => {
		if ( '' === filterValue ) {
			return originalTerm;
		}

		// Shallow clone, because we'll be filtering the term's children and
		// don't want to modify the original term.
		const term = { ...originalTerm };

		// Map and filter the children, recursive so we deal with grandchildren
		// and any deeper levels.
		if ( term.children.length > 0 ) {
			term.children = term.children
				.map( matchTermsForFilter )
				.filter( ( child ): child is HierarchicalTermNode => !! child );
		}

		// If the term's name contains the filterValue, or it has children
		// (i.e. some child matched at some point in the tree) then return it.
		if (
			-1 !==
				normalizeTextString( decodeEntities( term.name ) ).indexOf(
					normalizedFilterValue
				) ||
			term.children.length > 0
		) {
			return term;
		}

		// Otherwise, return false. After mapping, the list of terms will need
		// to have false values filtered out.
		return false;
	};
	return matchTermsForFilter;
}

/**
 * Hierarchical term selector.
 *
 * @param props      Component props.
 * @param props.slug Taxonomy slug.
 * @return Hierarchical term selector component.
 */
export function HierarchicalTermSelector( { slug }: { slug: string } ) {
	const [ adding, setAdding ] = useState( false );
	const [ formName, setFormName ] = useState( '' );
	const [ formParent, setFormParent ] = useState( '' );
	const [ showForm, setShowForm ] = useState( false );
	const [ filterValue, setFilterValue ] = useState( '' );
	// Filtering rebuilds the visible list, so let typing stay responsive and
	// render the results in a lower priority pass.
	const deferredFilterValue = useDeferredValue( filterValue );
	const debouncedSpeak = useDebounce( speak, SPEAK_DEBOUNCE_MS );

	const {
		hasCreateAction,
		hasAssignAction,
		terms,
		newTerms,
		isSuggesting,
		loading,
		availableTerms,
		taxonomy,
	} = useSelect(
		( select ) => {
			const { getCurrentPost, getEditedPostAttribute } =
				select( editorStore );
			const { getEntityRecord, getEntityRecords, isResolving } =
				select( coreStore );
			const _taxonomy = getEntityRecord< Taxonomy >(
				'root',
				'taxonomy',
				slug
			);
			const post = getCurrentPost();
			// `getEditorIntent` is private while Suggestion mode is experimental.
			const _isSuggesting =
				unlock( select( editorStore ) ).getEditorIntent() ===
				EDITOR_INTENT_SUGGEST;

			const _hasAssignAction = _taxonomy
				? !! post._links?.[ 'wp:action-assign-' + _taxonomy.rest_base ]
				: false;

			return {
				// A new term suggested while suggesting is not created: it
				// rides on the terms proposal until a reviewer accepts it, so
				// assigning terms is all a suggester needs. See issue #73411.
				hasCreateAction:
					_taxonomy && _isSuggesting
						? _hasAssignAction
						: !! _taxonomy &&
							!! post._links?.[
								'wp:action-create-' + _taxonomy.rest_base
							],
				hasAssignAction: _hasAssignAction,
				terms: ( _taxonomy
					? getEditedPostAttribute( _taxonomy.rest_base )
					: EMPTY_ARRAY ) as number[],
				newTerms: ( _taxonomy
					? unlock( select( editorStore ) ).getProposedNewTerms(
							_taxonomy.rest_base
						)
					: EMPTY_ARRAY ) as ProposedNewTerm[],
				isSuggesting: _isSuggesting,
				loading: isResolving( 'getEntityRecords', [
					'taxonomy',
					slug,
					DEFAULT_QUERY,
				] ),
				availableTerms:
					getEntityRecords< HierarchicalTerm >(
						'taxonomy',
						slug,
						DEFAULT_QUERY
					) || EMPTY_ARRAY,
				taxonomy: _taxonomy,
			};
		},
		[ slug ]
	);

	const registry = useRegistry();
	const { editPost, lockPostSaving, unlockPostSaving } =
		useDispatch( editorStore );
	const { saveEntityRecord } = useDispatch( coreStore );
	const { createErrorNotice } = useDispatch( noticesStore );

	const selectedTerms = useMemo( () => new Set( terms ), [ terms ] );
	const availableTermsTree = useMemo(
		() => sortBySelected( buildTermsTree( availableTerms ), terms ),
		// Remove `terms` from the dependency list to avoid reordering every time
		// checking or unchecking a term.
		[ availableTerms ]
	);

	const shownTerms = useMemo( () => {
		if ( '' === deferredFilterValue ) {
			return availableTermsTree;
		}
		return availableTermsTree
			.map( getFilterMatcher( deferredFilterValue ) )
			.filter( ( term ): term is HierarchicalTermNode => !! term );
	}, [ availableTermsTree, deferredFilterValue ] );

	const resultCount = getResultCount( shownTerms );

	useEffect( () => {
		if ( '' === deferredFilterValue ) {
			return;
		}
		debouncedSpeak(
			sprintf(
				/* translators: %d: number of results. */
				_n( '%d result found.', '%d results found.', resultCount ),
				resultCount
			),
			'polite'
		);

		return () => debouncedSpeak.cancel();
	}, [ resultCount, deferredFilterValue, debouncedSpeak ] );

	/**
	 * Update terms for post.
	 *
	 * @param termIds        Term ids.
	 * @param [nextNewTerms] The proposed new terms to keep, while suggesting.
	 */
	const onUpdateTerms = (
		termIds: number[],
		nextNewTerms: ProposedNewTerm[] = newTerms
	) => {
		editPost( {
			[ taxonomy!.rest_base ]: nextNewTerms.length
				? [ ...termIds, ...nextNewTerms ]
				: termIds,
		} );
	};

	// Stable, so unchanged checkboxes can bail out of re-rendering.
	const onToggleTerm = useEvent( ( termId: number ) => {
		onUpdateTerms(
			selectedTerms.has( termId )
				? terms.filter( ( term ) => term !== termId )
				: [ ...terms, termId ]
		);
	} );

	if ( ! hasAssignAction ) {
		return null;
	}

	/**
	 * Append new term.
	 *
	 * @param term        Term object.
	 * @param term.name   Term name.
	 * @param term.parent Optional parent term id.
	 * @return A promise that resolves to save term object.
	 */
	const addTerm = ( term: { name: string; parent?: string } ) => {
		return saveEntityRecord( 'taxonomy', slug, term, {
			throwOnError: true,
		} ) as Promise< HierarchicalTerm >;
	};

	const onChangeFormName = ( value: string ) => {
		setFormName( value );
	};

	/**
	 * Handler for changing form parent.
	 *
	 * @param parentId Parent post id.
	 */
	const onChangeFormParent = ( parentId: string ) => {
		setFormParent( parentId );
	};

	const onToggleForm = () => {
		setShowForm( ! showForm );
	};

	const termAddedMessage = () =>
		sprintf(
			/* translators: %s: term name. */
			_x( '%s added', 'term' ),
			taxonomy?.labels?.singular_name ??
				( slug === 'category' ? __( 'Category' ) : __( 'Term' ) )
		);

	const onAddTerm = async ( event: FormEvent< HTMLFormElement > ) => {
		event.preventDefault();
		if ( formName === '' || adding ) {
			return;
		}

		// Check if the term we are adding already exists.
		const existingTerm = findTerm( availableTerms, formParent, formName );
		if ( existingTerm ) {
			// If the term we are adding exists but is not selected select it.
			if ( ! terms.some( ( term ) => term === existingTerm.id ) ) {
				onUpdateTerms( [ ...terms, existingTerm.id ] );
			}

			setFormName( '' );
			setFormParent( '' );

			return;
		}
		// While suggesting, the term is proposed rather than created: it is
		// created once a reviewer accepts the suggestion.
		if ( isSuggesting ) {
			const isProposed = newTerms.some(
				( term ) =>
					term.name.toLowerCase() === formName.toLowerCase() &&
					( term.parent ?? 0 ) === Number( formParent || 0 )
			);
			if ( ! isProposed ) {
				onUpdateTerms( terms, [
					...newTerms,
					{
						name: formName,
						...( formParent
							? { parent: Number( formParent ) }
							: {} ),
					},
				] );
				speak( termAddedMessage(), 'assertive' );
			}
			setFormName( '' );
			setFormParent( '' );
			return;
		}
		setAdding( true );
		// Lock saving until the term is assigned, so the post isn't saved
		// without it.
		const lockName = `term-create-${ slug }`;
		lockPostSaving( lockName );
		try {
			let newTerm: HierarchicalTerm;
			try {
				newTerm = await addTerm( {
					name: formName,
					parent: formParent ? formParent : undefined,
				} );
			} catch ( error ) {
				createErrorNotice( ( error as Error ).message, {
					type: 'snackbar',
				} );
				return;
			}
			speak( termAddedMessage(), 'assertive' );
			setFormName( '' );
			setFormParent( '' );
			const assignedTermIds = registry
				.select( editorStore )
				.getEditedPostAttribute( taxonomy!.rest_base ) as number[];
			onUpdateTerms( [ ...assignedTermIds, newTerm.id ] );
		} finally {
			setAdding( false );
			unlockPostSaving( lockName );
		}
	};

	const labelWithFallback = (
		labelProperty: keyof Taxonomy[ 'labels' ],
		fallbackIsCategory: string,
		fallbackIsNotCategory: string
	) =>
		taxonomy?.labels?.[ labelProperty ] ??
		( slug === 'category' ? fallbackIsCategory : fallbackIsNotCategory );

	const newTermButtonLabel = labelWithFallback(
		'add_new_item',
		__( 'Add Category' ),
		__( 'Add Term' )
	);
	const newTermLabel = labelWithFallback(
		'new_item_name',
		__( 'Add Category' ),
		__( 'Add Term' )
	);
	const parentSelectLabel = labelWithFallback(
		'parent_item',
		__( 'Parent Category' ),
		__( 'Parent Term' )
	);
	const noParentOption = `— ${ parentSelectLabel } —`;
	const newTermSubmitLabel = newTermButtonLabel;
	const filterLabel = taxonomy?.labels?.search_items ?? __( 'Search Terms' );
	const groupLabel = taxonomy?.name ?? __( 'Terms' );
	const showFilter = availableTerms.length >= MIN_TERMS_COUNT_FOR_FILTER;

	return (
		<Stack direction="column" gap="lg">
			{ showFilter && ! loading && (
				<SearchControl
					label={ filterLabel }
					placeholder={ filterLabel }
					value={ filterValue }
					onChange={ setFilterValue }
				/>
			) }
			{ loading && (
				<Stack
					align="center"
					justify="center"
					style={ {
						// Match SearchControl height to prevent layout shift.
						height: '40px',
					} }
				>
					<Spinner />
				</Stack>
			) }
			<div
				className="editor-post-taxonomies__hierarchical-terms-list"
				tabIndex={ 0 }
				role="group"
				aria-label={ groupLabel }
			>
				{ shownTerms.map( ( term ) => (
					<TermRow
						key={ term.id }
						term={ term }
						selectedTerms={ selectedTerms }
						onToggle={ onToggleTerm }
					/>
				) ) }
				{ newTerms.map( ( term ) => (
					<div
						key={ `${ term.parent ?? 0 }:${ term.name }` }
						className="editor-post-taxonomies__hierarchical-terms-choice"
					>
						<WCCheckboxControl
							checked
							onChange={ () =>
								onUpdateTerms(
									terms,
									newTerms.filter(
										( newTerm ) => newTerm !== term
									)
								)
							}
							label={ term.name }
						/>
					</div>
				) ) }
			</div>
			{ ! loading && hasCreateAction && (
				<Button
					__next40pxDefaultSize
					onClick={ onToggleForm }
					className="editor-post-taxonomies__hierarchical-terms-add"
					aria-expanded={ showForm }
					variant="link"
				>
					{ newTermButtonLabel }
				</Button>
			) }
			{ showForm && (
				<form onSubmit={ onAddTerm }>
					<Stack direction="column" gap="lg">
						<InputControl
							className="editor-post-taxonomies__hierarchical-terms-input"
							label={ newTermLabel }
							value={ formName }
							onValueChange={ onChangeFormName }
							required
						/>
						{ !! availableTerms.length && (
							<TreeSelect
								label={ parentSelectLabel }
								noOptionLabel={ noParentOption }
								onChange={ onChangeFormParent }
								selectedId={ formParent }
								tree={
									availableTermsTree as unknown as ComponentProps<
										typeof TreeSelect
									>[ 'tree' ]
								}
							/>
						) }
						<Button
							__next40pxDefaultSize
							variant="secondary"
							type="submit"
							className="editor-post-taxonomies__hierarchical-terms-submit"
						>
							{ newTermSubmitLabel }
						</Button>
					</Stack>
				</form>
			) }
		</Stack>
	);
}

export default withFilters( 'editor.PostTaxonomyType' )(
	HierarchicalTermSelector
);
