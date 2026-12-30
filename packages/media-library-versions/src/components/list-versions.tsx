import { Button as WCButton } from '@wordpress/components';
import { createPortal, useEffect, useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { backup } from '@wordpress/icons';
import { getEditCountLabel } from '../utils';
import { ErrorNotice } from './error-notice';
import { useSetCurrent } from './use-set-current';
import { VersionList } from './version-list';
import type { ImageVersion } from '../types';

interface ListVersionsProps {
	versions: ImageVersion[];
	imageId: number;
	/** The list table row of the image. */
	row: HTMLTableRowElement;
	onCurrentChange: () => void;
}

/**
 * The Versions column of the list view: a toggle that opens the versions in a
 * row below the image.
 *
 * @param props
 * @param props.versions
 * @param props.imageId
 * @param props.row
 * @param props.onCurrentChange
 */
export function ListVersions( {
	versions,
	imageId,
	row,
	onCurrentChange,
}: ListVersionsProps ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const { isBusy, error, setCurrent } = useSetCurrent( onCurrentChange );
	const panelId = useId();
	const [ panelRow ] = useState( () => {
		const element = document.createElement( 'tr' );
		element.className = 'media-library-versions-row';
		return element;
	} );
	const title =
		versions.find( ( { id } ) => id === imageId )?.title ||
		__( '(no title)' );

	useEffect( () => {
		if ( ! isOpen ) {
			return;
		}

		// Two rows, so the striping of the rows below doesn't flip.
		const spacer = document.createElement( 'tr' );
		spacer.hidden = true;
		row.after( spacer, panelRow );

		return () => {
			spacer.remove();
			panelRow.remove();
		};
	}, [ isOpen, panelRow, row ] );

	return (
		<>
			<WCButton
				className="media-library-versions-toggle"
				icon={ backup }
				size="small"
				variant="tertiary"
				aria-expanded={ isOpen }
				aria-controls={ isOpen ? panelId : undefined }
				onClick={ () => setIsOpen( ! isOpen ) }
			>
				{ getEditCountLabel( versions ) }
			</WCButton>
			{ isOpen &&
				createPortal(
					<td colSpan={ row.cells.length } id={ panelId }>
						<section
							className="media-library-versions"
							aria-label={ sprintf(
								/* translators: %s: Image title. */
								__( 'Versions of “%s”' ),
								title
							) }
						>
							<p>
								{ __(
									'Select a version to edit it. The current version is the one shown in the Media Library.'
								) }
							</p>
							{ error && <ErrorNotice message={ error } /> }
							<VersionList
								versions={ versions }
								onSetCurrent={ setCurrent }
								isBusy={ isBusy }
							/>
						</section>
					</td>,
					panelRow
				) }
		</>
	);
}
