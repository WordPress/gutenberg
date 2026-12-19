import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { SwitchControl } from '@wordpress/ui';

const NAVIGATION_POST_TYPE = 'wp_navigation';
const META_KEY = 'wp_navigation_auto_add_pages';

type NavigationMenuRecord = {
	meta?: Record< string, unknown >;
};

/**
 * The menu's "Auto add new pages" setting. A change is an edit to the menu record
 * and is saved with the screen's other changes. It renders nothing, wrapper
 * included, when the server has no such setting, as in a WordPress release
 * without it.
 *
 * @param props
 * @param props.id        The `wp_navigation` post ID.
 * @param props.className Class for the wrapper.
 */
export default function AutoAddPagesToggle( {
	id,
	className,
}: {
	id: number;
	className?: string;
} ) {
	const { hasSetting, isEnabled } = useSelect(
		( select ) => {
			const record = select( coreStore ).getEditedEntityRecord(
				'postType',
				NAVIGATION_POST_TYPE,
				id
			) as NavigationMenuRecord | undefined;
			return {
				// The REST API lists every registered meta key.
				hasSetting: !! record?.meta && META_KEY in record.meta,
				isEnabled: !! record?.meta?.[ META_KEY ],
			};
		},
		[ id ]
	);
	const { editEntityRecord } = useDispatch( coreStore );

	const onCheckedChange = ( value: boolean ) => {
		editEntityRecord( 'postType', NAVIGATION_POST_TYPE, id, {
			meta: { [ META_KEY ]: value },
		} );
	};

	if ( ! hasSetting ) {
		return null;
	}

	return (
		<div className={ className }>
			<SwitchControl
				label={ __( 'Auto add new pages' ) }
				description={ __(
					'Adds pages to this navigation when they are published.'
				) }
				checked={ isEnabled }
				onCheckedChange={ onCheckedChange }
			/>
		</div>
	);
}
