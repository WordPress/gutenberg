<?php
/**
 * Per-request state shared between note notification hooks.
 *
 * @package gutenberg
 * @since   7.2.0
 */

if ( ! class_exists( 'Gutenberg_Notes_Notification_State' ) ) {
	/**
	 * Holds per-request note state shared between notification hooks.
	 *
	 * @since 7.2.0
	 */
	final class Gutenberg_Notes_Notification_State {
		/**
		 * Note content from before the current update, keyed by note ID.
		 *
		 * @var array<int, string>
		 */
		public static array $previous_contents = array();

		/**
		 * IDs of notes whose post author was sent a mention email instead of
		 * core's generic one.
		 *
		 * @var array<int, true>
		 */
		public static array $routed_to_post_author = array();
	}
}
