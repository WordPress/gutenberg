<?php
/**
 * Block SVG filters API: WP_Block_SVG_Filters_Registry class.
 *
 * @package gutenberg
 */

if ( ! class_exists( 'WP_Block_SVG_Filters_Registry' ) ) {
	/**
	 * Holds the SVG filters that blocks with filter support can apply.
	 *
	 * Blocks apply a registered filter with CSS, `filter: url(#id)`, so the filter
	 * is printed in the page as an inline SVG element when a block uses it. Duotone
	 * and the registered filters on a block combine into one `filter` list.
	 */
	final class WP_Block_SVG_Filters_Registry {
		/**
		 * Attributes a registered filter can set on its `filter` element.
		 *
		 * @var string[]
		 */
		const ALLOWED_ATTRIBUTES = array(
			'x',
			'y',
			'width',
			'height',
			'filterUnits',
			'primitiveUnits',
			'color-interpolation-filters',
		);

		/**
		 * Registered filters, keyed by name, in registration order.
		 *
		 * @var array[]
		 */
		private $registered_filters = array();

		/**
		 * Container for the main instance of the class.
		 *
		 * @var WP_Block_SVG_Filters_Registry|null
		 */
		private static $instance = null;

		/**
		 * Registers an SVG filter.
		 *
		 * @param string $name Namespaced filter name, e.g. `my-plugin/motion-blur`.
		 * @param array  $args {
		 *     Filter arguments.
		 *
		 *     @type string $label      Name of the filter in the editor.
		 *     @type string $primitives Filter primitives, the markup inside the
		 *                              `filter` element, e.g.
		 *                              `<feGaussianBlur stdDeviation="8 0" />`.
		 *                              It is printed as is, so it must not hold
		 *                              user input.
		 *     @type array  $attributes Optional. Attributes of the `filter`
		 *                              element: its region, `x`, `y`, `width` and
		 *                              `height`, `filterUnits`, `primitiveUnits`
		 *                              and `color-interpolation-filters`, which
		 *                              defaults to `sRGB`.
		 * }
		 * @return array|false The registered filter, or false on failure.
		 */
		public function register( $name, $args ) {
			if ( ! is_string( $name ) || ! preg_match( '/^[a-z0-9-]+\/[a-z0-9-]+$/', $name ) ) {
				_doing_it_wrong(
					__METHOD__,
					__( 'SVG filter names must be strings with a namespace prefix, such as "my-plugin/motion-blur", and use only lowercase letters, numbers and dashes.', 'gutenberg' ),
					'7.3.0'
				);
				return false;
			}

			if ( $this->is_registered( $name ) ) {
				_doing_it_wrong(
					__METHOD__,
					/* translators: %s: SVG filter name. */
					sprintf( __( 'SVG filter "%s" is already registered.', 'gutenberg' ), $name ),
					'7.3.0'
				);
				return false;
			}

			if ( empty( $args['label'] ) || ! is_string( $args['label'] ) ) {
				_doing_it_wrong(
					__METHOD__,
					__( 'SVG filters must have a label.', 'gutenberg' ),
					'7.3.0'
				);
				return false;
			}

			if ( empty( $args['primitives'] ) || ! is_string( $args['primitives'] ) ) {
				_doing_it_wrong(
					__METHOD__,
					__( 'SVG filters must have filter primitives.', 'gutenberg' ),
					'7.3.0'
				);
				return false;
			}

			$attributes = array( 'color-interpolation-filters' => 'sRGB' );
			if ( isset( $args['attributes'] ) && is_array( $args['attributes'] ) ) {
				foreach ( $args['attributes'] as $attribute => $value ) {
					if ( in_array( $attribute, self::ALLOWED_ATTRIBUTES, true ) && is_scalar( $value ) ) {
						$attributes[ $attribute ] = (string) $value;
					}
				}
			}

			$filter = array(
				'name'       => $name,
				'label'      => $args['label'],
				'primitives' => $args['primitives'],
				'attributes' => $attributes,
			);

			$this->registered_filters[ $name ] = $filter;

			return $filter;
		}

		/**
		 * Unregisters an SVG filter.
		 *
		 * @param string $name Filter name.
		 * @return array|false The unregistered filter, or false on failure.
		 */
		public function unregister( $name ) {
			if ( ! $this->is_registered( $name ) ) {
				_doing_it_wrong(
					__METHOD__,
					/* translators: %s: SVG filter name. */
					sprintf( __( 'SVG filter "%s" is not registered.', 'gutenberg' ), $name ),
					'7.3.0'
				);
				return false;
			}

			$filter = $this->registered_filters[ $name ];
			unset( $this->registered_filters[ $name ] );

			return $filter;
		}

		/**
		 * Returns a registered SVG filter.
		 *
		 * @param string $name Filter name.
		 * @return array|null The filter, or null if it is not registered.
		 */
		public function get_registered( $name ) {
			return $this->registered_filters[ $name ] ?? null;
		}

		/**
		 * Returns all registered SVG filters, in registration order.
		 *
		 * @return array[] The filters.
		 */
		public function get_all_registered() {
			return array_values( $this->registered_filters );
		}

		/**
		 * Checks whether an SVG filter is registered.
		 *
		 * @param string $name Filter name.
		 * @return bool Whether the filter is registered.
		 */
		public function is_registered( $name ) {
			return is_string( $name ) && isset( $this->registered_filters[ $name ] );
		}

		/**
		 * Returns the ID of a filter's `filter` element.
		 *
		 * @param string $name Filter name.
		 * @return string The element ID, e.g. `wp-svg-filter-my-plugin-motion-blur`.
		 */
		public static function get_filter_id( $name ) {
			return 'wp-svg-filter-' . str_replace( '/', '-', $name );
		}

		/**
		 * Returns the `filter` element of a registered filter.
		 *
		 * @param array $filter A registered filter.
		 * @return string The `filter` element.
		 */
		public static function get_filter_markup( $filter ) {
			$attributes = '';
			foreach ( $filter['attributes'] as $attribute => $value ) {
				$attributes .= sprintf( ' %s="%s"', $attribute, esc_attr( $value ) );
			}

			return sprintf(
				'<filter id="%s"%s>%s</filter>',
				esc_attr( self::get_filter_id( $filter['name'] ) ),
				$attributes,
				$filter['primitives']
			);
		}

		/**
		 * Returns the main instance of the class.
		 *
		 * @return WP_Block_SVG_Filters_Registry The main instance.
		 */
		public static function get_instance() {
			if ( null === self::$instance ) {
				self::$instance = new self();
			}

			return self::$instance;
		}
	}
}
