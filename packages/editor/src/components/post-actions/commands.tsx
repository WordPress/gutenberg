import { useRegistry, useSelect } from '@wordpress/data';
import { useState, useMemo, useRef, useEffect } from '@wordpress/element';
import { useCommandLoader, useCommands } from '@wordpress/commands';
import type { CommandConfig, CommandLoaderHook } from '@wordpress/commands';
import { _x, __, sprintf } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import {
	chevronUpDown,
	copy,
	external,
	home,
	pencil,
	postList,
} from '@wordpress/icons';
import { store as editorStore } from '../../store';
import { PATTERN_POST_TYPE } from '../../store/constants';
import {
	ActionModal,
	getActionMenuLabel,
	useEligiblePostActions,
	type ModalActionItem,
} from './index';
import type { OnActionPerformed } from './types';

/**
 * The command palette context whose commands are the current post's actions.
 * The document bar opens the palette in it.
 */
export const POST_ACTIONS_COMMAND_CONTEXT = 'entity-actions';

/**
 * The context of the palette while a post is edited and no block is selected.
 */
const ENTITY_EDIT_COMMAND_CONTEXT = 'entity-edit';

/**
 * Actions the palette suggests while the post is edited and no block is
 * selected. The others, such as Trash, are found by searching.
 */
const SUGGESTED_ACTION_IDS = [ 'view-post', 'rename-post', 'duplicate-post' ];

/**
 * Icons for the core actions that have none of their own, which the actions
 * menu does not need but the palette, where commands have icons, does.
 */
const FALLBACK_ICONS: Record< string, CommandConfig[ 'icon' ] > = {
	'view-post': external,
	'duplicate-post': copy,
	'duplicate-pattern': copy,
	'duplicate-template-part': copy,
	'rename-post': pencil,
	'order-pages': chevronUpDown,
	'set-as-homepage': home,
	'set-as-posts-page': postList,
};

/**
 * Returns whether an action already has a command of its own, so that search
 * does not list it twice.
 *
 * @param actionId Action id.
 * @param postType Post type.
 *
 * @return Whether the action has a command of its own.
 */
function hasOwnCommand( actionId: string, postType?: string ) {
	// "Reset template" and "Reset template part" are commands of their own.
	if ( actionId === 'reset-post' ) {
		return true;
	}
	// So are "Rename pattern" and "Duplicate pattern".
	return (
		postType === PATTERN_POST_TYPE &&
		[ 'rename-post', 'duplicate-pattern' ].includes( actionId )
	);
}

/**
 * Returns a post's title as text.
 *
 * @param item       The post.
 * @param item.title Its title.
 *
 * @return The title.
 */
function getItemTitle( item: { title?: unknown } ) {
	const title =
		typeof item.title === 'string'
			? item.title
			: ( item.title as { rendered?: string } | undefined )?.rendered;
	return title ? decodeEntities( stripHTML( title ) ) : __( 'No title' );
}

/**
 * Registers the current post's actions, the ones its menu in the inspector
 * shows, as commands, and shows the dialog of the one that asks for further
 * input.
 *
 * Each action is a command twice over:
 * - In the post actions context, with the label of the menu, for the palette
 *   the document bar opens. These are suggestions only and leave search to
 *   the others.
 * - With the post's title in the label, for search anywhere. A few of them are
 *   also suggested while the post is edited and no block is selected.
 *
 * Both share a name, so that Recent shows the one with the title, whichever
 * was run.
 *
 * @param props                   Props.
 * @param props.onActionPerformed Called when an action is performed.
 */
