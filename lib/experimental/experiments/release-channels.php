<?php
/**
 * Turns experiments on by default for sites on a WordPress release channel.
 *
 * WordPress core lets a site opt into a release channel: stable (the default),
 * preview, dev or canary. An experiment can name the channel it is ready for,
 * and it then defaults to on for sites on that channel or a less stable one.
 * A choice made on the Experiments screen still wins over the channel.
 *
 * See https://core.trac.wordpress.org/ticket/67048.
 *
 * @package gutenberg
 */

/**
 * Returns the release channel each experiment is ready for.
 *
 * Experiments missing from the list have no channel and stay off by default.
 * New experiments start on Canary, and their owners move them to Dev, then
 * Preview, then Stable as they firm up.
 * The list lives here rather than in the Experiments screen registration,
 * because the defaults are read while the plugin loads, before translations
 * and the REST API are available.
 *
 * @since 24.7.0
 *
 * @return array<string, string> Release channel slug, keyed by experiment ID.
 */
function gutenberg_get_experiment_release_channels(): array {
	$channels = array(
		'gutenberg-block-experiments'                => 'canary',
		'gutenberg-grid-interactivity'               => 'dev',
		'gutenberg-media-editor'                     => 'canary',
		'gutenberg-dataviews-media-modal'            => 'canary',
		'gutenberg-full-page-client-side-navigation' => 'canary',
		'gutenberg-real-time-collaboration'          => 'canary',
		'gutenberg-workflow-palette'                 => 'canary',
		'gutenberg-extensible-site-editor'           => 'canary',
		'gutenberg-guidelines'                       => 'canary',
		'gutenberg-wpds-admin-restyle'               => 'canary',
		'gutenberg-dashboard-widgets'                => 'canary',
	);

	/**
	 * Filters the release channel each experiment is ready for.
	 *
	 * @since 24.7.0
	 *
	 * @param array<string, string> $channels Release channel slug ('stable',
	 *                                        'preview', 'dev' or 'canary'),
	 *                                        keyed by experiment ID.
	 */
	$channels = apply_filters( 'gutenberg_experiment_release_channels', $channels );

	return is_array( $channels ) ? $channels : array();
}

/**
 * Returns the release channel an experiment is ready for.
 *
 * @since 24.7.0
 *
 * @param string $name The name of the experiment.
 * @return string|null Release channel slug, or null when the experiment has
 *                     no channel or names one core doesn't know.
 */
function gutenberg_get_experiment_release_channel( string $name ): ?string {
	$channels = gutenberg_get_experiment_release_channels();

	if ( ! isset( $channels[ $name ] ) || ! is_string( $channels[ $name ] ) ) {
		return null;
	}

	if ( function_exists( 'wp_is_valid_release_channel' ) && ! wp_is_valid_release_channel( $channels[ $name ] ) ) {
		return null;
	}

	return $channels[ $name ];
}

/**
 * Checks whether an experiment is on by default because of the site's release
 * channel.
 *
 * Always false on WordPress versions without release channels, so defaults
 * there stay as they were.
 *
 * @since 24.7.0
 *
 * @param string $name The name of the experiment.
 * @return bool True when the site's channel is the experiment's channel or a
 *              less stable one.
 */
function gutenberg_is_experiment_enabled_by_release_channel( string $name ): bool {
	if ( ! function_exists( 'wp_is_release_channel_at_least' ) ) {
		return false;
	}

	$channel = gutenberg_get_experiment_release_channel( $name );

	if ( null === $channel ) {
		return false;
	}

	return true === wp_is_release_channel_at_least( $channel );
}
