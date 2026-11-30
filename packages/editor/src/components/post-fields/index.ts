import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { unlock } from '../../lock-unlock';

/**
 * Hook to get the fields for a post (BasePost or BasePostWithEmbeddedAuthor).
 */
const { usePostFields } = unlock( coreDataPrivateApis );

export default usePostFields;
