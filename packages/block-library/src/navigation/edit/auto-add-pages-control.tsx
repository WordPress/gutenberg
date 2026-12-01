import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { SwitchControl } from '@wordpress/ui';

const META_KEY = 'wp_navigation_auto_add_pages';

type NavigationMenuRecord = {
	meta?: Record< string, unknown >;
};

type Props = {
	/** The `wp_navigation` post the block displays. */
	menuId: number;
	/**
	 * Class for the wrapper, in place of the default one that sets the
	 * setting apart below a menu's list of links.
	 */
	className?: string;
};

/**
 * The menu's "Auto add new pages" setting.
 *
 * It belongs to the Navigation Menu rather than to the block, so a change is
 * an edit to the menu record and is saved along with the block's other menu
 * edits. It renders nothing for a user who cannot update the menu.
 *
 * @param props
 * @param props.menuId
 * @param props.className
 */
export default function AutoAddPagesControl( {
	menuId,
	className = 'wp-block-navigation__auto-add-pages',
}: Props ) {
	const { canUpdate, isEnabled } = useSelect(
		( select ) => {
			const { canUser, getEditedEntityRecord } = select( coreStore );
			const record = getEditedEntityRecord(
				'postType',
				'wp_navigation',
				menuId
			) as NavigationMenuRecord | undefined;
			return {
				canUpdate: !! canUser( 'update', {
					kind: 'postType',
					name: 'wp_navigation',
					id: menuId,
				} ),
				isEnabled: !! record?.meta?.[ META_KEY ],
			};
		},
		[ menuId ]
	);
	const { editEntityRecord } = useDispatch( coreStore );

	if ( ! canUpdate ) {
		return null;
	}

	const setEnabled = ( value: boolean ) => {
		editEntityRecord( 'postType', 'wp_navigation', menuId, {
			meta: { [ META_KEY ]: value },
		} );
	};

	return (
		<div className={ className }>
			<SwitchControl
				label={ __( 'Auto add new pages' ) }
				description={ __(
					'Pages published from now on are added to this menu. Existing pages are not.'
				) }
				checked={ isEnabled }
				onCheckedChange={ setEnabled }
			/>
		</div>
	);
}
