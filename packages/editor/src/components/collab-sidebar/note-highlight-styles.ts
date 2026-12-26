import { useSelect } from '@wordpress/data';
import {
	store as blockEditorStore,
	useStyleOverride,
} from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { getAvatarBorderColor } from './utils/display';
import { getTextAttributeKey } from './utils/rich-text';
import { getBlockLevelClientIds } from './utils/note-anchor';
import { getNoteMarkerSelector } from './utils/dom';
import { getSuggestionNote } from '../suggestion-mode/suggestion-store';
import type { BlockAttributes, NoteId } from './utils/types';

interface HighlightThread {
	id?: NoteId | null;
	author?: number;
	meta?: Record< string, unknown >;
}

interface BlockHighlightThread extends HighlightThread {
	blockClientIds: string[];
}

// Hex alpha (~25%) for the note tint, kept low to preserve text contrast.
const TINT_ALPHA = '40';

// Fixed pixels so the rule stays distinct from link underlines at any size.
const RULE_THICKNESS = '1.5px';
const RULE_THICKNESS_EMPHASIZED = '3px';

/**
 * Returns the author's color mixed with 30% `currentColor`, which keeps every
 * palette color above 3:1 contrast on light and dark canvases.
 *
 * @param color The author's `#RRGGBB` color.
 * @return A CSS color value.
 */
function ruleColor( color: string ) {
	return `color-mix(in srgb, currentColor 30%, ${ color })`;
}

// Removes the browser's default yellow `<mark>` background from note markers.
const BASE_RESET = 'mark.wp-note{background-color:transparent;color:inherit;}';

/*
 * In forced colors mode, paints markers with the system highlight colors.
 * Restated because BASE_RESET's transparent background survives forcing.
 * Emitted last at the per-note rules' specificity so it overrides them.
 */
const FORCED_COLORS_RESET =
	'@media (forced-colors: active){mark.wp-note[data-id]{background-color:Mark;color:MarkText;text-decoration-color:MarkText;}}';

/**
 * Builds CSS that tints and underlines each inline note marker in its
 * author's color. The selected note gets a thicker underline.
 *
 * @param threads    Unresolved note threads (each with `id` and `author`).
 * @param selectedId ID of the currently selected note, if any.
 * @return A serialized CSS string targeting the in-content note markers.
 */
export function buildHighlightCss(
	threads?: HighlightThread[] | null,
	selectedId: NoteId | null = null
) {
	const rules = [ BASE_RESET ];
	for ( const thread of threads ?? [] ) {
		if ( ! thread?.id ) {
			continue;
		}
		const color = getAvatarBorderColor( thread.author ?? 0 );
		const thickness =
			selectedId && String( selectedId ) === String( thread.id )
				? RULE_THICKNESS_EMPHASIZED
				: RULE_THICKNESS;
		rules.push(
			`${ getNoteMarkerSelector( thread.id ) }{background-color:${ color }${ TINT_ALPHA };text-decoration-line:underline;text-decoration-color:${ ruleColor(
				color
			) };text-decoration-thickness:${ thickness };text-underline-offset:0.15em;}`
		);
	}
	rules.push( FORCED_COLORS_RESET );
	return rules.join( '' );
}

/**
 * Builds CSS that covers each block with a block-level note in a tinted,
 * bordered overlay in its author's color.
 *
 * Block-level is per block, see `getBlockLevelClientIds`. When a block has
 * several, the first one supplies the color. Suggestions are skipped: their
 * own markers already show what they change.
 *
 * @param threads            Unresolved note threads (each with `id`, `author` and `blockClientIds`).
 * @param getBlockAttributes Block-editor selector.
 * @param isTextBlock        Whether the block is only one rich text field, see `getTextAttributeKey`.
 * @return A serialized CSS string targeting the blocks' wrapper elements.
 */
export function buildBlockHighlightCss(
	threads: BlockHighlightThread[] | null | undefined,
	getBlockAttributes: ( clientId: string ) => BlockAttributes | null,
	isTextBlock?: ( clientId: string ) => boolean
) {
	const rules: string[] = [];
	const highlightedBlocks = new Set< string >();
	const anchors = ( threads ?? [] ).flatMap( ( thread ) =>
		thread?.id && ! getSuggestionNote( thread )?.isSuggestion
			? getBlockLevelClientIds(
					thread.id,
					thread.blockClientIds,
					getBlockAttributes,
					isTextBlock!
				).map( ( clientId ) => ( { thread, clientId } ) )
			: []
	);
	for ( const { thread, clientId } of anchors ) {
		if ( highlightedBlocks.has( clientId ) ) {
			continue;
		}
		highlightedBlocks.add( clientId );
		const color = getAvatarBorderColor( thread.author ?? 0 );
		const blockSel = `[data-block="${ clientId }"]`;
		// Multi-selected blocks use `::after` for the selection overlay.
		const overlaySel = `${ blockSel }:not(.is-multi-selected)::after`;
		/*
		 * Uses `border`, not `outline`, because the editor's focus styles set
		 * `outline` and `box-shadow` on this same `::after`.
		 *
		 * Forced colors: a dashed outline replaces the tint, and the border is
		 * dropped so it is not mistaken for the selected-block outline.
		 */
		rules.push(
			`${ overlaySel }{content:"";position:absolute;inset:0;pointer-events:none;background-color:${ color }${ TINT_ALPHA };border:${ RULE_THICKNESS } solid ${ ruleColor(
				color
			) };}` +
				`@media (forced-colors: active){${ blockSel }{outline:${ RULE_THICKNESS } dashed;outline-offset:2px;}${ overlaySel }{border:none;}}`
		);
	}
	return rules.join( '' );
}

/**
 * Highlights noted content in the editor canvas with each author's color.
 *
 * Styles are injected with `useStyleOverride` so they reach the iframed canvas.
 *
 * @param props
 * @param props.threads      Unresolved note threads.
 * @param [props.selectedId] ID of the currently selected note.
 * @param [props.isHidden]   Whether the notes are hidden.
 * @return Renders nothing; styles are applied via `useStyleOverride`.
 */
export function NoteHighlightStyles( {
	threads,
	selectedId,
	isHidden,
}: {
	threads: BlockHighlightThread[];
	selectedId?: NoteId | null;
	isHidden?: boolean;
} ) {
	const currentUserId = useSelect(
		( select ) => select( coreStore ).getCurrentUser()?.id,
		[]
	);
	/*
	 * Derived in `useSelect` so attribute edits update which notes are
	 * block-level. Returning a string avoids re-renders when nothing changed.
	 */
	const blockCss = useSelect(
		( select ) => {
			if ( isHidden ) {
				return '';
			}
			const { getBlockAttributes, getBlockCount, getBlockName } =
				select( blockEditorStore );
			return buildBlockHighlightCss(
				threads,
				getBlockAttributes,
				( clientId ) =>
					!! getTextAttributeKey(
						clientId,
						getBlockName,
						getBlockCount
					)
			);
		},
		[ threads, isHidden ]
	);
	// Tints the unsent draft marker in the current user's color.
	const markerCss = buildHighlightCss(
		[ ...threads, { id: 'new', author: currentUserId } ],
		selectedId
	);
	useStyleOverride( {
		id: 'core-note-highlights',
		css: isHidden ? BASE_RESET : markerCss + blockCss,
	} );
	return null;
}
