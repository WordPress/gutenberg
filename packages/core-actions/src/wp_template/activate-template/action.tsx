import type { ActionScriptParts } from '../../shared/types';
import {
	canChangeTemplateStatus,
	setTemplatesActive,
	type TemplateWithStatus,
} from '../set-templates-active';

/**
 * The "Activate" action, for templates: it applies to the inactive templates,
 * which the template hierarchy uses again once activated.
 */
const activateTemplate: ActionScriptParts< TemplateWithStatus > = {
	isEligible( item ) {
		return canChangeTemplateStatus( item ) && item.is_active === false;
	},
	async callback( templates, { registry, onActionPerformed } ) {
		await setTemplatesActive(
			registry,
			templates,
			true,
			onActionPerformed
		);
	},
};

/**
 * The JavaScript parts of the action activating templates; its data is
 * registered on the server.
 */
export default activateTemplate;
