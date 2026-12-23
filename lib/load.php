<?php
/**
 * Load API functions, register scripts and actions, etc.
 *
 * @package gutenberg
 */

if ( ! defined( 'ABSPATH' ) ) {
	die( 'Silence is golden.' );
}

define( 'IS_GUTENBERG_PLUGIN', true );

require_once __DIR__ . '/init.php';
require_once __DIR__ . '/upgrade.php';

// Load auto-generated build registration.
$build_registration = plugin_dir_path( __DIR__ ) . 'build/build.php';
if ( file_exists( $build_registration ) ) {
	require_once $build_registration;
}

// Define version constant for backwards compatibility.
// The constants.php file returns an array but doesn't define constants to avoid conflicts.
$constants_file = plugin_dir_path( __DIR__ ) . 'build/constants.php';
if ( file_exists( $constants_file ) && ! defined( 'GUTENBERG_VERSION' ) ) {
	$build_constants = require $constants_file;
	define( 'GUTENBERG_VERSION', $build_constants['version'] );
}

/**
 * Checks whether the Gutenberg experiment is enabled.
 *
 * @since 6.7.0
 *
 * @param string $name The name of the experiment.
 *
 * @return bool True when the experiment is enabled.
 */
function gutenberg_is_experiment_enabled( $name ) {
	$experiments = get_option( 'gutenberg-experiments' );

	if ( is_array( $experiments ) && array_key_exists( $name, $experiments ) ) {
		return ! empty( $experiments[ $name ] );
	}

	return gutenberg_get_experiment_default( $name );
}

/**
 * Returns the state of an experiment on a site that has not made a choice about
 * it on the Experiments screen.
 *
 * Experiments start out off. One that is being rolled out to every site is on
 * by default instead, and unticking its checkbox turns it back off.
 *
 * @since 24.2.0
 *
 * @param string $name The name of the experiment.
 *
 * @return bool True when the experiment is on by default.
 */
function gutenberg_get_experiment_default( $name ) {
	switch ( $name ) {
		case 'gutenberg-react-19':
			return ! gutenberg_has_react_19_incompatible_extension();

		/*
		 * On by default on this combined testing branch only, so testers get
		 * the feature without visiting the Experiments screen first. On the
		 * reviewable stack (#80427 and up) it is off by default.
		 */
		case 'gutenberg-suggestion-mode':
			return true;

		default:
			return false;
	}
}

