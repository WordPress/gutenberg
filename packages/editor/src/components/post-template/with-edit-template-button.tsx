import type { ComponentType } from 'react';
import type { DataFormControlProps } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { useEditTemplate } from './use-edit-template';

/**
 * A link-style button that opens the template of the post being edited in
 * the template editor. Renders nothing when the template can't be opened.
 *
 * It is labelled "Open template" rather than "Edit template" because the
 * DataForm trigger of the field is already named "Edit Template", and two
 * buttons with the same name are indistinguishable to screen readers.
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
				{ __( 'Open template' ) }
			</Button>
		</div>
	);
}

/**
 * Whether a field's Edit is a React component that can be wrapped, as opposed
 * to the name of a built-in control or an Edit config object. Components can
 * be functions, classes, or `memo` and `forwardRef` objects.
 *
 * @param Edit The Edit of a field.
 * @return Whether `Edit` is a component.
 */
export function isEditComponent< Item >(
	Edit: unknown
): Edit is ComponentType< DataFormControlProps< Item > > {
	return (
		typeof Edit === 'function' ||
		( typeof Edit === 'object' && Edit !== null && '$$typeof' in Edit )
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
