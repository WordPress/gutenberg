/**
 * The Document tab's Revisions view: the document's saved versions, newest
 * first, as a timeline. Picking one previews it in the canvas, where the
 * toolbar offers to restore it; "Current version" goes back to editing.
 */
import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { DataViewsPicker, filterSortAndPaginate } from '@wordpress/dataviews';
import type { Field, View } from '@wordpress/dataviews';
import { useCallback, useMemo, useState } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import { seen } from '@wordpress/icons';
import {
	Badge,
	// The layout is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
	Stack,
	Text,
} from '@wordpress/ui';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import {
	getDisplayDate,
	isAutosaveRevision,
	RevisionBadges,
} from '../post-revisions-timeline';
import authorField from '../post-revisions-timeline/author-field';

const CURRENT_ID = 'current';
const PAGE_SIZE = 20;
const EMPTY_ARRAY: RevisionItem[] = [];
const defaultLayouts = { pickerActivity: true as const };
const baseView = {
	type: 'pickerActivity',
	titleField: 'date',
	fields: [ 'author' ],
	layout: { density: 'compact' },
	page: 1,
	perPage: PAGE_SIZE,
} as unknown as View;

type RevisionItem = Record< string, any >;

/**
 * Whether the document has saved versions to list.
 *
 * @return Whether it has any revisions.
 */
export function useHasRevisions() {
	return useSelect(
		( select ) => select( editorStore ).getCurrentPostRevisionsCount() > 0,
		[]
	);
}

/**
 * The panel's "Show changes" toggle, which highlights what a previewed
 * revision changed.
 */
export function RevisionsPanelActions() {
	const showDiff = useSelect(
		( select ) => unlock( select( editorStore ) ).isShowingRevisionDiff(),
		[]
	);
	const { setShowRevisionDiff } = unlock( useDispatch( editorStore ) );
	return (
		<IconButton
			icon={ seen }
			label={ _x( 'Show changes', 'revisions' ) }
			size="compact"
			variant="minimal"
			tone="neutral"
			aria-pressed={ showDiff }
			onClick={ () => setShowRevisionDiff( ! showDiff ) }
		/>
	);
}

export default function RevisionsPanel() {
	const [ view, setView ] = useState< View >( baseView );
	const { revisions, revisionKey, currentRevisionId, author, isDirty } =
		useSelect( ( select ) => {
			const editor = unlock( select( editorStore ) );
			const postType = editor.getCurrentPostType() as string;
			return {
				// The newest page the canvas reads from, so a pick is cached.
				revisions: editor.getPageRevisions( 1 ) as
					RevisionItem[] | null,
				revisionKey:
					select( coreStore ).getEntityConfig( 'postType', postType )
						?.revisionKey || 'id',
				currentRevisionId: editor.getCurrentRevisionId() as
					number | null,
				author: editor.getEditedPostAttribute( 'author' ),
				isDirty: editor.isEditedPostDirty(),
			};
		}, [] );
	const { setCurrentRevisionId } = unlock( useDispatch( editorStore ) );

	// The version being edited heads the list, as the way back to it.
	const data = useMemo(
		() =>
			revisions
				? [
						{
							[ revisionKey ]: CURRENT_ID,
							author,
							isCurrent: true,
						},
						...revisions,
					]
				: EMPTY_ARRAY,
		[ revisions, revisionKey, author ]
	);

	const fields = useMemo< Field< RevisionItem >[] >(
		() => [
			{
				id: 'date',
				label: __( 'Date' ),
				getValue: ( { item } ) => {
					if ( item.isCurrent ) {
						return __( 'Current version' );
					}
					const date = getDisplayDate( item.date );
					return isAutosaveRevision( item )
						? sprintf(
								/* translators: 1: revision date, 2: revision type. */
								__( '%1$s, %2$s' ),
								date,
								__( 'Autosave' )
							)
						: date;
				},
				render: ( { item } ) =>
					item.isCurrent ? (
						<Stack direction="row" align="center" gap="sm">
							<Text variant="heading-sm">
								{ __( 'Current version' ) }
							</Text>
							{ isDirty && (
								<Badge intent="none">
									{ __( 'Unsaved changes' ) }
								</Badge>
							) }
						</Stack>
					) : (
						<Stack direction="row" align="center" gap="sm">
							<Text
								variant="heading-sm"
								render={ <time dateTime={ item.date } /> }
							>
								{ getDisplayDate( item.date ) }
							</Text>
							<RevisionBadges item={ item } />
						</Stack>
					),
				enableSorting: false,
				enableHiding: false,
			},
			authorField as unknown as Field< RevisionItem >,
		],
		[ isDirty ]
	);

	const { data: shown, paginationInfo } = useMemo(
		() => filterSortAndPaginate( data, view, fields ),
		[ data, view, fields ]
	);

	const selection = useMemo(
		() => [ currentRevisionId ? String( currentRevisionId ) : CURRENT_ID ],
		[ currentRevisionId ]
	);

	const onChangeSelection = useCallback(
		( next: string[] ) => {
			// One version is always picked; clicking it again changes nothing.
			const id = next[ next.length - 1 ];
			if ( ! id ) {
				return;
			}
			setCurrentRevisionId( id === CURRENT_ID ? null : Number( id ) );
		},
		[ setCurrentRevisionId ]
	);

	const getItemId = useCallback(
		( item: RevisionItem ) => String( item[ revisionKey ] ),
		[ revisionKey ]
	);

	return (
		<div className="editor-revisions-panel">
			<DataViewsPicker
				view={ view }
				onChangeView={ setView }
				fields={ fields }
				data={ shown }
				isLoading={ ! revisions }
				paginationInfo={ paginationInfo }
				defaultLayouts={ defaultLayouts }
				getItemId={ getItemId }
				selection={ selection }
				onChangeSelection={ onChangeSelection }
			>
				<DataViewsPicker.Layout />
				<DataViewsPicker.Footer />
			</DataViewsPicker>
		</div>
	);
}
