<?php
/**
 * Icons registry support.
 *
 * @package gutenberg
 */

/**
 * Returns the SVG elements and attributes allowed for registered icons.
 *
 * @return array[] Allowed SVG elements and attributes.
 * @phpstan-return array<non-falsy-string, array<non-falsy-string, true>>
 */
function gutenberg_get_allowed_icon_svg_tags(): array {
	$allow_attributes = static function ( string ...$attribute_names ): array {
		return array_fill_keys( $attribute_names, true );
	};

	$stroke_attributes = $allow_attributes(
		'style',
		'stroke',
		'stroke-width',
		'stroke-linecap',
		'stroke-linejoin',
		'stroke-miterlimit',
		'vector-effect',
	);

	return array(
		'svg'     => array_merge(
			$allow_attributes(
				'class',
				'xmlns',
				'width',
				'height',
				'viewbox',
				'aria-hidden',
				'role',
				'focusable',
				'fill',
				'fill-rule',
				'clip-rule',
			),
			$stroke_attributes
		),
		'path'    => array_merge(
			$allow_attributes(
				'fill',
				'fill-rule',
				'clip-rule',
				'd',
				'opacity',
				'transform',
			),
			$stroke_attributes
		),
		'polygon' => array_merge(
			$allow_attributes(
				'fill',
				'fill-rule',
				'clip-rule',
				'points',
				'transform',
				'focusable',
			),
			$stroke_attributes
		),
		'rect'    => array_merge(
			$allow_attributes(
				'fill',
				'fill-rule',
				'clip-rule',
				'x',
				'y',
				'width',
				'height',
				'rx',
				'ry',
				'transform',
			),
			$stroke_attributes
		),
		'circle'  => array_merge(
			$allow_attributes(
				'fill',
				'fill-rule',
				'clip-rule',
				'cx',
				'cy',
				'r',
				'transform',
			),
			$stroke_attributes
		),
	);
}


class WP_Icons_Registry_Gutenberg extends WP_Icons_Registry {
	/**
	 * Names of the icons that replace Dashicons, keyed by Dashicon class name.
	 * Built from the manifest on first use.
	 *
	 * @var array<string, string>|null
	 */
	protected $dashicon_replacements = null;

	/**
	 * Names of the core icons in the "core-admin" collection, as keys.
	 *
	 * @var array<string, true>
	 */
	private $core_admin_icon_names = array();

	/**
	 * Resolved path of the core icon library directory.
	 *
	 * @var string|false|null
	 */
	private $core_icon_library_directory = null;

	/**
	 * Overridden to skip the parent's core icon registration, which uses the
	 * core manifest path. Core icons are registered via
	 * `gutenberg_register_default_icons()` using the Gutenberg manifest instead.
	 */
	protected function __construct() {}

