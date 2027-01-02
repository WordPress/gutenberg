import { useRegistry, useSelect } from '@wordpress/data';
import { useState, useMemo, useRef, useEffect } from '@wordpress/element';
import { useCommandLoader, useCommands } from '@wordpress/commands';
import type { CommandConfig, CommandLoaderHook } from '@wordpress/commands';
import { __, sprintf } from '@wordpress/i18n';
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
 * Returns the search label of a core action whose own label is a bare verb,
 * such as "Duplicate", with the post type's name added. On its own the verb
 * could just as well mean the selected block, which has a "Duplicate" command
 * too. The other actions, such as "Set as homepage", already say what they
 * act on and keep their own label.
 *
 * @param actionId Action id.
 * @param typeName The post type's name, such as "page".
 *
 * @return The label, or undefined to keep the action's own.
 */
function getSearchLabel( actionId: string, typeName: string ) {
	switch ( actionId ) {
		case 'view-post':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'View %s' ), typeName );
		case 'duplicate-post':
		case 'duplicate-pattern':
		case 'duplicate-template-part':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'Duplicate %s' ), typeName );
		case 'rename-post':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'Rename %s' ), typeName );
		case 'order-pages':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'Order %s' ), typeName );
		case 'move-to-trash':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'Trash %s' ), typeName );
		case 'delete-post':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'Delete %s' ), typeName );
		case 'restore':
			/* translators: %s: Post type name, such as "page". */
			return sprintf( __( 'Restore %s' ), typeName );
	}
	return undefined;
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
 * - With the post type's name in the label where the menu's is a bare verb,
 *   such as "Duplicate page", for search. A few of them are also suggested
 *   while the post is edited and no block is selected.
 *
 * Both share a name, so that Recent shows the searchable one, whichever was
 * run.
 *
 * Nothing is registered or fetched while the editor is in preview mode, such
 * as the site editor's view mode, where the post's actions menu is not shown
 * either.
 *
 * @param props                   Props.
 * @param props.onActionPerformed Called when an action is performed.
 */
export default function PostActionsCommands( {
	onActionPerformed,
}: {
	onActionPerformed?: OnActionPerformed;
} ) {
	const isPreviewMode = useSelect(
		( select ) =>
			!! select( editorStore ).getEditorSettings().isPreviewMode,
		[]
	);
	if ( isPreviewMode ) {
		return null;
	}
	return <PostActionsCommandsList onActionPerformed={ onActionPerformed } />;
}

/**
 * Registers the post's actions as commands, as `PostActionsCommands`
 * describes, outside preview mode.
 *
 * @param props                   Props.
 * @param props.onActionPerformed Called when an action is performed.
 */
function PostActionsCommandsList( {
	onActionPerformed,
}: {
	onActionPerformed?: OnActionPerformed;
} ) {
	const { postType, postId, typeName } = useSelect( ( select ) => {
		const { getCurrentPostType, getCurrentPostId, getPostTypeLabel } =
			select( editorStore );
		return {
			postType: getCurrentPostType() ?? undefined,
			postId: getCurrentPostId() ?? undefined,
			// Lowercased to read as "Duplicate page", as the template
			// creation menu does with these names.
			typeName: getPostTypeLabel()?.toLowerCase(),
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
		actions.map( ( action ) => [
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
					label:
						( typeName && getSearchLabel( id, typeName ) ) || label,
					context: SUGGESTED_ACTION_IDS.includes( id )
						? ENTITY_EDIT_COMMAND_CONTEXT
						: undefined,
					category: 'action',
					icon,
					callback: run( id ),
				} ) ),
		};
	}, [ entries, stableIcons, typeName, postType, registry ] );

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
		// With nothing in the context, as for an unmodified theme template,
		// the document bar opens the ordinary palette instead of an empty one.
		disabled: ! scopedCommands.length,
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
