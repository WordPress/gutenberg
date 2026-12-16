<?php
/**
 * Tests for how an experiment's enabled state is resolved.
 *
 * @package gutenberg
 */

class Experiments_Test extends WP_UnitTestCase {
	/**
	 * The `gutenberg-experiments` option as the test suite set it up.
	 *
	 * @var mixed
	 */
	private $original_experiments;

	/**
	 * Plugin files written by `activate_mock_plugin()`, to remove afterwards.
	 *
	 * @var string[]
	 */
	private $mock_plugins = array();

	public function set_up() {
		parent::set_up();

		$this->original_experiments = get_option( 'gutenberg-experiments' );

		// Other tests short-circuit the option; read the stored value here.
		remove_all_filters( 'pre_option_gutenberg-experiments' );
	}

	public function tear_down() {
		foreach ( $this->mock_plugins as $basename ) {
			$path = WP_PLUGIN_DIR . '/' . $basename;

			if ( file_exists( $path ) ) {
				unlink( $path );
				rmdir( dirname( $path ) );
			}
		}
		$this->mock_plugins = array();

		if ( false === $this->original_experiments ) {
			delete_option( 'gutenberg-experiments' );
		} else {
			update_option( 'gutenberg-experiments', $this->original_experiments );
		}

		delete_site_option( 'release_channel' );

		parent::tear_down();
	}

	/**
	 * Gives an experiment a release channel and puts the site on a channel.
	 *
	 * @param string $experiment   Experiment ID.
	 * @param string $ready_for    Release channel the experiment is ready for.
	 * @param string $site_channel Release channel the site is on.
	 */
	private function set_release_channels( string $experiment, string $ready_for, string $site_channel ): void {
		add_filter(
			'gutenberg_experiment_release_channels',
			static function ( array $channels ) use ( $experiment, $ready_for ): array {
				$channels[ $experiment ] = $ready_for;
				return $channels;
			}
		);
		update_site_option( 'release_channel', $site_channel );
	}

	/**
	 * Skips a test when WordPress core has no release channels.
	 */
	private function require_release_channels(): void {
		if ( ! function_exists( 'wp_is_release_channel_at_least' ) ) {
			$this->markTestSkipped( 'Requires release channels in WordPress core (#67048).' );
		}
	}

	/**
	 * Adds a plugin to the active plugins list, optionally writing a plugin
	 * file with the given version for the header reader to find.
	 *
	 * @param string      $basename Plugin basename, e.g. `foo/foo.php`.
	 * @param string|null $version  Version header, or null to leave the file out.
	 */
	private function activate_mock_plugin( $basename, $version = null ) {
		if ( null !== $version ) {
			$path = WP_PLUGIN_DIR . '/' . $basename;

			wp_mkdir_p( dirname( $path ) );
			file_put_contents( $path, "<?php\n/*\nPlugin Name: Mock\nVersion: $version\n*/\n" );

			$this->mock_plugins[] = $basename;
		}

		add_filter(
			'option_active_plugins',
			static function () use ( $basename ) {
				return array( $basename );
			}
		);
	}

