import { Button as WCButton } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import type { ImageVersion } from '../types';

interface VersionListProps {
	versions: ImageVersion[];
	/** The version being shown, if the surface shows one. */
	selectedId?: number;
	/** Shows a version in place. Without it, versions link to their edit screen. */
	onSelect?: ( id: number ) => void;
	/** Adds a button to each version that makes it the current one. */
	onSetCurrent?: ( id: number ) => void;
	isBusy?: boolean;
}

export function VersionList( {
	versions,
	selectedId,
	onSelect,
	onSetCurrent,
	isBusy = false,
}: VersionListProps ) {
	return (
		<ul className="media-library-versions__list">
			{ versions.map( ( version ) => {
				const isSelected = version.id === selectedId;
				const className = 'media-library-versions__item-link';
				const content = (
					<>
						<span className="media-library-versions__thumbnail">
							<img src={ version.thumbnail } alt="" />
						</span>
						<span className="media-library-versions__label">
							<strong>{ version.label }</strong>{ ' ' }
							{ version.isCurrent && (
								<Badge intent="informational">
									{ __( 'Current' ) }
								</Badge>
							) }
						</span>
						{ version.width > 0 && version.height > 0 && (
							<span className="media-library-versions__meta">
								{ sprintf(
									/* translators: 1: Image width in pixels. 2: Image height in pixels. */
									__( '%1$d × %2$d' ),
									version.width,
									version.height
								) }
							</span>
						) }
						<span className="media-library-versions__meta">
							{ version.date }
						</span>
					</>
				);

				return (
					<li
						key={ version.id }
						className="media-library-versions__item"
					>
						{ onSelect || ! version.editLink ? (
							<button
								type="button"
								className={ className }
								aria-current={ isSelected ? 'true' : undefined }
								data-version-id={ version.id }
								disabled={ ! onSelect }
								onClick={ () => onSelect?.( version.id ) }
							>
								{ content }
							</button>
						) : (
							<a
								className={ className }
								aria-current={ isSelected ? 'page' : undefined }
								href={ version.editLink }
							>
								{ content }
							</a>
						) }
						{ onSetCurrent &&
							version.canSetCurrent &&
							! version.isCurrent && (
								<WCButton
									size="small"
									variant="secondary"
									accessibleWhenDisabled
									disabled={ isBusy }
									aria-label={ sprintf(
										/* translators: %s: Version name, for example "Edit 2" or "Original". */
										__( 'Set as current version: %s' ),
										version.label
									) }
									onClick={ () => onSetCurrent( version.id ) }
								>
									{ __( 'Set as current' ) }
								</WCButton>
							) }
					</li>
				);
			} ) }
		</ul>
	);
}
