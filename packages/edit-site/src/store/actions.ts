import { parse } from '@wordpress/blocks';
import deprecated from '@wordpress/deprecated';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	store as editorStore,
	privateApis as editorPrivateApis,
} from '@wordpress/editor';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	TEMPLATE_POST_TYPE,
	TEMPLATE_PART_POST_TYPE,
	NAVIGATION_POST_TYPE,
} from '../utils/constants';
import { unlock } from '../lock-unlock';
import type { EditSiteThunkArgs, InterfaceStore } from './types';

const { interfaceStore } = unlock< { interfaceStore: InterfaceStore } >(
	editorPrivateApis
);

/**
 * Dispatches an action that toggles a feature flag.
 *
 * @param featureName Feature name.
 */
export function toggleFeature( featureName: string ) {
	return function ( { registry }: EditSiteThunkArgs ) {
		deprecated(
			"dispatch( 'core/edit-site' ).toggleFeature( featureName )",
			{
				since: '6.0',
				alternative:
					"dispatch( 'core/preferences').toggle( 'core/edit-site', featureName )",
			}
		);

		registry
			.dispatch( preferencesStore )
			.toggle( 'core/edit-site', featureName );
	};
}

/**
 * Action that changes the width of the editing canvas.
 *
 * @deprecated
 *
 * @param deviceType
 *
 * @return Action object.
 */
export const __experimentalSetPreviewDeviceType =
	( deviceType: string ) =>
	( { registry }: EditSiteThunkArgs ) => {
		deprecated(
			"dispatch( 'core/edit-site' ).__experimentalSetPreviewDeviceType",
			{
				since: '6.5',
				version: '6.7',
				hint: 'registry.dispatch( editorStore ).setDeviceType',
			}
		);
		registry.dispatch( editorStore ).setDeviceType( deviceType );
	};

/**
 * Action that sets a template, optionally fetching it from REST API.
 *
 * @return Action object.
 */
export function setTemplate() {
	deprecated( "dispatch( 'core/edit-site' ).setTemplate", {
		since: '6.5',
		version: '6.8',
		hint: 'The setTemplate is not needed anymore, the correct entity is resolved from the URL automatically.',
	} );

	return {
		type: 'NOTHING',
	};
}

/**
 * Action that adds a new template and sets it as the current template.
 *
 * @param template The template.
 *
 * @deprecated
 *
 * @return Action object used to set the current template.
 */
export const addTemplate =
	( template: Record< string, unknown > ) =>
	async ( { dispatch, registry }: EditSiteThunkArgs ) => {
		deprecated( "dispatch( 'core/edit-site' ).addTemplate", {
			since: '6.5',
			version: '6.8',
			hint: 'use saveEntityRecord directly',
		} );

		const newTemplate = await registry
			.dispatch( coreStore )
			.saveEntityRecord( 'postType', TEMPLATE_POST_TYPE, template );

		if ( template.content ) {
			registry
				.dispatch( coreStore )
				.editEntityRecord(
					'postType',
					TEMPLATE_POST_TYPE,
					newTemplate!.id as string,
					{ blocks: parse( template.content as string ) },
					{ undoIgnore: true }
				);
		}

		dispatch( {
			type: 'SET_EDITED_POST',
			postType: TEMPLATE_POST_TYPE,
			id: newTemplate!.id as string,
		} );
	};

/**
 * Action that removes a template.
 *
 * @param template The template object.
 */
export const removeTemplate =
	( template: object ) =>
	( { registry }: EditSiteThunkArgs ) => {
		return unlock( registry.dispatch( editorStore ) ).removeTemplates( [
			template,
		] );
	};

/**
 * Action that sets a template part.
 *
 * @deprecated
 * @param templatePartId The template part ID.
 *
 * @return Action object.
 */
export function setTemplatePart( templatePartId: string ) {
	deprecated( "dispatch( 'core/edit-site' ).setTemplatePart", {
		since: '6.8',
	} );

	return {
		type: 'SET_EDITED_POST',
		postType: TEMPLATE_PART_POST_TYPE,
		id: templatePartId,
	};
}

