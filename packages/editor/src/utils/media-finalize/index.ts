import apiFetch from '@wordpress/api-fetch';
import type { Attachment as CoreDataAttachment } from '@wordpress/core-data';
import {
	transformAttachment,
	type RestAttachment,
	type SubSizeData,
} from '@wordpress/media-utils';
import { receiveFinalizedAttachment } from '../media-upload/finalized-attachments';

export default async function mediaFinalize(
	id: number | string,
	subSizes: SubSizeData[] = []
) {
	const response = await apiFetch< RestAttachment | undefined >( {
		path: `/wp/v2/media/${ id }/finalize`,
		method: 'POST',
		data: { sub_sizes: subSizes },
	} );

	if ( ! response ) {
		return undefined;
	}

	await receiveFinalizedAttachment(
		response as Partial< CoreDataAttachment >
	);

	// Returning the post-finalize attachment lets callers refresh the block
	// URL (via onChange) so it points at the scaled file and srcset matches.
	return transformAttachment( response );
}
