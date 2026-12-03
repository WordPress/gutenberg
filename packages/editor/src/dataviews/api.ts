import deprecated from '@wordpress/deprecated';
import type { Action, Field } from '@wordpress/dataviews';

/*
 * The functions below keep their parameters so an existing call still type
 * checks, and ignore them.
 */
/* eslint-disable @typescript-eslint/no-unused-vars */

/**
 * Has no effect: every action of an entity is registered on the server.
 *
 * Register the action in PHP on the `wp_entity_actions_api_init` action instead,
 * with a script module for the parts PHP cannot serialize (`callback`,
 * `RenderModal`, `isEligible`…).
 *
 * @deprecated since Gutenberg 24.3. Register the action in PHP on the
 *             `wp_entity_actions_api_init` action instead, with a script module for
 *             its JavaScript parts.
 *
 * @param      kind   Entity kind.
 * @param      name   Entity name.
 * @param      config Action configuration.
 */
export function registerEntityAction< Item >(
	kind: string,
	name: string,
	config: Action< Item >
) {
	deprecated( 'wp.editor.registerEntityAction', {
		since: '24.3',
		plugin: 'Gutenberg',
		alternative: 'the `wp_entity_actions_api_init` PHP action',
	} );
}

/**
 * Has no effect: every action of an entity is registered on the server.
 *
 * Unregister the action in PHP on the `wp_entity_actions_api_init` action instead.
 *
 * @deprecated since Gutenberg 24.3. Unregister the action in PHP on the
 *             `wp_entity_actions_api_init` action instead.
 *
 * @param      kind     Entity kind.
 * @param      name     Entity name.
 * @param      actionId Action ID.
 */
export function unregisterEntityAction(
	kind: string,
	name: string,
	actionId: string
) {
	deprecated( 'wp.editor.unregisterEntityAction', {
		since: '24.3',
		plugin: 'Gutenberg',
		alternative: 'the `wp_entity_actions_api_init` PHP action',
	} );
}

/**
 * Has no effect: the fields of an entity are registered on the server.
 *
 * Register the field in PHP, with `wp_register_entity_fields()` on the
 * `wp_entity_fields_api_init` action, and with a script module for the parts
 * PHP cannot serialize (`render`, `Edit`, `getElements`…).
 *
 * @deprecated since Gutenberg 24.3. Register the field in PHP with
 *             `wp_register_entity_fields()` instead.
 *
 * @param      kind   Entity kind.
 * @param      name   Entity name.
 * @param      config Field configuration.
 */
export function registerEntityField< Item >(
	kind: string,
	name: string,
	config: Field< Item >
) {
	deprecated( 'wp.editor.registerEntityField', {
		since: '24.3',
		plugin: 'Gutenberg',
		alternative: 'wp_register_entity_fields() in PHP',
	} );
}

/**
 * Has no effect: the fields of an entity are registered on the server.
 *
 * Unregister the field in PHP, with `wp_unregister_entity_fields()` on the
 * `wp_entity_fields_api_init` action.
 *
 * @deprecated since Gutenberg 24.3. Unregister the field in PHP with
 *             `wp_unregister_entity_fields()` instead.
 *
 * @param      kind    Entity kind.
 * @param      name    Entity name.
 * @param      fieldId Field ID.
 */
export function unregisterEntityField(
	kind: string,
	name: string,
	fieldId: string
) {
	deprecated( 'wp.editor.unregisterEntityField', {
		since: '24.3',
		plugin: 'Gutenberg',
		alternative: 'wp_unregister_entity_fields() in PHP',
	} );
}

/* eslint-enable @typescript-eslint/no-unused-vars */