/**
 * Action that sets a navigation menu.
 *
 * @deprecated
 * @param navigationMenuId The Navigation Menu Post ID.
 *
 * @return Action object.
 */
export function setNavigationMenu( navigationMenuId: string ) {
	deprecated( "dispatch( 'core/edit-site' ).setNavigationMenu", {
		since: '6.8',
	} );

	return {
		type: 'SET_EDITED_POST',
		postType: NAVIGATION_POST_TYPE,
		id: navigationMenuId,
	};
}

/**
 * Action that sets an edited entity.
 *
 * @deprecated
 * @param postType The entity's post type.
 * @param postId   The entity's ID.
 * @param context  The entity's context.
 *
 * @return Action object.
 */
export function setEditedEntity(
	postType: string,
	postId: string,
	context: Record< string, unknown >
) {
	return {
		type: 'SET_EDITED_POST',
		postType,
		id: postId,
		context,
	};
}

/**
 * @deprecated
 */
export function setHomeTemplateId() {
	deprecated( "dispatch( 'core/edit-site' ).setHomeTemplateId", {
		since: '6.2',
		version: '6.4',
	} );

	return {
		type: 'NOTHING',
	};
}

/**
 * Set's the current block editor context.
 *
 * @deprecated
 * @param context The context object.
 *
 * @return Action object.
 */
export function setEditedPostContext( context: Record< string, unknown > ) {
	deprecated( "dispatch( 'core/edit-site' ).setEditedPostContext", {
		since: '6.8',
	} );
	return {
		type: 'SET_EDITED_POST_CONTEXT',
		context,
	};
}

/**
 * Resolves the template for a page and displays both. If no path is given, attempts
 * to use the postId to generate a path like `?p=${ postId }`.
 *
 * @deprecated
 *
 * @return Action object.
 */
export function setPage() {
	deprecated( "dispatch( 'core/edit-site' ).setPage", {
		since: '6.5',
		version: '6.8',
		hint: 'The setPage is not needed anymore, the correct entity is resolved from the URL automatically.',
	} );

	return { type: 'NOTHING' };
}

/**
 * Action that sets the active navigation panel menu.
 *
 * @deprecated
 *
 * @return Action object.
 */
export function setNavigationPanelActiveMenu() {
	deprecated( "dispatch( 'core/edit-site' ).setNavigationPanelActiveMenu", {
		since: '6.2',
		version: '6.4',
	} );

	return { type: 'NOTHING' };
}

/**
 * Opens the navigation panel and sets its active menu at the same time.
 *
 * @deprecated
 */
export function openNavigationPanelToMenu() {
	deprecated( "dispatch( 'core/edit-site' ).openNavigationPanelToMenu", {
		since: '6.2',
		version: '6.4',
	} );

	return { type: 'NOTHING' };
}

/**
 * Sets whether the navigation panel should be open.
 *
 * @deprecated
 */
export function setIsNavigationPanelOpened() {
	deprecated( "dispatch( 'core/edit-site' ).setIsNavigationPanelOpened", {
		since: '6.2',
		version: '6.4',
	} );

	return { type: 'NOTHING' };
}

/**
 * Returns an action object used to open/close the inserter.
 *
 * @deprecated
 *
 * @param value Whether the inserter should be opened (true) or closed (false).
 */
export const setIsInserterOpened =
	( value: boolean | object ) =>
	( { registry }: EditSiteThunkArgs ) => {
		deprecated( "dispatch( 'core/edit-site' ).setIsInserterOpened", {
			since: '6.5',
			alternative: "dispatch( 'core/editor').setIsInserterOpened",
		} );
		registry.dispatch( editorStore ).setIsInserterOpened( value );
	};

/**
 * Returns an action object used to open/close the list view.
 *
 * @deprecated
 *
 * @param isOpen A boolean representing whether the list view should be opened or closed.
 */
