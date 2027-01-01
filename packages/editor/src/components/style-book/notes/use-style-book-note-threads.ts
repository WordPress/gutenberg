import { useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import {
	useEntityRecords,
	store as coreStore,
	type Comment,
} from '@wordpress/core-data';
import {
	materializeNoteThreads,
	partitionNoteThreadsByStatus,
} from '../../collab-sidebar/utils/threads';
import { countThreadsByAnchor, groupThreadsByAnchor } from './anchors';
import type { StyleBookNoteGroup } from './anchors';
import type { ThreadRecord } from '../../collab-sidebar/hooks';

/*
 * A fresh `{}` default would give `labels` a new identity on every call, which
 * defeats the memo below - and with it the memoized `Examples` tree, which
 * re-renders every block preview in the Style Book.
 */
const EMPTY_LABELS: Record< string, string > = {};

type UseStyleBookNoteThreadsOptions = {
	enabled?: boolean;
	labels?: Record< string, string >;
};

type UseStyleBookNoteThreadsResult = {
	groups: StyleBookNoteGroup[];
	counts: Record< string, number >;
};

const NO_NOTES: UseStyleBookNoteThreadsResult = { groups: [], counts: {} };

/**
 * Loads the Style Book notes for the active theme and arranges them by the
 * example each was left on.
 *
 * Notes live on the user `wp_global_styles` post, so there is one set per
 * theme. The id is the one the Styles screens already resolve, which means no
 * extra request for it; the comment query is the single request this adds, and
 * it is skipped entirely until that id is known.
 *
 * @param options
 * @param options.enabled Whether to fetch at all.
 * @param options.labels  Example name to display title.
 * @return Grouped threads and per-example counts.
 */
export function useStyleBookNoteThreads( {
	enabled = true,
	labels = EMPTY_LABELS,
}: UseStyleBookNoteThreadsOptions = {} ): UseStyleBookNoteThreadsResult {
	const globalStylesId = useSelect(
		( select ) =>
			select( coreStore ).__experimentalGetCurrentGlobalStylesId(),
		[]
	);

	const { records } = useEntityRecords< Comment< 'edit' > >(
		'root',
		'comment',
		{
			post: globalStylesId,
			type: 'note',
			status: 'all',
			per_page: -1,
		},
		{ enabled: enabled && !! globalStylesId }
	);

	return useMemo( () => {
		if ( ! records?.length ) {
			return NO_NOTES;
		}

		const { rootThreads } = materializeNoteThreads(
			records,
			// Style Book notes anchor to an example, never to a block.
			( item ): ThreadRecord => ( {
				...item,
				reply: [],
				blockClientIds: [],
				blockClientId: null,
			} )
		);

		/*
		 * Unresolved threads sort ahead of resolved ones within each example,
		 * matching the post editor, where resolved notes collect at the bottom
		 * of the list. Grouping happens after the sort so each group inherits
		 * the ordering rather than repeating it.
		 */
		const { unresolved, resolved } =
			partitionNoteThreadsByStatus( rootThreads );
		const ordered = [ ...unresolved, ...resolved ];

		return {
			groups: groupThreadsByAnchor( ordered, labels ),
			// Resolved notes need no attention, matching the post editor's
			// block indicators, which count unresolved notes only.
			counts: countThreadsByAnchor( unresolved ),
		};
	}, [ records, labels ] );
}
