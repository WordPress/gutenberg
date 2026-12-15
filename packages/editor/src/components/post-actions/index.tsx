import { useRegistry, useSelect } from '@wordpress/data';
import { useState, useMemo } from '@wordpress/element';
import { __, sprintf, _x } from '@wordpress/i18n';
import { Button as WCButton, Modal } from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { kebabCase } from '@wordpress/kebab-case';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { usePostActions } from './actions';
import type { OnActionPerformed } from './types';

type ActionItem = ReturnType< typeof usePostActions >[ number ];
type ModalActionItem = Extract< ActionItem, { RenderModal: unknown } >;

/**
 * An item of the host's own in the actions menu, after the post's actions.
 */
export interface PostActionsExtraItem {
	label: string;
	onClick: () => void;
}

export default function PostActions< Item = any >( {
	postType,
	postId,
	onActionPerformed,
	extraItems = [],
}: {
	postType?: string;
	postId?: string | number;
	onActionPerformed?: OnActionPerformed< Item >;
	/**
	 * Items of the host's own, after the post's actions. Each opens a dialog.
	 */
	extraItems?: PostActionsExtraItem[];
} ) {
	const [ activeModalAction, setActiveModalAction ] =
		useState< ModalActionItem | null >( null );

	const { item, permissions } = useSelect(
		( select ) => {
			const { getEditedEntityRecord, getEntityRecordPermissions } =
				unlock( select( coreStore ) );
			return {
				item: getEditedEntityRecord( 'postType', postType!, postId! ),
				permissions: getEntityRecordPermissions(
					'postType',
					postType!,
					postId!
				),
			};
		},
		[ postId, postType ]
	);
	const itemWithPermissions = useMemo( () => {
		return {
			...item,
			permissions,
		};
	}, [ item, permissions ] );
	const allActions = usePostActions( {
		postType: postType!,
		onActionPerformed,
	} );

	const actions = useMemo( () => {
		return allActions.filter( ( action ) => {
			return (
				! action.isEligible || action.isEligible( itemWithPermissions )
			);
		} );
	}, [ allActions, itemWithPermissions ] );

	return (
		<>
			<Menu.Root>
				<Menu.Trigger
					disabled={ ! actions.length && ! extraItems.length }
					render={
						<WCButton
							size="small"
							icon={ moreVertical }
							label={ __( 'Actions' ) }
							accessibleWhenDisabled
							className="editor-all-actions-button"
						/>
					}
				/>
				<Menu.Popup
					positioner={ <Menu.Positioner side="bottom" align="end" /> }
				>
					{ !! actions.length && (
						<ActionsDropdownMenuGroup
							actions={ actions }
							items={ [ itemWithPermissions ] }
							setActiveModalAction={ setActiveModalAction }
						/>
					) }
					{ !! actions.length && !! extraItems.length && (
						<Menu.Separator />
					) }
					{ !! extraItems.length && (
						<Menu.Group>
							{ extraItems.map( ( { label, onClick } ) => (
								<Menu.Item
									key={ label }
									onClick={ onClick }
									aria-haspopup="dialog"
								>
									<Menu.ItemLabel>{ label }</Menu.ItemLabel>
								</Menu.Item>
							) ) }
						</Menu.Group>
					) }
				</Menu.Popup>
			</Menu.Root>
			{ !! activeModalAction && (
				<ActionModal
					action={ activeModalAction }
					items={ [ itemWithPermissions ] }
					closeModal={ () => setActiveModalAction( null ) }
				/>
			) }
		</>
	);
}

// From now on all the functions on this file are copied as from the dataviews packages,
// The editor packages should not be using the dataviews packages directly,
// and the dataviews package should not be using the editor packages directly,
// so duplicating the code here seems like the least bad option.
// Keep menu label formatting in sync with DataViews' getActionLabel.

function DropdownMenuItemTrigger( {
	action,
	onClick,
	items,
}: {
	action: ActionItem;
	onClick: () => void;
	items: unknown[];
} ) {
	const label =
		typeof action.label === 'string' ? action.label : action.label( items );
	const menuLabel =
		'RenderModal' in action &&
		! /(?:\s*(?:[…⋯]|[.。．]{3,}(?![.。．])))+\s*$/u.test( label )
			? sprintf(
					/* translators: %s: Action label. Use the ellipsis and spacing appropriate for your language. */
					_x( '%s…', 'menu item requiring further input' ),
					label
				)
			: label;
	return (
		<Menu.Item
			onClick={ onClick }
			aria-haspopup={ 'RenderModal' in action ? 'dialog' : undefined }
		>
			<Menu.ItemLabel>{ menuLabel }</Menu.ItemLabel>
		</Menu.Item>
	);
}

export function ActionModal( {
	action,
	items,
	closeModal,
}: {
	action: ModalActionItem;
	items: unknown[];
	closeModal?: () => void;
} ) {
	const label =
		typeof action.label === 'string' ? action.label : action.label( items );
	const modalHeader =
		typeof action.modalHeader === 'function'
			? action.modalHeader( items )
			: action.modalHeader;
	return (
		<Modal
			title={ modalHeader || label }
			__experimentalHideHeader={ !! action.hideModalHeader }
			onRequestClose={ closeModal ?? ( () => {} ) }
			focusOnMount="firstContentElement"
			size="medium"
			overlayClassName={ `editor-action-modal editor-action-modal__${ kebabCase(
				action.id
			) }` }
		>
			<action.RenderModal items={ items } closeModal={ closeModal } />
		</Modal>
	);
}

function ActionsDropdownMenuGroup( {
	actions,
	items,
	setActiveModalAction,
}: {
	actions: ActionItem[];
	items: unknown[];
	setActiveModalAction: ( action: ModalActionItem ) => void;
} ) {
	const registry = useRegistry();
	return (
		<Menu.Group>
			{ actions.map( ( action ) => {
				return (
					<DropdownMenuItemTrigger
						key={ action.id }
						action={ action }
						onClick={ () => {
							if ( 'RenderModal' in action ) {
								setActiveModalAction( action );
								return;
							}
							action.callback( items, { registry } );
						} }
						items={ items }
					/>
				);
			} ) }
		</Menu.Group>
	);
}
