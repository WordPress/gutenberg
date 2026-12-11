import { useDebouncedInput } from '@wordpress/compose';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { useMemo, useRef, useState } from '@wordpress/element';
import { __, isRTL } from '@wordpress/i18n';
import { plus, search as searchIcon } from '@wordpress/icons';
import { useNavigate } from '@wordpress/route';
import {
	Autocomplete,
	Icon,
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Input,
	InputLayout,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Popover,
	VisuallyHidden,
} from '@wordpress/ui';
import { store as bootStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { useRail } from '../rail';
import { tooltipPositioner } from './items';
import { getDocumentKey, titleOf } from './recent-documents';
import type { DocumentRecord, RecentDocument } from './recent-documents';
import styles from './style.module.scss';

type Rail = NonNullable< ReturnType< typeof useRail > >;

interface Choice {
	key: string;
	postType: string;
	id: string | number;
	title: string;
	/**
	 * The path the document is edited at.
	 */
	to: string;
}

interface ChoiceGroup {
	postType: string;
	label: string;
	items: Choice[];
}

/**
 * How many documents of each kind are offered at a time. Searching reaches
 * the rest.
 */
const MAX_CHOICES = 10;

/**
 * Templates and template parts can't be searched or limited by their
 * endpoint, so they are read whole, as the rail reads them, and searched
 * here.
 */
const TEMPLATE_QUERY = { per_page: -1 };

/**
 * The kinds of document the site editor edits, in the order they are
 * offered.
 */
function getGroups(): { postType: string; label: string }[] {
	return [
		{ postType: 'page', label: __( 'Pages' ) },
		{ postType: 'post', label: __( 'Posts' ) },
		{ postType: 'wp_template', label: __( 'Templates' ) },
		{ postType: 'wp_template_part', label: __( 'Template parts' ) },
		{ postType: 'wp_block', label: __( 'Patterns' ) },
		{ postType: 'wp_navigation', label: __( 'Navigation' ) },
	];
}

function isTemplateType( postType: string ) {
	return postType === 'wp_template' || postType === 'wp_template_part';
}

/**
 * The site's documents that match a search, by kind: the most recently
 * modified of each when nothing is searched for.
 *
 * @param search What is searched for.
 * @return The documents, and whether they are still being read.
 */
function useChoices( search: string ) {
	const groups = useMemo( getGroups, [] );
	const query = useMemo(
		() => ( {
			per_page: MAX_CHOICES,
			order: 'desc',
			status: [ 'publish', 'future', 'draft', 'pending', 'private' ],
			_fields: 'id,type,title',
			...( search
				? {
						search,
						// Only titles are shown, so only titles are searched.
						search_columns: [ 'post_title' ],
						orderby: 'relevance',
					}
				: { orderby: 'modified' } ),
		} ),
		[ search ]
	);

	// Each list is one the store hands back unchanged until its data
	// changes, so what is built from them is only rebuilt when it has to be.
	const records = useSelect(
		( select ) => {
			const { getEntityRecords } = select( coreStore );
			const lists: Record< string, unknown > = {};
			groups.forEach( ( { postType } ) => {
				lists[ postType ] = getEntityRecords(
					'postType',
					postType,
					isTemplateType( postType ) ? TEMPLATE_QUERY : query
				);
			} );
			return lists;
		},
		[ groups, query ]
	);
	const isLoading = useSelect(
		( select ) =>
			groups.some(
				( { postType } ) =>
					! select( coreStore ).hasFinishedResolution(
						'getEntityRecords',
						[
							'postType',
							postType,
							isTemplateType( postType ) ? TEMPLATE_QUERY : query,
						]
					)
			),
		[ groups, query ]
	);

	// Links are registered once, before the page renders.
	const { getEntityLink } = useSelect( bootStore );

	const choices = useMemo( () => {
		const needle = search.toLocaleLowerCase();
		const result: ChoiceGroup[] = [];
		groups.forEach( ( { postType, label } ) => {
			const list = records[ postType ];
			if ( ! Array.isArray( list ) ) {
				return;
			}
			const items: Choice[] = [];
			list.forEach( ( record: DocumentRecord | undefined ) => {
				const id = record?.id;
				if (
					! record ||
					( typeof id !== 'string' && typeof id !== 'number' )
				) {
					return;
				}
				const to = getEntityLink( postType, id );
				const title = titleOf( record );
				if (
					! to ||
					( isTemplateType( postType ) &&
						! title.toLocaleLowerCase().includes( needle ) )
				) {
					return;
				}
				items.push( {
					key: getDocumentKey( { postType, id } ),
					postType,
					id,
					title,
					to,
				} );
			} );
			if ( items.length ) {
				result.push( { postType, label, items } );
			}
		} );
		return result;
	}, [ groups, search, getEntityLink, records ] );

	return { choices, isLoading };
}

/**
 * A search field over the site's documents, and the ones it finds.
 *
 * @param props        Component props.
 * @param props.onPick Called with the document that was chosen.
 */
function DocumentPicker( { onPick }: { onPick: ( choice: Choice ) => void } ) {
	const [ search, setSearch, debouncedSearch ] = useDebouncedInput( '' );
	const { choices, isLoading } = useChoices( debouncedSearch.trim() );
	// The documents arrive after the search is typed, with none of them
	// highlighted, so Enter then opens the first one.
	const hasHighlightRef = useRef( false );
	const firstChoice = choices[ 0 ]?.items[ 0 ];

	return (
		<Autocomplete.Root
			items={ choices }
			// The documents are already the ones that match.
			filter={ null }
			inline
			open
			autoHighlight
			value={ search }
			onValueChange={ setSearch }
			itemToStringValue={ ( choice: Choice ) => choice.title }
			onItemHighlighted={ ( choice: Choice | undefined ) => {
				hasHighlightRef.current = !! choice;
			} }
		>
			<Autocomplete.Input
				aria-label={ __( 'Search documents' ) }
				placeholder={ __( 'Search' ) }
				onKeyDown={ ( event ) => {
					if (
						event.key === 'Enter' &&
						! hasHighlightRef.current &&
						firstChoice
					) {
						event.preventDefault();
						onPick( firstChoice );
					}
				} }
				render={
					<Input
						prefix={
							<InputLayout.Slot padding="minimal">
								<Icon icon={ searchIcon } />
							</InputLayout.Slot>
						}
					/>
				}
			/>
			<div className={ styles[ 'document-picker-results' ] }>
				<Autocomplete.Status>
					{ isLoading && ! choices.length && (
						<Autocomplete.LoadingIndicator />
					) }
				</Autocomplete.Status>
				<Autocomplete.Empty>
					{ isLoading ? null : __( 'No documents found.' ) }
				</Autocomplete.Empty>
				<Autocomplete.List aria-label={ __( 'Documents' ) }>
					<Autocomplete.ListBody
						className={ styles[ 'document-picker-list' ] }
					>
						<Autocomplete.Collection>
							{ ( group: ChoiceGroup ) => (
								<Autocomplete.Group
									key={ group.postType }
									items={ group.items }
								>
									<Autocomplete.GroupLabel>
										{ group.label }
									</Autocomplete.GroupLabel>
									<Autocomplete.Collection>
										{ ( choice: Choice ) => (
											<Autocomplete.Item
												key={ choice.key }
												value={ choice }
												onClick={ () =>
													onPick( choice )
												}
											>
												<Autocomplete.ItemLabel>
													{ choice.title }
												</Autocomplete.ItemLabel>
											</Autocomplete.Item>
										) }
									</Autocomplete.Collection>
								</Autocomplete.Group>
							) }
						</Autocomplete.Collection>
					</Autocomplete.ListBody>
				</Autocomplete.List>
			</div>
		</Autocomplete.Root>
	);
}

/**
 * The button after the rail's documents that opens another one: any page,
 * post, template, template part, pattern or menu on the site, found by
 * searching. The one that is chosen opens for editing, and joins the rail's
 * documents if it isn't among them.
 *
 * @param props           Component props.
 * @param props.rail      The rail.
 * @param props.documents The documents the rail lists.
 */
export default function OpenDocument( {
	rail,
	documents,
}: {
	rail: Rail;
	documents: RecentDocument[];
} ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const navigate = useNavigate();
	const { listDocumentFirst } = unlock( useDispatch( bootStore ) );

	const onPick = ( { key, postType, id, to }: Choice ) => {
		setIsOpen( false );
		if ( ! documents.some( ( document ) => document.key === key ) ) {
			listDocumentFirst( { postType, id } );
		}
		// A section that is open closes, so the document is edited.
		if ( rail.openViewId ) {
			rail.onChangeView( null );
		}
		navigate( { to } );
	};

	return (
		<Popover.Root open={ isOpen } onOpenChange={ setIsOpen }>
			<Popover.Trigger
				render={
					<IconButton
						icon={ plus }
						label={ __( 'Open a document' ) }
						size="compact"
						variant="minimal"
						tone="neutral"
						positioner={ tooltipPositioner }
					/>
				}
			/>
			<Popover.Popup
				className={ styles[ 'document-picker' ] }
				positioner={
					<Popover.Positioner
						side={ isRTL() ? 'left' : 'right' }
						align="start"
					/>
				}
			>
				<VisuallyHidden render={ <Popover.Title /> }>
					{ __( 'Open a document' ) }
				</VisuallyHidden>
				<DocumentPicker onPick={ onPick } />
			</Popover.Popup>
		</Popover.Root>
	);
}
