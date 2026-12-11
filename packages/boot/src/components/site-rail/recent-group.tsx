import type { ComponentProps } from 'react';
import { forwardRef } from '@wordpress/element';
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
import type { useRail } from '../rail';
import { RailGroup, tooltipPositioner } from './items';
import OpenDocument from './open-document';
import { useRecentDocuments } from './use-recent-documents';
import styles from './style.module.scss';

const { createLink } = unlock( routePrivateApis );

type Rail = NonNullable< ReturnType< typeof useRail > >;

/**
 * The router marks a link to the open route as the current page. In the rail
 * that mark means the document is being edited, which it isn't while a
 * section is open, so the rail decides it.
 */
const DocumentLink = forwardRef<
	HTMLAnchorElement,
	ComponentProps< typeof ButtonLink > & { isSelected?: boolean }
>( ( { isSelected, ...props }, ref ) => {
	return (
		<ButtonLink
			{ ...props }
			ref={ ref }
			aria-current={ isSelected ? 'page' : undefined }
		/>
	);
} );

/**
 * A link that looks like the rail's buttons and opens a route in the editor,
 * without leaving the page.
 */
const RouterButtonLink = createLink( DocumentLink );

const POST_TYPE_ICONS: Record< string, React.JSX.Element > = {
	page,
	post: pin,
	wp_template: layout,
	wp_template_part: symbolFilled,
	wp_block: symbol,
	wp_navigation: navigation,
};

/**
 * The documents that were edited, for going back to editing them, and after
 * them a button that opens any other. The open one is marked while it is
 * being edited, and none is while a section is open: choosing one then
 * closes the section and edits the document.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
export default function RecentGroup( { rail }: { rail: Rail } ) {
	const documents = useRecentDocuments();
	const isEditing = ! rail.openViewId;

	return (
		<RailGroup label={ __( 'Documents' ) }>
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
								isSelected={ isCurrent && isEditing }
								onClick={ () => {
									if ( ! isEditing ) {
										rail.onChangeView( null );
									}
								} }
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
			<OpenDocument rail={ rail } documents={ documents } />
		</RailGroup>
	);
}
