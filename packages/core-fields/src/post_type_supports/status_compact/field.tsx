import type { FieldsScriptParts } from '../../types';
import { fieldExtensions as status } from '../status/field';
import type { PostWithStatus } from '../status/types';
import StatusCompactEdit from './edit';

/**
 * The JavaScript parts of the compact status field: those of the status
 * field, with a select for `Edit`. Its data is in `field.php`.
 */
export const fieldExtensions: FieldsScriptParts< PostWithStatus >[ string ] = {
	...status,
	Edit: StatusCompactEdit,
};