// These files only need to be loaded if within a rest server instance.
// which this class will exist if that is the case.
if ( class_exists( 'WP_REST_Controller' ) ) {
	if ( ! class_exists( 'WP_REST_Block_Editor_Settings_Controller' ) ) {
		require_once __DIR__ . '/experimental/class-wp-rest-block-editor-settings-controller.php';
	}


	// WordPress 7.1 compat.
	require __DIR__ . '/compat/wordpress-7.1/class-gutenberg-rest-attachments-controller-7-1.php';
	require __DIR__ . '/compat/wordpress-7.1/class-gutenberg-view-config-data.php';
	require __DIR__ . '/compat/wordpress-7.1/view-config-api.php';
	require __DIR__ . '/compat/wordpress-7.1/class-gutenberg-rest-view-config-controller-7-1.php';
	require __DIR__ . '/compat/wordpress-7.1/notes-mentions.php';
	require __DIR__ . '/compat/wordpress-7.1/class-wp-icon-collections-registry.php';
	require __DIR__ . '/compat/wordpress-7.1/class-wp-rest-icon-collections-controller.php';
	require __DIR__ . '/compat/wordpress-7.1/rest-api.php';
	require __DIR__ . '/compat/wordpress-7.1/block-bindings.php';
	require __DIR__ . '/compat/wordpress-7.1/query-block.php';
	require __DIR__ . '/compat/wordpress-7.1/block-comments.php';

	// WordPress 7.2 compat.
	require __DIR__ . '/compat/wordpress-7.2/block-bindings.php';
	require __DIR__ . '/compat/wordpress-7.2/class-gutenberg-rest-templates-controller-7-2.php';
	require __DIR__ . '/compat/wordpress-7.2/view-config-api.php';
	require __DIR__ . '/compat/wordpress-7.2/class-gutenberg-rest-view-config-controller-7-2.php';
	require __DIR__ . '/compat/wordpress-7.2/note-reactions.php';
	require __DIR__ . '/compat/wordpress-7.2/class-gutenberg-rest-comment-controller-7-2.php';
	require __DIR__ . '/compat/wordpress-7.2/rest-api.php';
	require __DIR__ . '/compat/wordpress-7.2/edit-root-attachment.php';
	require __DIR__ . '/compat/wordpress-7.2/notes.php';
	require __DIR__ . '/compat/wordpress-7.2/entity-utils.php';
	require __DIR__ . '/compat/wordpress-7.2/class-wp-entity-fields-registry.php';
	require __DIR__ . '/compat/wordpress-7.2/entity-fields-api.php';
	require __DIR__ . '/compat/wordpress-7.2/preload.php';
	require __DIR__ . '/compat/wordpress-7.2/class-gutenberg-rest-entity-fields-controller-7-2.php';
	require __DIR__ . '/compat/wordpress-7.2/class-wp-entity-actions-registry.php';
	require __DIR__ . '/compat/wordpress-7.2/entity-actions-api.php';
	require __DIR__ . '/compat/wordpress-7.2/class-gutenberg-rest-entity-actions-controller-7-2.php';

	// WordPress 7.3 compat.
	require __DIR__ . '/compat/wordpress-7.3/view-config-api.php';
	require __DIR__ . '/compat/wordpress-7.3/class-gutenberg-rest-view-config-controller-7-3.php';
	require __DIR__ . '/compat/wordpress-7.3/rest-api.php';
	// Suggestion mode is always loaded and gates itself on the
	// `gutenberg-suggestion-mode` experiment: without it REST refuses
	// suggestion writes and the save pass does not run. The render filters
	// are not gated, so a proposal already in a post's content stays hidden
	// from visitors whatever the experiment says.
	require __DIR__ . '/compat/wordpress-7.3/block-suggestions.php';
	// Extends the 7.2 comment controller, so it loads after it.
	require __DIR__ . '/compat/wordpress-7.3/class-gutenberg-rest-comment-controller-7-3.php';
	require __DIR__ . '/compat/wordpress-7.3/suggestion-status.php';
	require __DIR__ . '/compat/wordpress-7.3/class-gutenberg-suggestion-marker-processor.php';
	require __DIR__ . '/compat/wordpress-7.3/class-gutenberg-suggestion-block-scanner.php';
	require __DIR__ . '/compat/wordpress-7.3/class-gutenberg-suggestion-content.php';
	require __DIR__ . '/compat/wordpress-7.3/class-gutenberg-suggestion-reconciler.php';
	require __DIR__ . '/compat/wordpress-7.3/suggestion-reconciliation.php';

	// Real-time collaboration.
	require __DIR__ . '/experimental/collaboration/class-gutenberg-rest-autosaves-controller.php';
	require __DIR__ . '/experimental/collaboration/rest-api.php';
	require __DIR__ . '/experimental/collaboration/collaboration.php';

	// Plugin specific code.
	require_once __DIR__ . '/class-wp-rest-global-styles-controller-gutenberg.php';
	require_once __DIR__ . '/class-wp-rest-edit-site-export-controller-gutenberg.php';
	require_once __DIR__ . '/class-wp-icon-collections-registry-gutenberg.php';
	require_once __DIR__ . '/class-wp-rest-icon-collections-controller-gutenberg.php';
	require_once __DIR__ . '/class-wp-icons-registry-gutenberg.php';
	require_once __DIR__ . '/class-wp-rest-icons-controller-gutenberg.php';
	require_once __DIR__ . '/class-wp-entity-fields-registry-gutenberg.php';
	require_once __DIR__ . '/class-wp-entity-actions-registry-gutenberg.php';
	require_once __DIR__ . '/rest-api.php';

	require_once __DIR__ . '/experimental/rest-api.php';

	require_once __DIR__ . '/experimental/class-gutenberg-hierarchical-sort.php';
}

