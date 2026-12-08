import { useSelect } from '@wordpress/data';
import { store as blockDirectoryStore } from '../../store';
import type { DownloadableBlockNoticeProps } from './types';

export const DownloadableBlockNotice = ( {
	block,
}: DownloadableBlockNoticeProps ) => {
	const errorNotice = useSelect(
		( select ) =>
			select( blockDirectoryStore ).getErrorNoticeForBlock( block.id ),
		[ block ]
	);

	if ( ! errorNotice ) {
		return null;
	}

	return (
		<div className="block-directory-downloadable-block-notice">
			<div className="block-directory-downloadable-block-notice__content">
				{ errorNotice.message }
			</div>
		</div>
	);
};

export default DownloadableBlockNotice;
