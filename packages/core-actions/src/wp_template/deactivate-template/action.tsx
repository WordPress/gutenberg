import type { ActionScriptParts } from '../../shared/types';
import {
	canChangeTemplateStatus,
	setTemplatesActive,
	type TemplateWithStatus,
} from '../set-templates-active';

/**
 * The "Deactivate" action, for templates: it applies to the active templates
 * other than `index`. An inactive template is
 * skipped by the template hierarchy, so the next template renders the
 * requests it would render.
 */
const deactivateTemplate: ActionScriptParts< TemplateWithStatus > = {
	isEligible( item ) {
		return canChangeTemplateStatus( item ) && item.is_active === true;
	},
	async callback( templates, { registry, onActionPerformed } ) {
		await setTemplatesActive(
			registry,
			templates,
			false,
			onActionPerformed
		);
	},
};

/**
 * The JavaScript parts of the action deactivating templates; its data is
 * registered on the server.
 */
export default deactivateTemplate;
