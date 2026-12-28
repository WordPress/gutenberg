<?php
/**
 * REST controller overrides for suggestion edits on `note`-type comments.
 *
 * Block notes (and the base note REST controller) graduated to WordPress 6.9
 * core. Suggestions - a note that carries a `_wp_suggestion` payload describing
 * a proposed edit - are a WordPress 7.3 feature layered on top, so only the
 * suggestion-specific behavior lives here as a thin subclass of the comments
 * controller. It extends the 7.2 controller rather than core's, so registering
 * it keeps note reactions working.
 *
 * Permissions are core's: `update_item` requires `edit_comment`, which
 * `map_meta_cap()` resolves to `edit_post` on the note's parent post, so a post
 * editor can already apply or reject a suggestion left on their post. This
 * subclass only adds the suggestion-specific storage rules:
 *
 *   - `prepare_item_for_database`: enforces server-side payload validation
 *     (a `_wp_suggestion` larger than `GUTENBERG_SUGGESTION_PAYLOAD_MAX_BYTES`
 *     is rejected with HTTP 413, and a payload that isn't a valid JSON object
 *     is rejected with HTTP 400, before any storage happens) and surfaces the
 *     suggestion payload to the content-allowed check below.
 *   - `check_is_comment_content_allowed`: a note may have empty
 *     `comment_content` when it carries only a proposed edit.
 *   - `create_item`: a new top-level suggestion note is stored as `hold`
 *     unless the request sets a status.
 *
 * @package gutenberg
 * @since   7.3.0
 */

