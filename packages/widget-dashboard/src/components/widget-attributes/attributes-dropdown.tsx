import { DataForm } from '@wordpress/dataviews';
import type { Field, Form } from '@wordpress/dataviews';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { settings } from '@wordpress/icons';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Dashboard is still experimental.
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Dashboard is still experimental.
	IconButton,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Dashboard is still experimental.
	Popover,
	Stack,
	VisuallyHidden,
} from '@wordpress/ui';
import styles from './widget-attributes.module.css';
import type { WidgetAttributeValues } from '../../types';

export interface AttributesDropdownProps {
	/**
	 * The fields the dropdown holds: the medium-relevance ones, behind the
	 * high-relevance ones while those do not fit inline.
	 */
	fields: Field< WidgetAttributeValues >[];

	/**
	 * Current attribute values.
	 */
	data: WidgetAttributeValues;

	/**
	 * Stages an attribute edit, exactly like the inline controls do.
	 */
	onChange: ( edits: Record< string, unknown > ) => void;

	/**
	 * Observes open-state changes, from the trigger and from dismissals.
	 * The popover owns its lifecycle; the caller only listens, so the fit
	 * can hold the collapsed presentation while the user is inside it.
	 */
	onOpenChange: ( open: boolean ) => void;
}

/**
 * The header's dropdown: a single trigger whose popover holds fields as a
 * form. It is where medium-relevance fields live, and the collapsed
 * presentation of the high-relevance ones. The settings trigger is not part
 * of it; it stays in the toolbar.
 *
 * @param {AttributesDropdownProps} props Component props.
 */
export function AttributesDropdown( {
	fields,
	data,
	onChange,
	onOpenChange,
}: AttributesDropdownProps ): React.ReactNode {
	const form = useMemo< Form >(
		() => ( {
			layout: { type: 'regular', labelPosition: 'top' },
			fields: fields.map( ( field ) => field.id ),
		} ),
		[ fields ]
	);

	return (
		<Popover.Root onOpenChange={ onOpenChange }>
			<Popover.Trigger
				render={
					<IconButton
						icon={ settings }
						label={ __( 'Widget controls' ) }
						variant="minimal"
						tone="neutral"
						size="compact"
					/>
				}
			/>

			<Popover.Popup
				className={ styles[ 'dropdown-popup' ] }
				positioner={ <Popover.Positioner side="bottom" align="end" /> }
			>
				<Stack direction="column" gap="lg" align="flex-end">
					<VisuallyHidden render={ <Popover.Title /> }>
						{ __( 'Widget controls' ) }
					</VisuallyHidden>

					<DataForm< WidgetAttributeValues >
						data={ data }
						fields={ fields }
						form={ form }
						onChange={ onChange }
					/>

					<Popover.Close render={ <Button variant="solid" /> }>
						{ __( 'Close' ) }
					</Popover.Close>
				</Stack>
			</Popover.Popup>
		</Popover.Root>
	);
}
