import { privateApis as coreDataPrivateApis } from '@wordpress/core-data';
import { unlock } from '../../lock-unlock';

export const { usePostActions } = unlock( coreDataPrivateApis );