	/**
	 * Registers an icon.
	 *
	 * @param string $icon_name       Namespaced icon name in the form "collection/icon-name"
	 *                                (e.g. "core/arrow-left").
	 * @param array  $icon_properties {
	 *     List of properties for the icon.
	 *
	 *     @type string   $label     Required. A human-readable label for the icon.
	 *     @type string   $content   Optional. SVG markup for the icon.
	 *                               If not provided, the content will be retrieved from the `file_path` if set.
	 *                               If both `content` and `file_path` are not set, the icon will not be registered.
	 *     @type string   $file_path Optional. The full path to the file containing the icon content.
	 *     @type string[] $keywords  Optional. Additional search terms for the icon, matched by
	 *                               `get_registered_icons()` alongside the name and label.
	 * }
	 * @return bool True if the icon was registered with success and false otherwise.
	 */
	public function register( $icon_name, $icon_properties ) {
		if ( ! isset( $icon_name ) || ! is_string( $icon_name ) ) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icon name must be a string.', 'gutenberg' ),
				'7.0.0'
			);
			return false;
		}

		if ( ! str_contains( $icon_name, '/' ) ) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icon name must be namespaced in the form "collection/icon-name".', 'gutenberg' ),
				'7.1.0'
			);
			return false;
		}

		list( $collection, $unqualified_name ) = explode( '/', $icon_name, 2 );

		if ( preg_match( '/[A-Z]/', $unqualified_name ) ) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icon names must not contain uppercase characters.', 'gutenberg' ),
				'7.1.0'
			);
			return false;
		}

		if ( ! preg_match( '/^[a-z0-9]([a-z0-9_-]*[a-z0-9])?$/', $unqualified_name ) ) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icon names must start and end with a lowercase letter or digit and contain only lowercase letters, digits, hyphens, and underscores.', 'gutenberg' ),
				'7.1.0'
			);
			return false;
		}

		$allowed_keys = array_fill_keys( array( 'label', 'content', 'file_path', 'keywords' ), 1 );
		foreach ( array_keys( $icon_properties ) as $key ) {
			if ( ! array_key_exists( $key, $allowed_keys ) ) {
				_doing_it_wrong(
					__METHOD__,
					sprintf(
						// translators: %s is the name of any user-provided key
						__( 'Invalid icon property: "%s".', 'gutenberg' ),
						$key
					),
					'7.0.0'
				);
				return false;
			}
		}

		if ( ! WP_Icon_Collections_Registry::get_instance()->is_registered( $collection ) ) {
			_doing_it_wrong(
				__METHOD__,
				sprintf(
					/* translators: %s: Icon collection slug. */
					__( 'Icon collection "%s" is not registered.', 'gutenberg' ),
					$collection
				),
				'7.1.0'
			);
			return false;
		}

		if ( ! isset( $icon_properties['label'] ) || ! is_string( $icon_properties['label'] ) ) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icon label must be a string.', 'gutenberg' ),
				'7.0.0'
			);
			return false;
		}

		if ( array_key_exists( 'keywords', $icon_properties ) ) {
			if ( ! is_array( $icon_properties['keywords'] ) ) {
				_doing_it_wrong(
					__METHOD__,
					__( 'Icon keywords must be an array of strings.', 'gutenberg' ),
					'7.2.0'
				);
				return false;
			}

			foreach ( $icon_properties['keywords'] as $keyword ) {
				if ( ! is_string( $keyword ) ) {
					_doing_it_wrong(
						__METHOD__,
						__( 'Icon keywords must be an array of strings.', 'gutenberg' ),
						'7.2.0'
					);
					return false;
				}
			}
		}

		if (
			( ! isset( $icon_properties['content'] ) && ! isset( $icon_properties['file_path'] ) ) ||
			( isset( $icon_properties['content'] ) && isset( $icon_properties['file_path'] ) )
		) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icons must provide either `content` or `file_path`.', 'gutenberg' ),
				'7.0.0'
			);
			return false;
		}

		if ( isset( $icon_properties['content'] ) ) {
			if ( ! is_string( $icon_properties['content'] ) ) {
				_doing_it_wrong(
					__METHOD__,
					__( 'Icon content must be a string.', 'gutenberg' ),
					'7.0.0'
				);
				return false;
			}

			$sanitized_icon_content = $this->sanitize_icon_content( $icon_properties['content'] );
			if ( empty( $sanitized_icon_content ) ) {
				_doing_it_wrong(
					__METHOD__,
					__( 'Icon content does not contain valid SVG markup.', 'gutenberg' ),
					'7.0.0'
				);
				return false;
			}

			$icon_properties['content'] = $sanitized_icon_content;
		}

		$qualified_name = $collection . '/' . $unqualified_name;

		if ( $this->is_registered( $qualified_name ) ) {
			_doing_it_wrong(
				__METHOD__,
				__( 'Icon is already registered.', 'gutenberg' ),
				'7.1.0'
			);
			return false;
		}

		$icon = array_merge(
			$icon_properties,
			array(
				'name'       => $qualified_name,
				'collection' => $collection,
			)
		);

		$this->registered_icons[ $qualified_name ] = $icon;

		// Remember the core icons in the "core-admin" collection, which cannot be unregistered.
		if (
			'core-admin' === $collection &&
			isset( $icon_properties['file_path'] ) &&
			str_starts_with( $icon_properties['file_path'], gutenberg_dir_path() . 'packages/icons/src/' )
		) {
			$this->core_admin_icon_names[ $qualified_name ] = true;
		}

		return true;
	}

	/**
	 * Unregisters an icon.
	 *
	 * The core icons in the "core-admin" collection are used by the WordPress
	 * administration interface and cannot be unregistered.
	 *
	 * @param string $icon_name Namespaced icon name in the form "collection/icon-name"
	 *                          (e.g. "core/arrow-left").
	 * @return bool True if the icon was unregistered successfully, else false.
	 */
	public function unregister( $icon_name ) {
		if ( is_string( $icon_name ) && isset( $this->core_admin_icon_names[ $icon_name ] ) ) {
			_doing_it_wrong(
				__METHOD__,
				sprintf(
					/* translators: %s: Icon name. */
					__( 'Icon "%s" is used by the administration interface and cannot be unregistered.', 'gutenberg' ),
					$icon_name
				),
				'7.2.0'
			);
			return false;
		}

		if ( ! $this->is_registered( $icon_name ) ) {
			_doing_it_wrong(
				__METHOD__,
				sprintf(
					/* translators: %s: Icon name. */
					__( 'Icon "%s" is not registered.', 'gutenberg' ),
					$icon_name
				),
				'7.1.0'
			);
			return false;
		}

		unset( $this->registered_icons[ $icon_name ] );
		return true;
	}

	/**
	 * Sanitizes the icon SVG content.
	 *
	 * Overrides the base class to allow the `rect` and `circle` shapes, plus the
	 * stroke-related attributes and inline styles required by stroke-based icons.
	 *
	 * The signature is intentionally left without type declarations to stay
	 * compatible with the parent WP_Icons_Registry::sanitize_icon_content()
	 * shipped in WordPress core, which declares none.
	 *
	 * @param string $icon_content The icon SVG content to sanitize.
	 * @return string The sanitized icon SVG content.
	 */
	protected function sanitize_icon_content( $icon_content ) {
		return wp_kses( $icon_content, gutenberg_get_allowed_icon_svg_tags() );
	}

	/**
	 * Retrieves the content of a registered icon.
	 *
	 * Overridden so that the file validation is applied even when the base
	 * `WP_Icons_Registry` is provided by WordPress core rather than the
	 * Gutenberg compat shim, and so that core icons skip sanitization.
	 *
	 * @param string $icon_name Icon name including namespace.
	 * @return string|null The content of the icon, if found.
	 */
	protected function get_content( $icon_name ) {
		if ( ! isset( $this->registered_icons[ $icon_name ]['content'] ) ) {
			$file_path  = $this->registered_icons[ $icon_name ]['file_path'] ?? '';
			$is_stringy = is_string( $file_path ) || ( is_object( $file_path ) && method_exists( $file_path, '__toString' ) );
			$icon_path  = $is_stringy ? realpath( (string) $file_path ) : false;

			if (
				! is_string( $icon_path ) ||
				! str_ends_with( $icon_path, '.svg' ) ||
				! is_file( $icon_path ) ||
				! is_readable( $icon_path )
			) {
				wp_trigger_error(
					__METHOD__,
					__( 'Icon file is missing or unreadable.', 'gutenberg' )
				);
				return null;
			}

			$content = file_get_contents( $icon_path );

			// Core icons are trusted, so skip the costly sanitization.
			if ( ! $this->is_core_icon_file( $icon_path ) ) {
				$content = $this->sanitize_icon_content( $content );
			}

			if ( empty( $content ) ) {
				wp_trigger_error(
					__METHOD__,
					__( 'Icon content does not contain valid SVG markup.', 'gutenberg' )
				);
				return null;
			}

			$this->registered_icons[ $icon_name ]['content'] = $content;
		}
		return $this->registered_icons[ $icon_name ]['content'];
	}

	/**
	 * Determines whether an icon file is a core icon.
	 *
	 * @param string $icon_path Icon file path, resolved with `realpath()`.
	 * @return bool Whether the file is in the core icon library.
	 */
	private function is_core_icon_file( $icon_path ) {
		if ( null === $this->core_icon_library_directory ) {
			$this->core_icon_library_directory = realpath( gutenberg_dir_path() . 'packages/icons/src/library' );
		}

		return is_string( $this->core_icon_library_directory ) && str_starts_with( $icon_path, $this->core_icon_library_directory . DIRECTORY_SEPARATOR );
	}

	/**
	 * Determines whether an icon matches a search term.
	 *
	 * The term is matched case-insensitively against the icon's name, its label,
	 * and any of its keywords.
	 *
	 * @param array  $icon   Registered icon properties.
	 * @param string $search Search term.
	 * @return bool True if the icon matches the search term, false otherwise.
	 */
	protected function icon_matches_search( $icon, $search ) {
		if ( false !== stripos( $icon['name'], $search ) ) {
			return true;
		}

		if ( false !== stripos( $icon['label'], $search ) ) {
			return true;
		}

		foreach ( $icon['keywords'] ?? array() as $keyword ) {
			if ( false !== stripos( $keyword, $search ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Modified to also search in icon labels and keywords.
	 *
	 * @param string $search Optional. Search term matched against each icon's name,
	 *                       label, and keywords. Default empty string, which returns
	 *                       every registered icon.
	 */
	public function get_registered_icons( $search = '' ) {
		$icons = array();

		foreach ( $this->registered_icons as $icon ) {
			if ( ! empty( $search ) && ! $this->icon_matches_search( $icon, $search ) ) {
				continue;
			}

			$icon['content'] ??= $this->get_content( $icon['name'] );
			$icons[]           = $icon;
		}

		return $icons;
	}

	/**
	 * Returns the name of the icon that replaces a Dashicon in the admin interface.
	 *
	 * The replacements come from the `dashicons` property of the `core-admin`
	 * icons in the Gutenberg manifest, so they follow the icons the plugin ships
	 * rather than the ones in WordPress core.
	 *
	 * @since 7.2.0
	 *
	 * @param string $dashicon Dashicon class name, such as `dashicons-admin-post`.
	 * @return string|null Namespaced name of the replacement icon, such as `core-admin/pin`,
	 *                     or null if the Dashicon has no replacement or the replacement
	 *                     is not registered.
	 */
	public function get_admin_icon_name_for_dashicon( $dashicon ) {
		if ( ! is_string( $dashicon ) ) {
			return null;
		}

		if ( null === $this->dashicon_replacements ) {
			$this->dashicon_replacements = array();

			$manifest_path = gutenberg_dir_path() . 'packages/icons/src/manifest.php';
			$manifest      = is_readable( $manifest_path ) ? include $manifest_path : array();

			foreach ( is_array( $manifest ) ? $manifest : array() as $icon_name => $icon_data ) {
				if (
					empty( $icon_data['dashicons'] ) ||
					! in_array( 'core-admin', $icon_data['collections'] ?? array(), true )
				) {
					continue;
				}

				foreach ( $icon_data['dashicons'] as $replaced_dashicon ) {
					$this->dashicon_replacements[ $replaced_dashicon ] = 'core-admin/' . $icon_name;
				}
			}
		}

		$icon_name = $this->dashicon_replacements[ $dashicon ] ?? null;

		return null !== $icon_name && $this->is_registered( $icon_name ) ? $icon_name : null;
	}

	/**
	 * Returns the shared registry instance.
	 *
	 * The base `$instance` slot is intentionally not redefined, so both
	 * `WP_Icons_Registry::get_instance()` (used by core) and this method share
	 * one instance. An existing base registry is upgraded, replaying any
	 * non-`core/` and non-`core-admin/` icons so they are not lost.
	 */
	public static function get_instance() {
		if ( ! self::$instance instanceof self ) {
			$original_registry  = self::$instance;
			$gutenberg_registry = new self();

			if ( null !== $original_registry ) {
				foreach ( $original_registry->get_registered_icons() as $icon ) {
					if ( str_starts_with( $icon['name'], 'core/' ) || str_starts_with( $icon['name'], 'core-admin/' ) ) {
						continue;
					}
					$icon_properties = array( 'label' => $icon['label'] );
					if ( ! empty( $icon['content'] ) ) {
						$icon_properties['content'] = $icon['content'];
					} elseif ( ! empty( $icon['file_path'] ) ) {
						$icon_properties['file_path'] = $icon['file_path'];
					} else {
						continue;
					}
					if ( ! empty( $icon['keywords'] ) ) {
						$icon_properties['keywords'] = $icon['keywords'];
					}
					$gutenberg_registry->register( $icon['name'], $icon_properties );
				}
			}

			self::$instance = $gutenberg_registry;
		}

		return self::$instance;
	}
}

/**
 * Overrides the base `WP_Icons_Registry` singleton with the Gutenberg registry so
 * that all code using `WP_Icons_Registry::{method_name}()` receives it.
 */
function gutenberg_override_wp_icons_registry() {
	WP_Icons_Registry_Gutenberg::get_instance();
}
add_action( 'init', 'gutenberg_override_wp_icons_registry', 1 );
