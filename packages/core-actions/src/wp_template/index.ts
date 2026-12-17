/**
 * Script module of the `wp_template` collection:
 * `@wordpress/core-actions/wp_template`.
 *
 * The actions templates have on top of the defaults. Its default export maps
 * the id of each action to its JavaScript parts, which the client merges into
 * the action the server registers, see the `post_type_supports` module.
 */

import type { ActionScriptParts } from '../shared/types';
import deactivateTemplate from './deactivate-template/action';
import activateTemplate from './activate-template/action';

export type { TemplateWithStatus } from './set-active';

const actions = {
	'deactivate-template': deactivateTemplate,
	'activate-template': activateTemplate,
} satisfies Record< string, ActionScriptParts< any > >;

export default actions;
