import { Button as WCButton } from '@wordpress/components';
import { createPortal } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ErrorNotice } from './error-notice';
import { useSetCurrent } from './use-set-current';
import { VersionList } from './version-list';
import type { ImageVersion } from '../types';

interface GridVersionsProps {
	versions: ImageVersion[];
	selectedId: number;
	/** Element next to the Edit Image button that holds the main action. */
	actionsElement: HTMLElement;
	onSelect: ( id: number ) => void;
	onCurrentChange: ( versions: ImageVersion[], id: number ) => void;
}

/**
 * The versions of an image in the grid view's Attachment details.
 *
 * @param props
 * @param props.versions
 * @param props.selectedId
 * @param props.actionsElement
 * @param props.onSelect
 * @param props.onCurrentChange
 */
export function GridVersions( {
	versions,
	selectedId,
	actionsElement,
	onSelect,
	onCurrentChange,
}: GridVersionsProps ) {
	const { isBusy, error, setCurrent } = useSetCurrent( onCurrentChange );
	const selected = versions.find( ( { id } ) => id === selectedId );

	return (
		<section className="media-library-versions">
			{ selected?.canSetCurrent &&
				! selected.isCurrent &&
				createPortal(
					<WCButton
						variant="primary"
						__next40pxDefaultSize
						accessibleWhenDisabled
						disabled={ isBusy }
						isBusy={ isBusy }
						onClick={ () => setCurrent( selectedId ) }
					>
						{ __( 'Set as current version' ) }
					</WCButton>,
					actionsElement
				) }
			<h2>{ __( 'Versions' ) }</h2>
			<p>
				{ __(
					'Select a version to view it. The current version is the one shown in the Media Library.'
				) }
			</p>
			{ error && <ErrorNotice message={ error } /> }
			<VersionList
				versions={ versions }
				selectedId={ selectedId }
				onSelect={ onSelect }
			/>
		</section>
	);
}
