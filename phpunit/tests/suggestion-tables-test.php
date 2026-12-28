<?php
/**
 * Tests for suggestions in table cells, and for suggested rows and cells.
 *
 * A marker with a `data-suggestion-scope` proposes the table row or cell it
 * sits in, not only its text. Readers must see neither a proposed row nor an
 * emptied one, and never lose text that is outside a marker.
 *
 * @group suggestions
 */
class Tests_Suggestion_Tables extends WP_UnitTestCase {

	/**
	 * Placeholder of an empty cell.
	 */
	const ZWSP = "\u{200B}";

	/**
	 * An inline marker.
	 *
	 * @param string      $kind  `add` or `del`.
	 * @param int         $id    Suggestion id.
	 * @param string      $inner Inner HTML.
	 * @param string|null $scope Scope, if any.
	 * @return string HTML.
	 */
	private static function mark( string $kind, int $id, string $inner, ?string $scope = 'row' ): string {
		return sprintf(
			'<mark data-suggestion-id="%1$d" data-suggestion-type="%2$s" data-author="1"%3$s class="wp-suggestion-%2$s">%4$s</mark>',
			$id,
			$kind,
			null === $scope ? '' : " data-suggestion-scope=\"$scope\"",
			$inner
		);
	}

	/**
	 * Table markup.
	 *
	 * @param list<list<string>> $rows Cells of each row.
	 * @param string             $after Markup after the table.
	 * @return string HTML.
	 */
	private static function table( array $rows, string $after = '' ): string {
		$html = '';
		foreach ( $rows as $cells ) {
			$html .= '<tr><td>' . implode( '</td><td>', $cells ) . '</td></tr>';
		}
		return "<figure class=\"wp-block-table\"><table class=\"has-fixed-layout\"><tbody>$html</tbody></table>$after</figure>";
	}

	/**
	 * What readers see of a table.
	 *
	 * @dataProvider data_public_tables
	 *
	 * @param list<list<string>> $rows     Stored rows.
	 * @param list<list<string>> $expected Rows shown.
	 */
	public function test_front_end( array $rows, array $expected ): void {
		$this->assertSame( self::table( $expected ), gutenberg_strip_inline_suggestion_markers( self::table( $rows ) ) );
	}

