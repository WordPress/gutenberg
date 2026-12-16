import { __ } from '@wordpress/i18n';
import { NavigableRegion } from '@wordpress/admin-ui';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import type { useRail } from '../rail';
import { RAIL_ID, getViewItemId } from './constants';
import { RailGroup, tooltipPositioner } from './items';
import RecentGroup from './recent-group';
import SaveItem from './save-item';
import { useSections } from './use-sections';
import styles from './style.module.scss';

type Rail = NonNullable< ReturnType< typeof useRail > >;

/**
 * The site editor's sections. Each one opens in a panel between the rail and
 * the editor.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
function SectionsGroup( { rail }: { rail: Rail } ) {
	const sections = useSections( rail.views );
	return (
		<RailGroup label={ __( 'Site editor' ) } className={ styles.sections }>
			{ sections.map( ( { id, label, icon } ) => (
				<IconButton
					key={ id }
					id={ getViewItemId( id ) }
					icon={ icon }
					label={ label }
					size="compact"
					variant="minimal"
					tone="neutral"
					aria-pressed={ rail.openViewId === id }
					positioner={ tooltipPositioner }
					onClick={ () =>
						rail.openViewId === id
							? rail.onCloseView()
							: rail.onChangeView( id )
					}
				/>
			) ) }
		</RailGroup>
	);
}

/**
 * The site editor's navigation, kept on screen as a rail at the start of the
 * page: the documents that were edited, for going back to editing one, at its
 * top, and the site editor's sections at its bottom. Under these, and at the
 * very end, is the button that saves what was changed in any of them. The
 * menu above it, in the admin bar, holds the same two, shows and hides the
 * rail, and has the way out to wp-admin.
 *
 * The rail is part of the page's chrome, as dark as the admin bar above it.
 * The chrome frames the editor and an open section's panel.
 *
 * @param props             Component props.
 * @param props.rail        The rail.
 * @param props.hasSections Whether the rail lists the site editor's
 *                          sections: the page shows the editor, which is
 *                          where they open.
 */
export default function SiteRail( {
	rail,
	hasSections,
}: {
	rail: Rail;
	hasSections: boolean;
} ) {
	return (
		<NavigableRegion
			id={ RAIL_ID }
			className={ styles.rail }
			ariaLabel={ __( 'Site editor navigation' ) }
		>
			<RecentGroup rail={ rail } />
			{ hasSections && <SectionsGroup rail={ rail } /> }
			<SaveItem />
		</NavigableRegion>
	);
}
