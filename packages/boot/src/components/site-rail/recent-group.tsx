import { __ } from '@wordpress/i18n';
import {
	layout,
	navigation,
	page,
	pin,
	symbol,
	symbolFilled,
} from '@wordpress/icons';
import { privateApis as routePrivateApis } from '@wordpress/route';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	ButtonLink,
	Tooltip,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { RailGroup, tooltipPositioner } from './items';
import { useRecentDocuments } from './use-recent-documents';
import styles from './style.module.scss';

const { createLink } = unlock( routePrivateApis );

/**
 * A link that looks like the rail's buttons and opens a route in the editor,
 * without leaving the page.
 */
const RouterButtonLink = createLink( ButtonLink );

const POST_TYPE_ICONS: Record< string, React.JSX.Element > = {
	page,
	post: pin,
	wp_template: layout,
	wp_template_part: symbolFilled,
	wp_block: symbol,
	wp_navigation: navigation,
};

/**
 * The open document, then the ones most recently edited on the site, for
 * jumping back into them. Each opens in the editor.
 */
export default function RecentGroup() {
	const documents = useRecentDocuments();

	if ( ! documents.length ) {
		return null;
	}

	return (
		<RailGroup label={ __( 'Recently edited' ) }>
			{ documents.map( ( { key, postType, title, to, isCurrent } ) => (
				<Tooltip.Root key={ key }>
					<Tooltip.Trigger
						render={
							<RouterButtonLink
								className={ styles.link }
								to={ to }
								size="compact"
								variant="minimal"
								tone="neutral"
								aria-label={ title }
								aria-current={ isCurrent ? 'page' : undefined }
							/>
						}
					>
						<ButtonLink.Icon
							icon={ POST_TYPE_ICONS[ postType ] ?? page }
						/>
					</Tooltip.Trigger>
					<Tooltip.Popup positioner={ tooltipPositioner }>
						{ title }
					</Tooltip.Popup>
				</Tooltip.Root>
			) ) }
		</RailGroup>
	);
}
