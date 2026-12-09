import { Page } from '@wordpress/admin-ui';
import { _x } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { DataForm } from '@wordpress/dataviews';
import { useViewConfig } from '@wordpress/views';
import styles from './style.module.scss';
import { fields, type SiteSettings } from './fields';
import { SettingsForm } from './settings-form';

/**
 * The stage only renders a form, so it requests the `form` of the entity view
 * configuration alone. Must match the fields the route loader requests so both
 * resolve under the same cache key.
 */
const VIEW_CONFIG_FIELDS = [ 'form' ];

/**
 * The site's identity settings, as a form. Edits go to the site entity, and
 * save with the editor's other changes.
 */
function IdentityForm() {
	const data = useSelect(
		( select ) =>
			select( coreStore ).getEditedEntityRecord(
				'root',
				'site',
				// The site entity is a singleton and has no record key.
				undefined
			) as SiteSettings,
		[]
	);
	const { editEntityRecord } = useDispatch( coreStore );
	const { form } = useViewConfig( {
		kind: 'root',
		name: 'site',
		fields: VIEW_CONFIG_FIELDS,
	} );

	const onChange = ( edits: Record< string, any > ) => {
		// The site entity is a singleton and has no record key.
		editEntityRecord( 'root', 'site', undefined, edits );
	};

	if ( ! form ) {
		// The route loader resolves the form configuration before the stage
		// mounts, so this only guards against the store being reset.
		return null;
	}

	return (
		<DataForm
			data={ data }
			fields={ fields }
			form={ form }
			onChange={ onChange }
		/>
	);
}

function Identity() {
	return (
		<Page title={ _x( 'Identity', 'site identity' ) } headingLevel={ 2 }>
			<div className={ styles.form }>
				<IdentityForm />
			</div>
		</Page>
	);
}

/*
 * The forms travel with the stage, as `stage.Form` and `stage.SettingsForm`,
 * for the site editor's rail, since a content module only exports its stage.
 */
export const stage = Object.assign( Identity, {
	Form: IdentityForm,
	SettingsForm,
} );
