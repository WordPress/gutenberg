import type { ActionScriptParts } from '../../shared/types';
import { canChangeStatus, setActive } from '../set-active';
import type { TemplateWithStatus } from '../set-active';

/**
 * The JavaScript parts of the action activating templates; its data is in
 * `action.php`.
 */
const activateTemplate: ActionScriptParts< TemplateWithStatus > = {
	isEligible: ( item ) => canChangeStatus( item ) && item.is_active === false,
	callback: ( items, { registry, onActionPerformed } ) =>
		setActive( registry, items, true, onActionPerformed ),
};

export default activateTemplate;
