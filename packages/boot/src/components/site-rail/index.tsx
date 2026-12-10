import { __ } from '@wordpress/i18n';
import { NavigableRegion } from '@wordpress/admin-ui';
import { ThemeProvider } from '@wordpress/theme';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	IconButton,
} from '@wordpress/ui';
import type { useRail } from '../rail';
import { CONTENT_COLOR } from '../root/content-color';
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
 * @param props           Component props.
 * @param props.rail      The rail.
 * @param props.hasEditor Whether the page shows the editor, which is where
 *                        the sections open.
 */
export default function SiteRail( {
	rail,
	hasEditor,
}: {
	rail: Rail;
	hasEditor: boolean;
} ) {
	return (
		<ThemeProvider color={ CONTENT_COLOR }>
			<NavigableRegion
				id={ RAIL_ID }
				className={ styles.rail }
				ariaLabel={ __( 'Editor sections' ) }
			>
				<RecentGroup rail={ rail } />
				{ hasEditor && <SectionsGroup rail={ rail } /> }
			</NavigableRegion>
		</ThemeProvider>
	);
}