export const setIsListViewOpened =
	( isOpen: boolean ) =>
	( { registry }: EditSiteThunkArgs ) => {
		deprecated( "dispatch( 'core/edit-site' ).setIsListViewOpened", {
			since: '6.5',
			alternative: "dispatch( 'core/editor').setIsListViewOpened",
		} );
		registry.dispatch( editorStore ).setIsListViewOpened( isOpen );
	};

/**
 * Returns an action object used to update the settings.
 *
 * @param settings New settings.
 *
 * @return Action object.
 */
export function updateSettings( settings: Record< string, unknown > ) {
	return {
		type: 'UPDATE_SETTINGS',
		settings,
	};
}

/**
 * Sets whether the save view panel should be open.
 *
 * @param isOpen If true, opens the save view. If false, closes it.
 *               It does not toggle the state, but sets it directly.
 */
export function setIsSaveViewOpened( isOpen: boolean ) {
	return {
		type: 'SET_IS_SAVE_VIEW_OPENED',
		isOpen,
	};
}

/**
 * Reverts a template to its original theme-provided file.
 *
 * @param           template            The template to revert.
 * @param           [options]
 * @param {boolean} [options.allowUndo] Whether to allow the user to undo
 *                                      reverting the template. Default true.
 */
export const revertTemplate =
	( template: object, options?: { allowUndo?: boolean } ) =>
	( { registry }: EditSiteThunkArgs ) => {
		return unlock( registry.dispatch( editorStore ) ).revertTemplate(
			template,
			options
		);
	};

/**
 * Action that opens an editor sidebar.
 *
 * @param name Sidebar name to be opened.
 */
export const openGeneralSidebar =
	( name: string | null ) =>
	( { registry }: EditSiteThunkArgs ) => {
		registry
			.dispatch( interfaceStore )
			.enableComplementaryArea( 'core', name! );
	};

/**
 * Action that closes the sidebar.
 */
export const closeGeneralSidebar =
	() =>
	( { registry }: EditSiteThunkArgs ) => {
		registry.dispatch( interfaceStore ).disableComplementaryArea( 'core' );
	};

/**
 * Triggers an action used to switch editor mode.
 *
 * @deprecated
 *
 * @param mode The editor mode.
 */
export const switchEditorMode =
	( mode: string ) =>
	( { registry }: EditSiteThunkArgs ) => {
		deprecated( "dispatch( 'core/edit-site' ).switchEditorMode", {
			since: '6.6',
			alternative: "dispatch( 'core/editor').switchEditorMode",
		} );
		registry.dispatch( editorStore ).switchEditorMode( mode );
	};

/**
 * Sets whether or not the editor allows only page content to be edited.
 *
 * @param hasPageContentFocus True to allow only page content to be
 *                            edited, false to allow template to be
 *                            edited.
 */
export const setHasPageContentFocus =
	( hasPageContentFocus: boolean ) =>
	( { dispatch, registry }: EditSiteThunkArgs ) => {
		deprecated( `dispatch( 'core/edit-site' ).setHasPageContentFocus`, {
			since: '6.5',
		} );

		if ( hasPageContentFocus ) {
			registry.dispatch( blockEditorStore ).clearSelectedBlock();
		}
		dispatch( {
			type: 'SET_HAS_PAGE_CONTENT_FOCUS',
			hasPageContentFocus,
		} );
	};

/**
 * Action that toggles Distraction free mode.
 * Distraction free mode expects there are no sidebars, as due to the
 * z-index values set, you can't close sidebars.
 *
 * @deprecated
 */
export const toggleDistractionFree =
	() =>
	( { registry }: EditSiteThunkArgs ) => {
		deprecated( "dispatch( 'core/edit-site' ).toggleDistractionFree", {
			since: '6.6',
			alternative: "dispatch( 'core/editor').toggleDistractionFree",
		} );
		registry.dispatch( editorStore ).toggleDistractionFree();
	};
