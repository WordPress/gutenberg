import type { ActionScriptParts } from '../../shared/types';
import { canChangeStatus, setActive } from '../set-active';
import type { TemplateWithStatus } from '../set-active';

/**
 * The JavaScript parts of the action deactivating templates; its data is in
 * `action.php`.
 */
const deactivateTemplate: ActionScriptParts< TemplateWithStatus > = {
	isEligible: ( item ) => canChangeStatus( item ) && item.is_active === true,
	callback: ( items, { registry, onActionPerformed } ) =>
		setActive( registry, items, false, onActionPerformed ),
};

export default deactivateTemplate;
