import { Button as WCButton, Modal } from '@wordpress/components';
import { Collapsible, InputControl, Notice, Stack } from '@wordpress/ui';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { cleanForSlug } from '@wordpress/url';
import type { FormEvent } from 'react';
import type { NavigationMenuRecord } from '../types';

const notEmptyString = ( testString: string ) =>
	( testString?.trim()?.length ?? 0 ) > 0;

export interface RenameNavigationMenuModalProps {
	/**
	 * The post ID of the menu being renamed, so it is not reported as
	 * conflicting with itself.
	 */
	menuId?: number;
	/**
	 * The menu's current name.
	 */
	menuTitle: string;
	/**
	 * The menu's current slug, if it has one yet.
	 */
	menuSlug?: string;
	/**
	 * The Navigation Menus the block has loaded, checked for a slug conflict.
	 */
	navigationMenus?: NavigationMenuRecord[] | null;
	onClose: () => void;
	onSave: ( edits: { title?: string; slug?: string } ) => void;
}

/**
 * Renames a Navigation Menu from the Navigation block, and edits its slug.
 *
 * This is the rename flow the Navigation screens of the Site Editor use, so
 * that a menu is renamed the same way wherever it is reached. The edits are
 * applied to the menu record and saved with the post or template holding the
 * block, as every other edit made to a menu from the block is.
 *
 * @return The modal.
 */
export default function RenameNavigationMenuModal( {
	menuId,
	menuTitle,
	menuSlug,
	navigationMenus,
	onClose,
	onSave,
}: RenameNavigationMenuModalProps ) {
	const initialMenuSlug = menuSlug ?? '';
	const [ editedMenuTitle, setEditedMenuTitle ] = useState( menuTitle );
	const [ editedMenuSlug, setEditedMenuSlug ] = useState( initialMenuSlug );

	const normalizedEditedMenuSlug = cleanForSlug( editedMenuSlug );
	const titleHasChanged = editedMenuTitle !== menuTitle;

	// Compared as it was typed rather than as it normalizes, so that a slug
	// nobody edited is never submitted. `cleanForSlug()` only approximates
	// `sanitize_title()`, so it cannot be trusted to leave a stored slug be.
	const slugHasChanged = editedMenuSlug !== initialMenuSlug;

	// Navigation blocks reference menus by slug, so a duplicate would silently
	// repoint them. This only sees the loaded menus, so it is an early warning.
	// WordPress itself keeps a published menu's slug unique, suffixing it on
	// save when another menu holds it.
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

	function onSubmit( event: FormEvent ) {
		event.preventDefault();

		if ( ! canSave ) {
			return;
		}

		onSave( {
			...( isEditedMenuTitleValid ? { title: editedMenuTitle } : {} ),
			...( slugHasChanged ? { slug: normalizedEditedMenuSlug } : {} ),
		} );
		onClose();
	}

	return (
		<Modal
			title={ __( 'Rename' ) }
			onRequestClose={ onClose }
			focusOnMount="firstContentElement"
			size="small"
		>
			<form onSubmit={ onSubmit }>
				<Stack direction="column" gap="lg">
					<InputControl
						label={ __( 'Name' ) }
						value={ editedMenuTitle }
						onValueChange={ setEditedMenuTitle }
						placeholder={ __( 'Navigation title' ) }
						required
					/>
					<Collapsible.Root>
						<Collapsible.Trigger
							render={
								<WCButton variant="tertiary" size="compact" />
							}
						>
							{ __( 'Advanced' ) }
						</Collapsible.Trigger>
						<Collapsible.Panel>
							<Stack direction="column" gap="md">
								<InputControl
									label={ __( 'Slug' ) }
									value={ editedMenuSlug }
									onValueChange={ setEditedMenuSlug }
									description={ __(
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
							</Stack>
						</Collapsible.Panel>
					</Collapsible.Root>
					<Stack justify="right" gap="sm">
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
						>
							{ __( 'Save' ) }
						</WCButton>
					</Stack>
				</Stack>
			</form>
		</Modal>
	);
}