require_once __DIR__ . '/remove-core-enqueue-scripts.php';
require_once __DIR__ . '/experimental/editor-settings.php';
require_once __DIR__ . '/experimental/rest-api-overrides.php';

// Gutenberg plugin compat.
require __DIR__ . '/compat/plugin/edit-site-routes-backwards-compat.php';
require __DIR__ . '/compat/plugin/fonts.php';
require __DIR__ . '/compat/plugin/connectors.php';


// WordPress 7.1 compat.
require __DIR__ . '/compat/wordpress-7.1/admin-bar.php';
require __DIR__ . '/compat/wordpress-7.1/blocks.php';
require __DIR__ . '/compat/wordpress-7.1/kses.php';
require __DIR__ . '/compat/wordpress-7.1/media.php';
require __DIR__ . '/compat/wordpress-7.1/icons.php';

// WordPress 7.2 compat.
require __DIR__ . '/compat/wordpress-7.2/kses.php';
require __DIR__ . '/compat/wordpress-7.2/media.php';
require __DIR__ . '/compat/wordpress-7.2/post.php';

// WordPress 7.3 compat.
require __DIR__ . '/compat/wordpress-7.3/admin-color-schemes.php';
require __DIR__ . '/compat/wordpress-7.3/kses.php';

// Experimental features.
require __DIR__ . '/experimental/block-editor-settings-mobile.php';
require __DIR__ . '/experimental/blocks.php';
require __DIR__ . '/experimental/navigation-theme-opt-in.php';
require __DIR__ . '/experimental/kses.php';
require __DIR__ . '/experimental/script-modules.php';
require __DIR__ . '/experimental/pages/site-editor.php';
require __DIR__ . '/experimental/collaboration/meta-box-rtc-compat.php';

// Experiment defaults, which `gutenberg_get_experiment_default()` reads below.
require __DIR__ . '/experimental/experiments/react-19.php';

if ( gutenberg_is_experiment_enabled( 'gutenberg-extensible-site-editor' ) ) {
	require __DIR__ . '/experimental/extensible-site-editor.php';
	require __DIR__ . '/experimental/theme-preview/load.php';
}

if (
	gutenberg_is_experiment_enabled( 'gutenberg-extensible-site-editor' ) ||
	gutenberg_is_experiment_enabled( 'gutenberg-media-editor' )
) {
	require __DIR__ . '/experimental/route-entity-fields-preload.php';
}
if ( gutenberg_is_experiment_enabled( 'gutenberg-media-editor' ) ) {
	require __DIR__ . '/experimental/media-editor/load.php';
}

if ( gutenberg_is_experiment_enabled( 'gutenberg-workflow-palette' ) ) {
	require __DIR__ . '/experimental/workflow-palette.php';
}

if ( gutenberg_is_experiment_enabled( 'gutenberg-wpds-admin-restyle' ) ) {
	require __DIR__ . '/experimental/wpds-admin/load.php';
}

// Plugin specific code.
require __DIR__ . '/script-loader.php';
require __DIR__ . '/global-styles-and-settings.php';
require __DIR__ . '/class-wp-theme-json-data-gutenberg.php';
require __DIR__ . '/class-wp-theme-json-gutenberg.php';
require __DIR__ . '/class-wp-theme-json-sanitizer-gutenberg.php';
require __DIR__ . '/class-wp-theme-json-resolver-gutenberg.php';
require __DIR__ . '/class-wp-theme-json-schema-gutenberg.php';
require __DIR__ . '/class-wp-duotone-gutenberg.php';
require __DIR__ . '/blocks.php';
require __DIR__ . '/block-editor-settings.php';
require __DIR__ . '/client-assets.php';
require __DIR__ . '/demo.php';
require __DIR__ . '/experimental/experiments/load.php';
require __DIR__ . '/block-template-utils.php';
require __DIR__ . '/icons.php';