	/**
	 * Data provider.
	 *
	 * @return array<string, array{list<list<string>>, list<list<string>>}>
	 */
	public static function data_public_tables(): array {
		$zwsp = self::ZWSP;
		return array(
			'text in cells'                         => array(
				array( array( '10' . self::mark( 'add', 1, '%', null ), self::mark( 'del', 2, 'old', null ) ) ),
				array( array( '10', 'old' ) ),
			),
			'an emptied cell without a scope stays' => array(
				array( array( self::mark( 'add', 1, 'x', null ) ) ),
				array( array( '' ) ),
			),
			'an added row'                          => array(
				array( array( 'a', 'b' ), array( self::mark( 'add', 1, 'c' ), self::mark( 'add', 1, '<strong>d</strong>' ) ) ),
				array( array( 'a', 'b' ) ),
			),
			'an added row with an empty cell'       => array(
				array( array( 'a', 'b' ), array( self::mark( 'add', 1, 'c' ), ' &nbsp;' ) ),
				array( array( 'a', 'b' ) ),
			),
			'an empty added row'                    => array(
				array( array( 'a', 'b' ), array( self::mark( 'add', 1, $zwsp ), '' ) ),
				array( array( 'a', 'b' ) ),
			),
			'an added row in its stored form'       => array(
				array( array( 'a' ), array( str_replace( ' class', ' data-suggestion-run="0" class', self::mark( 'add', 1, '' ) ) ) ),
				array( array( 'a' ) ),
			),
			'an added row with text outside'        => array(
				array( array( 'a', 'b' ), array( self::mark( 'add', 1, 'c' ), 'typed' ) ),
				array( array( 'a', 'b' ), array( '', 'typed' ) ),
			),
			'an added row with an image outside'    => array(
				array( array( 'a', 'b' ), array( self::mark( 'add', 1, 'c' ), '<img src="x.png" alt="">' ) ),
				array( array( 'a', 'b' ), array( '', '<img src="x.png" alt="">' ) ),
			),
			'a row two people added to'             => array(
				array( array( 'a', 'b' ), array( self::mark( 'add', 1, 'c' ), self::mark( 'add', 2, 'd', null ) ) ),
				array( array( 'a', 'b' ) ),
			),
			'a deleted row'                         => array(
				array( array( self::mark( 'del', 1, 'a' ), self::mark( 'del', 1, 'b' ) ) ),
				array( array( 'a', 'b' ) ),
			),
			'an empty deleted row'                  => array(
				array( array( self::mark( 'del', 1, $zwsp ), '' ) ),
				array( array( '', '' ) ),
			),
			'an empty deleted row, encoded'         => array(
				array( array( self::mark( 'del', 1, '&#8203;' ), '' ) ),
				array( array( '', '' ) ),
			),
			'a U+200B of the document'              => array(
				array( array( self::mark( 'del', 1, "a{$zwsp}b" ), self::mark( 'del', 1, $zwsp . $zwsp ), self::mark( 'del', 2, $zwsp, null ), "$zwsp" . self::mark( 'del', 1, 'c' ) ) ),
				array( array( "a{$zwsp}b", $zwsp, $zwsp, "{$zwsp}c" ) ),
			),
			'an added row someone else deletes'     => array(
				array( array( 'a' ), array( self::mark( 'add', 1, self::mark( 'del', 2, 'b' ) ) ) ),
				array( array( 'a' ) ),
			),
			'an added column'                       => array(
				array( array( 'a', self::mark( 'add', 1, 'b', 'cell' ) ), array( 'c', self::mark( 'add', 1, $zwsp, 'cell' ) ) ),
				array( array( 'a' ), array( 'c' ) ),
			),
			'an added cell with text outside'       => array(
				array( array( 'a', self::mark( 'add', 1, 'b', 'cell' ) . 'c' ) ),
				array( array( 'a', 'c' ) ),
			),
			'a scope that is not one'               => array(
				array( array( 'a' ), array( self::mark( 'add', 1, 'b', 'table' ) ) ),
				array( array( 'a' ), array( '' ) ),
			),
		);
	}

	public function test_a_table_of_added_rows_only_is_not_shown(): void {
		$rows = array( array( self::mark( 'add', 1, 'a' ) ), array( self::mark( 'add', 2, 'b' ) ) );
		$this->assertSame( '', gutenberg_strip_inline_suggestion_markers( self::table( $rows ) ) );
		$this->assertStringContainsString( 'Fees', gutenberg_strip_inline_suggestion_markers( self::table( $rows, '<figcaption>Fees</figcaption>' ) ) );
	}

	public function test_a_scope_outside_a_table_only_concerns_the_text(): void {
		$this->assertSame( '<p>a</p>', gutenberg_strip_inline_suggestion_markers( '<p>a' . self::mark( 'add', 1, 'b' ) . '</p>' ) );
	}

	/**
	 * An unclosed addition hides everything after it, as in a paragraph.
	 */
	public function test_an_unclosed_added_row_shows_nothing_after_it(): void {
		$html   = str_replace( '</mark>', '', self::table( array( array( 'a' ), array( self::mark( 'add', 1, 'secret' ) ), array( 'b' ) ) ) );
		$public = gutenberg_strip_inline_suggestion_markers( $html );
		$this->assertStringNotContainsString( 'secret', $public );
		$this->assertStringNotContainsString( 'mark', $public );
		$this->assertStringContainsString( '<td>a</td>', $public );
	}

	public function test_decided_view(): void {
		$html = self::table( array( array( 'a' ), array( self::mark( 'add', 1, 'b' ) ), array( self::mark( 'del', 2, 'c' ) ), array( self::mark( 'del', 3, self::ZWSP ) ) ) );
		$this->assertSame( self::table( array( array( 'a' ), array( 'c' ), array( '' ) ) ), gutenberg_get_inline_suggestion_view( $html, array() ) );
		$this->assertSame( self::table( array( array( 'a' ), array( 'b' ) ) ), gutenberg_get_inline_suggestion_view( $html, array( 1, 2, 3 ) ) );
	}