if ( class_exists( 'Gutenberg_REST_Comment_Controller_7_2' ) && ! class_exists( 'Gutenberg_REST_Comment_Controller_7_3' ) ) {
	/**
	 * Core class to manage suggestion edits on note comments via the REST API.
	 */
	class Gutenberg_REST_Comment_Controller_7_3 extends Gutenberg_REST_Comment_Controller_7_2 {

		/**
		 * Validates an incoming request's `_wp_suggestion` meta before any
		 * storage happens:
		 *
		 *  - The payload must be a string.
		 *  - The payload must be within the allowed byte budget. Truncating
		 *    arbitrary JSON corrupts the payload, so we reject with a 413.
		 *  - The payload must decode to a JSON object. Storing garbage would
		 *    make `parseSuggestionPayload` return null on the client and the
		 *    suggestion would silently disappear, so we reject with a 400.
		 *
		 * @param WP_REST_Request $request Full details about the request.
		 * @return true|WP_Error True if no payload or valid, WP_Error otherwise.
		 */
		protected static function validate_suggestion_payload( $request ) {
			$meta = $request['meta'] ?? null;
			if ( ! is_array( $meta ) || ! isset( $meta['_wp_suggestion'] ) ) {
				return true;
			}
			$value = $meta['_wp_suggestion'];
			// The meta schema refuses this too, but only once the note is
			// inserted, and a non-empty value lets a note have no content.
			if ( ! is_string( $value ) ) {
				return new WP_Error(
					'rest_suggestion_invalid_type',
					__( 'Suggestion payload must be a string.', 'gutenberg' ),
					array( 'status' => 400 )
				);
			}
			// Measured raw and as stored: filtering can grow the payload.
			if (
				strlen( $value ) > GUTENBERG_SUGGESTION_PAYLOAD_MAX_BYTES ||
				strlen( gutenberg_sanitize_suggestion_payload( $value ) ) > GUTENBERG_SUGGESTION_PAYLOAD_MAX_BYTES
			) {
				return new WP_Error(
					'rest_suggestion_too_large',
					sprintf(
						/* translators: %d: maximum allowed byte length. */
						__( 'Suggestion payload exceeds the %d-byte limit.', 'gutenberg' ),
						GUTENBERG_SUGGESTION_PAYLOAD_MAX_BYTES
					),
					array( 'status' => 413 )
				);
			}
			// An empty string is the documented "no suggestion" value; anything
			// else must decode to a JSON object carrying the payload fields.
			if ( '' !== $value ) {
				$decoded = json_decode( $value, true );
				if ( ! is_array( $decoded ) ) {
					return new WP_Error(
						'rest_suggestion_invalid_json',
						__( 'Suggestion payload must be a valid JSON object.', 'gutenberg' ),
						array( 'status' => 400 )
					);
				}
				if ( array_key_exists( 'copyOf', $decoded ) && ! gutenberg_is_suggestion_copy_token( $decoded['copyOf'] ) ) {
					return new WP_Error(
						'rest_suggestion_invalid_copy_token',
						__( 'The copyOf value of a suggestion payload must be 1 to 64 letters, digits, hyphens or underscores.', 'gutenberg' ),
						array( 'status' => 400 )
					);
				}
			}
			return true;
		}

		/**
		 * Creates a comment, storing a new suggestion note unresolved.
		 *
		 * A note is created resolved unless the request sets a status. A
		 * suggestion is undecided until a reviewer accepts or rejects it, so
		 * a top-level note that carries one is held instead.
		 *
		 * @param WP_REST_Request $request Full details about the request.
		 * @return WP_REST_Response|WP_Error Response object on success, or error object on failure.
		 */
		public function create_item( $request ) {
			$hold_suggestion = static function ( $prepared_comment ) use ( $request ) {
				$meta = is_array( $prepared_comment ) && isset( $prepared_comment['meta'] ) ? $prepared_comment['meta'] : null;
				if (
					is_array( $meta ) &&
					! empty( $meta['_wp_suggestion'] ) &&
					! isset( $request['status'] ) &&
					'note' === ( $prepared_comment['comment_type'] ?? '' ) &&
					empty( $prepared_comment['comment_parent'] )
				) {
					$prepared_comment['comment_approved'] = '0';
				}
				return $prepared_comment;
			};

			add_filter( 'rest_pre_insert_comment', $hold_suggestion );
			try {
				return parent::create_item( $request );
			} finally {
				remove_filter( 'rest_pre_insert_comment', $hold_suggestion );
			}
		}

		/**
		 * Prepares a single comment for create or update.
		 *
		 * Wraps core's preparation with two suggestion-specific concerns:
		 *
		 *  - Rejects oversized `_wp_suggestion` payloads with a clean 413, and
		 *    payloads that aren't valid JSON objects with a 400, before any
		 *    storage happens (both create and update call this and return
		 *    its WP_Error).
		 *  - Surfaces the `_wp_suggestion` payload in the prepared `meta` so the
		 *    content-allowed check can recognize a payload-only note, mirroring
		 *    how core copies `_wp_note_status` for the same check.
		 *
		 * @param WP_REST_Request $request Request object.
		 * @return array<mixed>|WP_Error Prepared comment, or WP_Error.
		 */
		protected function prepare_item_for_database( $request ) {
			$payload_check = self::validate_suggestion_payload( $request );
			if ( is_wp_error( $payload_check ) ) {
				return $payload_check;
			}

			$prepared_comment = parent::prepare_item_for_database( $request );
			if ( is_wp_error( $prepared_comment ) ) {
				return $prepared_comment;
			}

			$request_meta = $request['meta'];
			if ( is_array( $request_meta ) && isset( $request_meta['_wp_suggestion'] ) ) {
				$prepared_meta                   = isset( $prepared_comment['meta'] ) && is_array( $prepared_comment['meta'] ) ? $prepared_comment['meta'] : array();
				$prepared_meta['_wp_suggestion'] = $request_meta['_wp_suggestion'];
				$prepared_comment['meta']        = $prepared_meta;
			}

			return $prepared_comment;
		}

		/**
		 * Allows a note comment to have empty content when it carries a
		 * suggestion payload.
		 *
		 * A pure suggestion (a proposed edit with no discussion text) has empty
		 * `comment_content`; core would otherwise reject it. Everything else
		 * defers to core's check.
		 *
		 * @param array<mixed> $prepared_comment Prepared comment data.
		 * @return bool Whether the content is allowed.
		 */
		protected function check_is_comment_content_allowed( $prepared_comment ) {
			$meta = isset( $prepared_comment['meta'] ) && is_array( $prepared_comment['meta'] ) ? $prepared_comment['meta'] : array();
			if (
				isset( $prepared_comment['comment_type'] ) &&
				'note' === $prepared_comment['comment_type'] &&
				! empty( $meta['_wp_suggestion'] )
			) {
				return true;
			}

			return parent::check_is_comment_content_allowed( $prepared_comment );
		}
	}
}

// The first handler registered for a route wins, and this controller already
// includes the 7.2 one, so it takes over that registration.
remove_action( 'rest_api_init', 'gutenberg_register_comment_controller_7_2' );

add_action(
	'rest_api_init',
	function () {
		// Core registers its routes on `rest_api_init` at priority 99, so this
		// subclass registers first and its handlers are matched before core's.
		$controller = new Gutenberg_REST_Comment_Controller_7_3();
		$controller->register_routes();
	},
	11
);

/**
 * Lets the REST batch endpoint update several notes in one request.
 *
 * Accepting or rejecting every suggestion on a post writes a status to each
 * note. The batch endpoint dispatches each update on its own, so the
 * permission check, validation and filters of a single update all apply. Only
 * the route of one comment is opened: creating comments stays one at a time.
 *
 * @param array<string, array<mixed>> $endpoints REST endpoints by route.
 * @return array<string, array<mixed>> The endpoints.
 */
function gutenberg_allow_batch_comment_updates( $endpoints ) {
	$route = '/wp/v2/comments/(?P<id>[\d]+)';
	if ( isset( $endpoints[ $route ] ) && ! isset( $endpoints[ $route ]['allow_batch'] ) ) {
		$endpoints[ $route ]['allow_batch'] = array( 'v1' => true );
	}
	return $endpoints;
}
add_filter( 'rest_endpoints', 'gutenberg_allow_batch_comment_updates' );
