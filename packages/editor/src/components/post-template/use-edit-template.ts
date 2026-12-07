import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { useCallback } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as editorStore } from '../../store';

type EditorSettings = {
	onNavigateToEntityRecord?: ( args: {
		postId: string | number;
		postType: string;
	} ) => void;
	onNavigateToPreviousEntityRecord?: () => void;
};

/**
 * Opens the template of the post being edited in the template editor.
 *
 * @return `canEditTemplate`, whether the template can be opened: the post
 * resolves to a template, the user can edit templates, and the editor can
 * navigate to it; and `editTemplate`, which opens it.
 */
export function useEditTemplate(): {
	canEditTemplate: boolean;
	editTemplate: () => void;
} {
	const { templateId, onNavigateToEntityRecord, canCreateTemplate } =
		useSelect( ( select ) => {
			const { getEditorSettings, getCurrentTemplateId } =
				select( editorStore );
			return {
				templateId: getCurrentTemplateId(),
				onNavigateToEntityRecord: (
					getEditorSettings() as EditorSettings
				 ).onNavigateToEntityRecord,
				canCreateTemplate: !! select( coreStore ).canUser( 'create', {
					kind: 'postType',
					name: 'wp_template',
				} ),
			};
		}, [] );
	const { get: getPreference } = useSelect( preferencesStore );
	const { getEditorSettings } = useSelect( editorStore );
	const { createSuccessNotice } = useDispatch( noticesStore );

	const editTemplate = useCallback( () => {
		if ( ! templateId || ! onNavigateToEntityRecord ) {
			return;
		}
		onNavigateToEntityRecord( {
			postId: templateId,
			postType: 'wp_template',
		} );
		if ( getPreference( 'core/edit-site', 'welcomeGuideTemplate' ) ) {
			return;
		}
		// The site editor does not have a `onNavigateToPreviousEntityRecord`
		// setting as it uses its own routing and assigns its own backlink to
		// focusMode pages.
		const { onNavigateToPreviousEntityRecord } =
			getEditorSettings() as EditorSettings;
		createSuccessNotice(
			__(
				'Editing template. Changes made here affect all posts and pages that use the template.'
			),
			{
				type: 'snackbar',
				actions: onNavigateToPreviousEntityRecord
					? [
							{
								label: __( 'Back' ),
								onClick: () =>
									onNavigateToPreviousEntityRecord(),
							},
						]
					: undefined,
			}
		);
	}, [
		templateId,
		onNavigateToEntityRecord,
		getPreference,
		getEditorSettings,
		createSuccessNotice,
	] );

	return {
		canEditTemplate:
			!! templateId && canCreateTemplate && !! onNavigateToEntityRecord,
		editTemplate,
	};
}
