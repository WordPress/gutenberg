<?php
/**
 * Gates Navigation Menu slug references behind a Gutenberg experiment.
 *
 * The Navigation block resolves a `slug` reference in Core bound code, which
 * cannot call `gutenberg_is_experiment_enabled()`. So the gate lives here, on
 * the filter that block exposes for the purpose, and this whole file is what
 * gets deleted when the experiment graduates.
 *
 * @package gutenberg
 */

/**
 * Ignores a Navigation block's `slug` reference while the experiment is off.
 *
 * The block keeps its saved `slug` either way. Only the resolution is gated,
 * so switching the experiment off leaves the markup intact and switching it
 * back on resolves the same menu again.
 *
 * A block that carries both attributes falls back to its `ref`, which is how
 * the block behaved before slug references existed.
 *
 * @since 24.5.0
 *
 * @param WP_Post|null $navigation_post The resolved navigation post.
 * @param string       $slug            The requested navigation menu slug.
 * @param array        $attributes      The navigation block attributes.
 * @return WP_Post|null The navigation post to render.
 */
function gutenberg_gate_navigation_menu_slug_reference( $navigation_post, $slug, $attributes ) {
	if ( gutenberg_is_experiment_enabled( 'gutenberg-navigation-menu-slugs' ) ) {
		return $navigation_post;
	}

	if ( isset( $attributes['ref'] ) ) {
		return get_post( $attributes['ref'] );
	}

	return null;
}

/*
 * Priority 0 so that a site's own filters still see, and can override, the
 * gated result rather than being pre-empted by the gate.
 */
add_filter( 'block_core_navigation_resolve_menu_by_slug', 'gutenberg_gate_navigation_menu_slug_reference', 0, 3 );