	public function test_experiment_the_site_has_not_chosen_is_off() {
		update_option( 'gutenberg-experiments', array() );

		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_experiment_the_site_switched_on_is_on() {
		update_option( 'gutenberg-experiments', array( 'gutenberg-block-experiments' => true ) );

		$this->assertTrue( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_experiment_the_site_switched_off_is_off() {
		update_option( 'gutenberg-experiments', array( 'gutenberg-block-experiments' => false ) );

		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_react_19_is_on_when_the_site_has_not_chosen() {
		update_option( 'gutenberg-experiments', array() );

		$this->assertTrue( gutenberg_get_experiment_default( 'gutenberg-react-19' ) );
		$this->assertTrue( gutenberg_is_experiment_enabled( 'gutenberg-react-19' ) );
	}

	public function test_react_19_is_off_when_the_site_switched_it_off() {
		update_option( 'gutenberg-experiments', array( 'gutenberg-react-19' => false ) );

		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-react-19' ) );
	}

	public function test_no_incompatible_extension_is_detected_on_a_plain_site() {
		$this->assertFalse( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_active_plugin_with_no_fix_released_is_detected() {
		$this->activate_mock_plugin( 'meetinghub/meetinghub.php', '1.2.3' );

		$this->assertTrue( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_active_plugin_older_than_its_fix_is_detected() {
		$this->activate_mock_plugin( 'ultimate-blocks/ultimate-blocks.php', '3.5.9' );

		$this->assertTrue( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_active_plugin_that_shipped_its_fix_is_not_detected() {
		$this->activate_mock_plugin( 'ultimate-blocks/ultimate-blocks.php', '3.6.0' );

		$this->assertFalse( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_active_plugin_without_a_version_header_is_detected() {
		$this->activate_mock_plugin( 'ultimate-blocks/ultimate-blocks.php', '' );

		$this->assertTrue( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_active_plugin_missing_from_disk_is_not_detected() {
		$this->activate_mock_plugin( 'meetinghub/meetinghub.php' );

		$this->assertFalse( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_unrelated_active_plugin_is_not_detected() {
		$this->activate_mock_plugin( 'mock-unrelated-plugin/mock-unrelated-plugin.php', '1.0.0' );

		$this->assertFalse( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_an_active_incompatible_theme_is_detected() {
		add_filter(
			'template',
			static function () {
				return 'Divi';
			}
		);

		$this->assertTrue( gutenberg_has_react_19_incompatible_extension() );
	}

	public function test_experiment_without_a_release_channel_is_off_on_canary(): void {
		$this->require_release_channels();
		update_option( 'gutenberg-experiments', array() );
		update_site_option( 'release_channel', 'canary' );

		$this->assertNull( gutenberg_get_experiment_release_channel( 'gutenberg-not-an-experiment' ) );
		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-not-an-experiment' ) );
	}

	/**
	 * @dataProvider data_release_channel_defaults
	 *
	 * @param string $ready_for    Release channel the experiment is ready for.
	 * @param string $site_channel Release channel the site is on.
	 * @param bool   $expected     Whether the experiment should be on.
	 */
	public function test_release_channel_sets_the_default( string $ready_for, string $site_channel, bool $expected ): void {
		$this->require_release_channels();
		update_option( 'gutenberg-experiments', array() );
		$this->set_release_channels( 'gutenberg-block-experiments', $ready_for, $site_channel );

		$this->assertSame( $expected, gutenberg_get_experiment_default( 'gutenberg-block-experiments' ) );
		$this->assertSame( $expected, gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	/**
	 * @return array<string, array{0: string, 1: string, 2: bool}>
	 */
	public function data_release_channel_defaults(): array {
		return array(
			'canary experiment on stable'  => array( 'canary', 'stable', false ),
			'canary experiment on preview' => array( 'canary', 'preview', false ),
			'canary experiment on dev'     => array( 'canary', 'dev', false ),
			'canary experiment on canary'  => array( 'canary', 'canary', true ),
			'dev experiment on preview'    => array( 'dev', 'preview', false ),
			'dev experiment on dev'        => array( 'dev', 'dev', true ),
			'dev experiment on canary'     => array( 'dev', 'canary', true ),
			'preview experiment on stable' => array( 'preview', 'stable', false ),
			'preview experiment on canary' => array( 'preview', 'canary', true ),
			'stable experiment on stable'  => array( 'stable', 'stable', true ),
			'none experiment on stable'    => array( 'none', 'stable', false ),
			'none experiment on preview'   => array( 'none', 'preview', false ),
			'none experiment on dev'       => array( 'none', 'dev', false ),
			'none experiment on canary'    => array( 'none', 'canary', false ),
		);
	}

	public function test_site_choice_wins_over_the_release_channel(): void {
		$this->require_release_channels();
		update_option( 'gutenberg-experiments', array( 'gutenberg-block-experiments' => false ) );
		$this->set_release_channels( 'gutenberg-block-experiments', 'canary', 'canary' );

		$this->assertTrue( gutenberg_get_experiment_default( 'gutenberg-block-experiments' ) );
		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_unknown_release_channel_is_ignored(): void {
		$this->require_release_channels();
		update_option( 'gutenberg-experiments', array() );
		$this->set_release_channels( 'gutenberg-block-experiments', 'nightly', 'canary' );

		$this->assertNull( gutenberg_get_experiment_release_channel( 'gutenberg-block-experiments' ) );
		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_none_release_channel_is_kept_and_never_on(): void {
		update_option( 'gutenberg-experiments', array() );
		$this->set_release_channels( 'gutenberg-block-experiments', 'none', 'canary' );

		$this->assertSame( 'none', gutenberg_get_experiment_release_channel( 'gutenberg-block-experiments' ) );
		$this->assertFalse( gutenberg_is_experiment_enabled_by_release_channel( 'gutenberg-block-experiments' ) );
		$this->assertFalse( gutenberg_get_experiment_default( 'gutenberg-block-experiments' ) );
		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_none_release_channel_can_still_be_turned_on(): void {
		update_option( 'gutenberg-experiments', array( 'gutenberg-block-experiments' => true ) );
		$this->set_release_channels( 'gutenberg-block-experiments', 'none', 'canary' );

		$this->assertTrue( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_none_release_channel_is_in_the_settings_schema(): void {
		$this->set_release_channels( 'gutenberg-block-experiments', 'none', 'canary' );

		gutenberg_initialize_experiments_settings();
		$properties = $this->get_experiment_schema_properties();

		$this->assertIsArray( $properties['gutenberg-block-experiments'] );
		$this->assertSame( 'none', $properties['gutenberg-block-experiments']['release_channel'] );
		$this->assertFalse( $properties['gutenberg-block-experiments']['default'] );
	}

	public function test_react_19_default_ignores_the_release_channel(): void {
		$this->require_release_channels();
		update_option( 'gutenberg-experiments', array() );
		$this->set_release_channels( 'gutenberg-react-19', 'canary', 'stable' );

		$this->assertTrue( gutenberg_get_experiment_default( 'gutenberg-react-19' ) );
	}

	public function test_release_channel_is_ignored_without_core_support(): void {
		if ( function_exists( 'wp_is_release_channel_at_least' ) ) {
			$this->markTestSkipped( 'Only runs on WordPress without release channels.' );
		}
		update_option( 'gutenberg-experiments', array() );
		$this->set_release_channels( 'gutenberg-block-experiments', 'stable', 'canary' );

		$this->assertFalse( gutenberg_is_experiment_enabled( 'gutenberg-block-experiments' ) );
	}

	public function test_release_channel_is_in_the_settings_schema(): void {
		$this->set_release_channels( 'gutenberg-block-experiments', 'canary', 'stable' );

		gutenberg_initialize_experiments_settings();
		$properties = $this->get_experiment_schema_properties();

		$this->assertIsArray( $properties['gutenberg-block-experiments'] );
		$this->assertSame( 'canary', $properties['gutenberg-block-experiments']['release_channel'] );
		$this->assertIsArray( $properties['gutenberg-react-19'] );
		$this->assertArrayNotHasKey( 'release_channel', $properties['gutenberg-react-19'] );
	}

	public function test_every_experiment_but_react_19_has_a_release_channel(): void {
		gutenberg_initialize_experiments_settings();
		$without_channel = array();

		foreach ( $this->get_experiment_schema_properties() as $id => $property ) {
			if ( ! is_array( $property ) || ! isset( $property['release_channel'] ) ) {
				$without_channel[] = $id;
			}
		}

		$this->assertSame( array( 'gutenberg-react-19' ), $without_channel );
	}

	public function test_experiments_listed_for_none_are_off_on_canary(): void {
		$this->require_release_channels();
		update_option( 'gutenberg-experiments', array() );
		update_site_option( 'release_channel', 'canary' );

		$none = array_keys( gutenberg_get_experiment_release_channels(), 'none', true );
		$this->assertNotEmpty( $none );

		foreach ( $none as $id ) {
			$this->assertFalse( gutenberg_is_experiment_enabled( $id ), "$id should be off on Canary." );
		}
	}

	/**
	 * Returns the experiment properties from the registered setting's schema.
	 *
	 * @return array<mixed> Schema properties, keyed by experiment ID.
	 */
	private function get_experiment_schema_properties(): array {
		$settings = get_registered_settings();
		$setting  = $settings['gutenberg-experiments'];
		$this->assertIsArray( $setting['show_in_rest'] );
		$this->assertIsArray( $setting['show_in_rest']['schema'] );
		$this->assertIsArray( $setting['show_in_rest']['schema']['properties'] );

		return $setting['show_in_rest']['schema']['properties'];
	}
}
