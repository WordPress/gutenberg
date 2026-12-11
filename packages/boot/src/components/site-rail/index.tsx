import clsx from 'clsx';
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
		<RailGroup label={ __( 'Site editor' ) } isLast>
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
						rail.onChangeView( rail.openViewId === id ? null : id )
					}
				/>
			) ) }
		</RailGroup>
	);
}

/**
 * The rail at the start of the page: the documents that were edited at the
 * top, for going back to editing one, and the site editor's sections at the
 * bottom. The way out to wp-admin is in the menu above it, in the admin bar.
 *
 * The rail is part of the page's chrome, with the admin bar above it. While
 * the editor is being used an edge sets it apart from the editor. While a
 * section is open the chrome frames the section and the editor's preview,
 * and the rail has no edge.
 *
 * @param props             Component props.
 * @param props.rail        The rail.
 * @param props.hasSections Whether the rail lists the site editor's
 *                          sections: the page shows the editor, which is
 *                          where they open, and was opened to edit the site.
 * @param props.isFramed    Whether a section is open, framed by the chrome.
 */
export default function SiteRail( {
	rail,
	hasSections,
	isFramed,
}: {
	rail: Rail;
	hasSections: boolean;
	isFramed: boolean;
} ) {
	return (
		<NavigableRegion
			id={ RAIL_ID }
			className={ clsx( styles.rail, isFramed && styles[ 'is-framed' ] ) }
			ariaLabel={ __( 'Editor sections' ) }
		>
			<RecentGroup rail={ rail } />
			{ hasSections && <SectionsGroup rail={ rail } /> }
		</NavigableRegion>
	);
}
