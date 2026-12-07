import type { ComponentType } from 'react';
import type { DataFormControlProps } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { useEditTemplate } from './use-edit-template';

/**
 * A link-style button that opens the template of the post being edited in
 * the template editor. Renders nothing when the template can't be opened.
 */
export function EditTemplateButton() {
	const { canEditTemplate, editTemplate } = useEditTemplate();
	if ( ! canEditTemplate ) {
		return null;
	}
	// Wrapped so the link keeps its natural width instead of stretching
	// across the column.
	return (
		<div>
			<Button variant="link" onClick={ editTemplate }>
				{ __( 'Edit template' ) }
			</Button>
		</div>
	);
}

const wrappedEdits = new WeakMap<
	ComponentType< any >,
	ComponentType< any >
>();

/**
 * Wraps the Edit control of the template field so it is followed by a button
 * that opens the current template in the template editor.
 *
 * The wrapper is cached per control, so the field keeps a stable Edit
 * component across renders and the control is not remounted.
 *
 * @param Edit The Edit control of the template field.
 * @return The wrapped Edit control.
 */
export function withEditTemplateButton< Item >(
	Edit: ComponentType< DataFormControlProps< Item > >
): ComponentType< DataFormControlProps< Item > > {
	let WrappedEdit = wrappedEdits.get( Edit );
	if ( ! WrappedEdit ) {
		WrappedEdit = function TemplateEditWithEditButton(
			props: DataFormControlProps< Item >
		) {
			return (
				<Stack direction="column" gap="md">
					<Edit { ...props } />
					<EditTemplateButton />
				</Stack>
			);
		};
		wrappedEdits.set( Edit, WrappedEdit );
	}
	return WrappedEdit;
}
