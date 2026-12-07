import type { ComponentType } from 'react';
import { Button } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import type { DataFormControlProps } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { store as editorStore } from '../../store';

type NavigateToEntityRecord = ( args: {
	postId: string | number;
	postType: string;
} ) => void;

/**
 * Adds an "Edit template" button below the control of the template field, so
 * the template a post uses can be opened from the post. The button also shows
 * when the template can't be switched, as on the homepage or the posts page,
 * where the template is set by the reading settings.
 *
 * @param props              The props of the template field control.
 * @param props.TemplateEdit The control of the template field from `@wordpress/core-fields`.
 * @return The rendered component.
 */
export default function TemplateFieldEdit< Item >( {
	TemplateEdit,
	...props
}: DataFormControlProps< Item > & {
	TemplateEdit: ComponentType< DataFormControlProps< Item > >;
} ) {
	const { templateId, onNavigateToEntityRecord } = useSelect( ( select ) => {
		const { getCurrentTemplateId, getEditorSettings } =
			select( editorStore );
		return {
			templateId: getCurrentTemplateId(),
			onNavigateToEntityRecord: getEditorSettings()
				.onNavigateToEntityRecord as NavigateToEntityRecord | undefined,
		};
	}, [] );

	return (
		<Stack direction="column" gap="md">
			<TemplateEdit { ...props } />
			{ templateId && onNavigateToEntityRecord && (
				<Button
					__next40pxDefaultSize
					variant="secondary"
					onClick={ () =>
						onNavigateToEntityRecord( {
							postId: templateId,
							postType: 'wp_template',
						} )
					}
				>
					{ __( 'Edit template' ) }
				</Button>
			) }
		</Stack>
	);
}