	/**
	 * A row goes with its last cell, whichever suggestions took the cells.
	 */
	public function test_a_row_that_loses_every_cell_goes(): void {
		$cells = array(
			self::mark( 'del', 2, 'a', 'cell' ),
			self::mark( 'del', 1, self::mark( 'del', 3, 'b', 'cell' ) ),
		);
		$html  = self::table( array( array( 'x', 'y' ), $cells ) );
		$this->assertSame( self::table( array( array( 'x', 'y' ) ) ), gutenberg_get_inline_suggestion_view( $html, array( 2, 3 ) ) );
		$this->assertSame( self::table( array( array( 'x', 'y' ), array( 'b' ) ) ), gutenberg_get_inline_suggestion_view( $html, array( 2 ) ) );
		$this->assertSame( self::table( array( array( 'x', 'y' ), array( 'a', 'b' ) ) ), gutenberg_get_inline_suggestion_view( $html, array() ) );
	}

	/**
	 * What the editor loads.
	 *
	 * @param int $post_id Post.
	 * @return string Content.
	 */
	private static function raw_content( int $post_id ): string {
		$request = new WP_REST_Request( 'GET', "/wp/v2/posts/$post_id" );
		$request->set_param( 'context', 'edit' );
		return rest_do_request( $request )->get_data()['content']['raw'];
	}

	/**
	 * Many rows take time in proportion to their number.
	 */
	public function test_a_large_table(): void {
		$rows     = array();
		$expected = array();
		for ( $index = 0; $index < 2000; $index++ ) {
			$rows[]     = array( 'a' );
			$rows[]     = array( self::mark( 'add', $index + 1, 'b' ) );
			$expected[] = array( 'a' );
		}
		$this->assertSame( self::table( $expected ), gutenberg_strip_inline_suggestion_markers( self::table( $rows ) ) );
	}

	/**
	 * The marker reaches the post unchanged for a user KSES filters, is moved
	 * out of the stored content, and is put back for editors.
	 */
	public function test_save_by_a_filtered_user_and_load(): void {
		$author = self::factory()->user->create( array( 'role' => 'author' ) );
		wp_set_current_user( $author );
		kses_init_filters();
		$this->assertFalse( current_user_can( 'unfiltered_html' ) );
		$post_id = self::factory()->post->create( array( 'post_author' => $author ) );
		$notes   = array();
		foreach ( array( 'add', 'del' ) as $kind ) {
			$note_id = self::factory()->comment->create(
				array(
					'comment_post_ID' => $post_id,
					'comment_type'    => 'note',
					'user_id'         => $author,
				)
			);
			add_comment_meta(
				$note_id,
				'_wp_suggestion',
				wp_slash(
					wp_json_encode(
						array(
							'schemaVersion' => 2,
							'blockName'     => 'core/table',
							'operations'    => array(
								array(
									'type'           => 'inline-suggestion',
									'attribute'      => 'body.1.cells.0.content',
									'suggestionType' => $kind,
									'scope'          => 'row',
								),
							),
						)
					)
				)
			);
			$this->assertStringContainsString( '"scope":"row"', get_comment_meta( $note_id, '_wp_suggestion', true ) );
			add_comment_meta( $note_id, '_wp_suggestion_status', 'pending' );
			$notes[] = $note_id;
		}
		$content = '<!-- wp:table {"metadata":{"noteId":[' . implode( ',', $notes ) . ']}} -->' . "\n"
			. self::table(
				array(
					array( 'a', 'b' ),
					array( self::mark( 'add', $notes[0], 'secret one' ), self::mark( 'add', $notes[0], 'secret two' ) ),
					array( self::mark( 'del', $notes[1], self::ZWSP ), '' ),
				)
			) . "\n<!-- /wp:table -->";

		wp_update_post(
			wp_slash(
				array(
					'ID'           => $post_id,
					'post_content' => $content,
				)
			)
		);
		kses_remove_filters();

		$stored = get_post( $post_id )->post_content;
		$this->assertSame( 3, substr_count( $stored, 'data-suggestion-scope="row"' ) );
		$this->assertStringNotContainsString( 'secret', $stored );
		$this->assertEqualHTML( $content, self::raw_content( $post_id ) );

		$public = apply_filters( 'the_content', $stored );
		$this->assertSame( 2, substr_count( $public, '<tr>' ) );
		$this->assertStringNotContainsString( self::ZWSP, $public );
		$this->assertStringNotContainsString( 'suggestion', $public );
	}
}
