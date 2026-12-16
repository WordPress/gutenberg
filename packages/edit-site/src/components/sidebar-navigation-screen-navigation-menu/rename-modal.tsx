import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	Button as WCButton,
	TextControl,
	Modal,
} from '@wordpress/components';
import { Notice } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { useEntityRecords } from '@wordpress/core-data';
import type { Navigation } from '@wordpress/core-data';
import { cleanForSlug } from '@wordpress/url';
import type { MouseEvent } from 'react';
import { NAVIGATION_POST_TYPE } from '../../utils/constants';
import { PRELOADED_NAVIGATION_MENUS_QUERY } from '../sidebar-navigation-screen-navigation-menus/constants';
import type { RenameModalProps } from './types';

const notEmptyString = ( testString: string ) => testString?.trim()?.length > 0;

export default function RenameModal( {
	menuId,
	menuTitle,
	menuSlug,
	onClose,
	onSave,
}: RenameModalProps ) {
	const initialMenuSlug = menuSlug ?? '';
	const [ editedMenuTitle, setEditedMenuTitle ] = useState( menuTitle );
	const [ editedMenuSlug, setEditedMenuSlug ] = useState( initialMenuSlug );

	// Slug editing is behind the `gutenberg-navigation-menu-slugs`
	// experiment, which `lib/experimental/editor-settings.php` bridges to
	// the editor. Without it this is the rename modal it has always been.
	const canEditSlug = !! (
		window as Window & { __experimentalNavigationMenuSlugs?: boolean }
	 ).__experimentalNavigationMenuSlugs;
	const normalizedEditedMenuSlug = cleanForSlug( editedMenuSlug );
	const titleHasChanged = editedMenuTitle !== menuTitle;

	// Compared as it was typed rather than as it normalizes, so that a slug
	// nobody edited is never submitted. `cleanForSlug()` only approximates
	// `sanitize_title()`, so it cannot be trusted to leave a stored slug be.
	const slugHasChanged = editedMenuSlug !== initialMenuSlug;

	// Navigation blocks reference menus by slug, so a duplicate would silently
	// repoint them. This only sees the loaded menus, so it is an early warning.
	// WordPress itself keeps a published menu's slug unique, suffixing it on
	// save when another menu holds it, and `onSave` reports the slug it ended
	// up storing. A draft keeps the duplicate until it is published.
	const { records: navigationMenus } = useEntityRecords< Navigation >(
		'postType',
		NAVIGATION_POST_TYPE,
		PRELOADED_NAVIGATION_MENUS_QUERY
	);

	const hasSlugConflict =
		slugHasChanged &&
		!! navigationMenus?.some(
			( menu ) =>
				menu.id !== menuId && menu.slug === normalizedEditedMenuSlug
		);

	const isEditedMenuTitleValid =
		titleHasChanged && notEmptyString( editedMenuTitle );
	const isEditedMenuSlugValid =
		! slugHasChanged ||
		( notEmptyString( normalizedEditedMenuSlug ) && ! hasSlugConflict );

	// An emptied name is never saved, so it cannot be left behind by a slug
	// that can: it has to be put back, or the modal cancelled.
	const canSave =
		( isEditedMenuTitleValid || slugHasChanged ) &&
		isEditedMenuSlugValid &&
		( ! titleHasChanged || isEditedMenuTitleValid );

	return (
		<Modal
			title={ __( 'Rename' ) }
			onRequestClose={ onClose }
			focusOnMount="firstContentElement"
			size="small"
		>
			<form className="sidebar-navigation__rename-modal-form">
				<VStack spacing="3">
					<TextControl
						value={ editedMenuTitle }
						placeholder={ __( 'Navigation title' ) }
						onChange={ setEditedMenuTitle }
						label={ __( 'Name' ) }
					/>
					{ canEditSlug && (
						<details>
							<summary>{ __( 'Advanced' ) }</summary>
							<VStack spacing="3">
								<TextControl
									value={ editedMenuSlug }
									onChange={ setEditedMenuSlug }
									label={ __( 'Slug' ) }
									help={ __(
										'A unique identifier for this menu, used by Navigation blocks to reference it. Use lowercase letters, numbers, and hyphens.'
									) }
								/>
								<Notice.Root intent="warning">
									<Notice.Description>
										{ __(
											'Changing this slug may disconnect blocks, templates, or patterns that reference the old slug.'
										) }
									</Notice.Description>
								</Notice.Root>
								<Notice.List>
									{ slugHasChanged &&
										! normalizedEditedMenuSlug && (
											<Notice.Root intent="error">
												<Notice.Description>
													{ __(
														'Enter a valid slug.'
													) }
												</Notice.Description>
											</Notice.Root>
										) }
									{ hasSlugConflict && (
										<Notice.Root intent="error">
											<Notice.Description>
												{ __(
													'This slug is already used by another Navigation Menu.'
												) }
											</Notice.Description>
										</Notice.Root>
									) }
								</Notice.List>
							</VStack>
						</details>
					) }
					<HStack justify="right">
						<WCButton
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ onClose }
						>
							{ __( 'Cancel' ) }
						</WCButton>

						<WCButton
							__next40pxDefaultSize
							accessibleWhenDisabled
							disabled={ ! canSave }
							variant="primary"
							type="submit"
							onClick={ (
								e: MouseEvent< HTMLButtonElement >
							) => {
								e.preventDefault();

								if ( ! canSave ) {
									return;
								}

								onSave( {
									...( isEditedMenuTitleValid
										? { title: editedMenuTitle }
										: {} ),
									...( slugHasChanged
										? { slug: normalizedEditedMenuSlug }
										: {} ),
								} );

								// Immediate close avoids ability to hit save multiple times.
								onClose();
							} }
						>
							{ __( 'Save' ) }
						</WCButton>
					</HStack>
				</VStack>
			</form>
		</Modal>
	);
}
