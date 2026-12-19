import { Button as WCButton } from '@wordpress/components';
import { InputControl, Stack } from '@wordpress/ui';
import { useEntityId, useEntityProp } from '@wordpress/core-data';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { ReactNode } from 'react';
import RenameNavigationMenuModal from './rename-navigation-menu-modal';
import type { NavigationMenuRecord } from '../types';

export interface NavigationMenuDetailsControlProps {
	/**
	 * The Navigation Menus the block has loaded, for the slug conflict check.
	 */
	navigationMenus?: NavigationMenuRecord[] | null;
	/**
	 * Called with the new slug when it is changed, for a block that
	 * references the menu by slug, so that the block follows its own menu
	 * rather than being disconnected by the rename.
	 */
	onSlugChange?: ( slug: string ) => void;
	/**
	 * Further actions on the menu, such as deleting it, shown beside Rename.
	 */
	children?: ReactNode;
}

/**
 * Shows which Navigation Menu the block uses, by name and by slug, and
 * offers to rename it.
 *
 * The slug is what a Navigation block references, and until now nothing in
 * the block said what it was. Neither field is editable here, since a menu is
 * renamed through the same modal the Navigation screens use, rather than
 * inline, so the slug validation and its warning come with it.
 *
 * @return The control.
 */
export default function NavigationMenuDetailsControl( {
	navigationMenus,
	onSlugChange,
	children,
}: NavigationMenuDetailsControlProps ) {
	const [ isRenameModalOpen, setIsRenameModalOpen ] = useState( false );
	const menuId = useEntityId( 'postType', 'wp_navigation' ) as
		number | undefined;
	const [ title, setTitle ] = useEntityProp(
		'postType',
		'wp_navigation',
		'title'
	) as [ string | undefined, ( title: string ) => void, unknown ];
	const [ slug, setSlug ] = useEntityProp(
		'postType',
		'wp_navigation',
		'slug'
	) as [ string | undefined, ( slug: string ) => void, unknown ];

	return (
		<Stack
			direction="column"
			gap="lg"
			className="wp-block-navigation-menu-details"
		>
			{ /*
			 * Shown disabled because the menu is edited in the rename modal,
			 * but read only rather than `disabled`, so the fields stay in the
			 * tab order and screen readers can reach and read their values.
			 * `aria-disabled` tells them the field can't be changed here, and
			 * gives it the disabled text colour.
			 */ }
			<InputControl
				label={ __( 'Menu name' ) }
				value={ title || __( '(no title)' ) }
				readOnly
				aria-disabled
			/>
			<InputControl
				label={ __( 'Menu slug' ) }
				value={ slug ?? '' }
				description={ __(
					'A unique identifier for this menu, used by Navigation blocks to reference it.'
				) }
				readOnly
				aria-disabled
			/>
			<Stack
				direction="row"
				gap="sm"
				className="wp-block-navigation-menu-details__actions"
			>
				<WCButton
					__next40pxDefaultSize
					variant="secondary"
					onClick={ () => setIsRenameModalOpen( true ) }
				>
					{ __( 'Rename' ) }
				</WCButton>
				{ children }
			</Stack>
			{ isRenameModalOpen && (
				<RenameNavigationMenuModal
					menuId={ menuId }
					menuTitle={ title ?? '' }
					menuSlug={ slug }
					navigationMenus={ navigationMenus }
					onClose={ () => setIsRenameModalOpen( false ) }
					onSave={ ( edits ) => {
						if ( edits.title !== undefined ) {
							setTitle( edits.title );
						}
						if ( edits.slug !== undefined ) {
							setSlug( edits.slug );
							onSlugChange?.( edits.slug );
						}
					} }
				/>
			) }
		</Stack>
	);
}