export default function PostActionsCommands( {
	onActionPerformed,
}: {
	onActionPerformed?: OnActionPerformed;
} ) {
	const { postType, postId, isPreviewMode } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId, getEditorSettings } =
			select( editorStore );
		return {
			postType: getCurrentPostType() ?? undefined,
			postId: getCurrentPostId() ?? undefined,
			isPreviewMode: !! getEditorSettings().isPreviewMode,
		};
	}, [] );
	const registry = useRegistry();
	const [ activeModalAction, setActiveModalAction ] =
		useState< ModalActionItem | null >( null );
	const { item, actions } = useEligiblePostActions( {
		postType,
		postId,
		onActionPerformed,
	} );

	// The edited post, and so the list of its actions, changes as it is typed
	// in. The callbacks read both when run, so the commands are registered
	// again only when an action or its label changes.
	const latestRef = useRef( { item, actions } );
	useEffect( () => {
		latestRef.current = { item, actions };
	}, [ item, actions ] );
	const title = getItemTitle( item );

	// An action's own icon, or one of the fallbacks. The list is kept while
	// the icons in it stay the same, so the commands are not registered again.
	const icons = actions.map(
		( action ) =>
			( action.icon as CommandConfig[ 'icon' ] ) ??
			FALLBACK_ICONS[ action.id ]
	);
	const [ stableIcons, setStableIcons ] = useState( icons );
	if (
		icons.length !== stableIcons.length ||
		icons.some( ( icon, index ) => icon !== stableIcons[ index ] )
	) {
		setStableIcons( icons );
	}
	const entries = JSON.stringify(
		isPreviewMode
			? []
			: actions.map( ( action ) => [
					action.id,
					getActionMenuLabel( action, [ item ] ),
					typeof action.label === 'string'
						? action.label
						: action.label( [ item ] ),
				] )
	);

	const { scopedCommands, searchableCommands } = useMemo( () => {
		const run =
			( id: string ): CommandConfig[ 'callback' ] =>
			( { close } ) => {
				close();
				const action = latestRef.current.actions.find(
					( { id: actionId } ) => actionId === id
				);
				if ( ! action ) {
					return;
				}
				if ( 'RenderModal' in action ) {
					setActiveModalAction( action );
					return;
				}
				action.callback( [ latestRef.current.item ], { registry } );
			};
		const parsed = JSON.parse( entries ) as [ string, string, string ][];
		return {
			scopedCommands: parsed.map(
				( [ id, menuLabel ], index ): CommandConfig => ( {
					name: `core/editor/post-action/${ id }`,
					label: menuLabel,
					icon: stableIcons[ index ],
					category: 'action',
					callback: run( id ),
				} )
			),
			searchableCommands: parsed
				.map( ( entry, index ) => ( {
					entry,
					icon: stableIcons[ index ],
				} ) )
				.filter(
					( { entry: [ id ] } ) => ! hasOwnCommand( id, postType )
				)
				.map( ( { entry: [ id, , label ], icon } ): CommandConfig => ( {
					name: `core/editor/post-action/${ id }`,
					label: sprintf(
						/* translators: 1: Action label, such as "Rename". 2: Post title. */
						_x( '%1$s: %2$s', 'post action command' ),
						label,
						title
					),
					context: SUGGESTED_ACTION_IDS.includes( id )
						? ENTITY_EDIT_COMMAND_CONTEXT
						: undefined,
					category: 'action',
					icon,
					callback: run( id ),
				} ) ),
		};
	}, [ entries, stableIcons, title, postType, registry ] );

	useCommands( searchableCommands );

	const scopedLoader = useMemo(
		(): CommandLoaderHook =>
			( { search } ) => ( {
				isLoading: false,
				commands: search ? [] : scopedCommands,
			} ),
		[ scopedCommands ]
	);
	useCommandLoader( {
		name: 'core/editor/post-actions',
		hook: scopedLoader,
		context: POST_ACTIONS_COMMAND_CONTEXT,
	} );

	if ( ! activeModalAction ) {
		return null;
	}

	return (
		<ActionModal
			action={ activeModalAction }
			items={ [ item ] }
			closeModal={ () => setActiveModalAction( null ) }
		/>
	);
}