// Copied package PHP files.
if ( is_dir( __DIR__ . '/../build/scripts/style-engine' ) ) {
	require_once __DIR__ . '/../build/scripts/style-engine/class-wp-style-engine-css-declarations-gutenberg.php';
	require_once __DIR__ . '/../build/scripts/style-engine/class-wp-style-engine-css-rule-gutenberg.php';
	require_once __DIR__ . '/../build/scripts/style-engine/class-wp-style-engine-css-rules-store-gutenberg.php';
	require_once __DIR__ . '/../build/scripts/style-engine/class-wp-style-engine-processor-gutenberg.php';
	require_once __DIR__ . '/../build/scripts/style-engine/class-wp-style-engine-gutenberg.php';
	require_once __DIR__ . '/../build/scripts/style-engine/style-engine-gutenberg.php';
}
if ( is_dir( __DIR__ . '/../build/scripts/core-fields' ) ) {
	/*
	 * Remove the WordPress core callback registering the same fields, or every
	 * field is registered twice and the second registration is refused.
	 */
	$core_field_collections_priority = has_action( 'wp_entity_fields_api_init', 'wp_register_core_field_collections' );
	if ( false !== $core_field_collections_priority ) {
		remove_action( 'wp_entity_fields_api_init', 'wp_register_core_field_collections', $core_field_collections_priority );
	}
	require_once __DIR__ . '/../build/scripts/core-fields/index.php';
}
if ( is_dir( __DIR__ . '/../build/scripts/core-actions' ) ) {
	require_once __DIR__ . '/../build/scripts/core-actions/index.php';
	// The plugin registers its copy of the core actions instead of the one
	// WordPress ships, which would otherwise register them first.
	remove_action( 'wp_entity_actions_api_init', 'register_core_entity_actions', 0 );
}

// Block supports overrides.
require __DIR__ . '/block-supports/settings.php';
require __DIR__ . '/block-supports/elements.php';
require __DIR__ . '/block-supports/colors.php';
require __DIR__ . '/block-supports/typography.php';
require __DIR__ . '/block-supports/border.php';
require __DIR__ . '/block-supports/layout.php';
require __DIR__ . '/block-supports/position.php';
require __DIR__ . '/block-supports/spacing.php';
require __DIR__ . '/block-supports/dimensions.php';
require __DIR__ . '/block-supports/duotone.php';
require __DIR__ . '/block-supports/shadow.php';
require __DIR__ . '/block-supports/background.php';
require __DIR__ . '/block-supports/utils.php';
require __DIR__ . '/block-supports/block-style-variations.php';
require __DIR__ . '/block-supports/aria-label.php';
require __DIR__ . '/block-supports/anchor.php';
require __DIR__ . '/block-supports/block-visibility.php';
require __DIR__ . '/block-supports/custom-css.php';
require __DIR__ . '/block-supports/transform.php';
require __DIR__ . '/block-supports/states.php';

// Client-side media processing.
require_once __DIR__ . '/media/load.php';

// Interactivity API full-page client-side navigation.
if ( gutenberg_is_experiment_enabled( 'gutenberg-full-page-client-side-navigation' ) ) {
	require __DIR__ . '/experimental/interactivity-api/class-gutenberg-interactivity-api-full-page-navigation.php';
	Gutenberg_Interactivity_API_Full_Page_Navigation::instance();
}

// Block patterns for navigation overlays.
require __DIR__ . '/overlay-patterns.php';

// Guidelines (only load when experiment is enabled).
if ( gutenberg_is_experiment_enabled( 'gutenberg-guidelines' ) ) {
	require __DIR__ . '/experimental/knowledge/load.php';
	require __DIR__ . '/experimental/knowledge/index.php';
}

// Dashboard Widgets (only load when experiment is enabled).
if ( gutenberg_is_experiment_enabled( 'gutenberg-dashboard-widgets' ) ) {
	require __DIR__ . '/experimental/dashboard-widgets/load.php';
	require __DIR__ . '/experimental/dashboard-widgets/widget-types.php';
	require __DIR__ . '/experimental/dashboard-widgets/widget-icons.php';
	require __DIR__ . '/experimental/dashboard-widgets/dashboard-layout.php';
	require __DIR__ . '/experimental/dashboard-widgets/default-layout-seed.php';
}
