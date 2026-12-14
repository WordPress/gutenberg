import { useEvent } from '@wordpress/compose';
import { useMemo } from '@wordpress/element';
import type { DataFormProps } from '../types';
import normalizeFields from '../field-types';
import { DataFormProvider } from '../components/dataform-context';
import { DataFormLayout } from '../components/dataform-layouts/data-form-layout';
import normalizeForm from '../components/dataform-layouts/normalize-form';

/**
 * `DataForm` renders an auto-generated form for viewing and editing the fields
 * of a data item, driven by a fields and form layout configuration. Use it to
 * edit items of a dataset, often alongside `DataViews`.
 */
export default function DataForm< Item >( {
	data,
	form,
	fields,
	onChange,
	validity,
}: DataFormProps< Item > ) {
	const normalizedForm = useMemo( () => normalizeForm( form ), [ form ] );
	const normalizedFields = useMemo(
		() => normalizeFields( fields ),
		[ fields ]
	);

	// Consumers commonly pass a new callback on every render. This one keeps
	// its identity, so the controls are not re-rendered for it.
	const stableOnChange = useEvent( onChange );

	if ( ! form.fields ) {
		return null;
	}

	return (
		<DataFormProvider fields={ normalizedFields }>
			<DataFormLayout
				data={ data }
				form={ normalizedForm }
				onChange={ stableOnChange }
				validity={ validity }
			/>
		</DataFormProvider>
	);
}
