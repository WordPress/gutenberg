import type { ComponentProps } from 'react';
import { forwardRef } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { privateApis as routePrivateApis } from '@wordpress/route';
import {
	// The rail is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	ButtonLink,
	Tooltip,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import type { useRail } from '../rail';
import { getMenuTrigger } from './admin-bar';
import { getDocumentIcon } from './document-icon';
import { RailGroup, tooltipPositioner } from './items';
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

/**
 * The documents that were edited, for going back to editing them. The open
 * one is marked while it is being edited, and none is while a section is
 * open: choosing one then closes the section and edits the document. The ones
 * with changes that aren't saved have a dot.
 *
 * @param props      Component props.
 * @param props.rail The rail.
 */
export default function RecentGroup( { rail }: { rail: Rail } ) {
	const documents = useRecentDocuments();
	const isEditing = ! rail.openViewId;

	if ( ! documents.length ) {
		return null;
	}

	return (
		<RailGroup label={ __( 'Documents' ) }>
			{ documents.map(
				( { key, postType, title, to, isCurrent, isUnsaved } ) => {
					const label = isUnsaved
						? sprintf(
								/* translators: %s: The document's title. */
								__( '%s (unsaved changes)' ),
								title
							)
						: title;
					return (
						<Tooltip.Root key={ key }>
							<Tooltip.Trigger
								render={
									<RouterButtonLink
										className={ styles.link }
										to={ to }
										size="compact"
										variant="minimal"
										tone="neutral"
										aria-label={ label }
										isSelected={ isCurrent && isEditing }
										onClick={ () => {
											if ( ! isEditing ) {
												// A hidden rail goes away with the
												// section, and this link with it.
												if ( ! rail.isPinned ) {
													getMenuTrigger()?.focus();
												}
												rail.onChangeView( null );
											}
										} }
									/>
								}
							>
								<ButtonLink.Icon
									icon={ getDocumentIcon( postType ) }
								/>
								{ isUnsaved && (
									<span className={ styles.dot } />
								) }
							</Tooltip.Trigger>
							<Tooltip.Popup positioner={ tooltipPositioner }>
								{ label }
							</Tooltip.Popup>
						</Tooltip.Root>
					);
				}
			) }
		</RailGroup>
	);
}
