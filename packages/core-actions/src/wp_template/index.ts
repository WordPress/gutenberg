/**
 * Script module of the `wp_template` collection:
 * `@wordpress/core-actions/wp_template`.
 *
 * The actions deactivating and activating templates. They are registered by
 * the Gutenberg plugin while its `gutenberg-template-deactivation` experiment
 * is enabled, see lib/experimental/template-deactivation.php. Its default
 * export maps the id of each action to its JavaScript parts, which the client
 * merges into the action the server registers, see the `post_type_supports`
 * module.
 */

import type { ActionScriptParts } from '../shared/types';
import deactivateTemplate from './deactivate-template/action';
import activateTemplate from './activate-template/action';

const actions = {
	'deactivate-template': deactivateTemplate,
	'activate-template': activateTemplate,
} satisfies Record< string, ActionScriptParts< any > >;

export default actions;
