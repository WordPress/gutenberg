import { speak } from '@wordpress/a11y';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { ErrorNotice } from './error-notice';
import { useSetCurrent } from './use-set-current';
import { VersionList } from './version-list';
import type { ImageVersion } from '../types';

interface EditScreenVersionsProps {
	versions: ImageVersion[];
	imageId: number;
}

/**
 * The Versions box of the Edit Media screen.
 *
 * @param props
 * @param props.versions
 * @param props.imageId
 */
export function EditScreenVersions( {
	versions: initialVersions,
	imageId,
}: EditScreenVersionsProps ) {
	const [ versions, setVersions ] = useState( initialVersions );
	const { isBusy, error, setCurrent } = useSetCurrent( ( newVersions ) => {
		setVersions( newVersions );
		speak( __( 'Current version updated.' ) );
	} );

	return (
		<div className="media-library-versions">
			<p>
				{ __(
					'Select a version to edit it. The current version is the one shown in the Media Library.'
				) }
			</p>
			{ error && <ErrorNotice message={ error } /> }
			<VersionList
				versions={ versions }
				selectedId={ imageId }
				onSetCurrent={ setCurrent }
				isBusy={ isBusy }
			/>
		</div>
	);
}
