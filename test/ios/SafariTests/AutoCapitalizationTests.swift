import XCTest

/// The iOS keyboard capitalizes the first letter of a sentence only when
/// the caret is at the start of an empty field, and only when the field
/// was focused once the key that got it there has been handled. Desktop
/// browsers have no such keyboard, so these tests read the shift key of
/// the software keyboard on a simulator.
final class AutoCapitalizationTests: XCTestCase {
	let app = XCUIApplication()

	var editor: Editor { Editor( app: app ) }
	var keyboard: XCUIElement { app.keyboards.firstMatch }

	/// An empty paragraph, or the canvas once it is the editing host and
	/// holds every block.
	static let emptyParagraph: Set< String > = [
		"Empty block; start writing or type forward slash to choose a block",
		"Editor canvas",
	]

	/// Whichever editable field has the keyboard right now. Elements are
	/// live queries, so this follows the focus.
	var focusedField: XCUIElement {
		editor.canvas.textViews.matching( NSPredicate( format: "hasKeyboardFocus == true" ) ).firstMatch
	}

	override func setUpWithError() throws {
		continueAfterFailure = false

		// The first synthesized touch of a run can lose its lift inside the
		// simulator: backboardd registers the virtual digitizer after its
		// first event arrives. Spend that touch on the status bar of the home
		// screen, before the app is up, where it changes nothing.
		let springboard = XCUIApplication( bundleIdentifier: "com.apple.springboard" )
		springboard.coordinate( withNormalizedOffset: CGVector( dx: 0.5, dy: 0.01 ) ).tap()
	}

	/// Each test leaves its post open and unsaved. Ending the app keeps the
	/// next test from inheriting that page, its keyboard and its focus.
	override func tearDownWithError() throws {
		app.terminate()
	}

	/// Letters are keys, labelled in the case the keyboard currently shows;
	/// shift and return are buttons.
	func key( _ label: String ) -> XCUIElement {
		keyboard.descendants( matching: .any )
			.matching( NSPredicate( format: "label ==[c] %@", label ) )
			.firstMatch
	}

	/// Taps the letters as given, without touching shift: the keyboard's own
	/// state decides the case that lands in the field.
	func type( _ word: String ) {
		if key( "letters" ).exists {
			key( "letters" ).tap()
		}
		for letter in word {
			key( String( letter ) ).tap()
		}
	}

	/// The line the caret is on: the focused field's text, or its last line
	/// once the canvas is the editing host and the focused field holds the
	/// text of every block. Padding characters and a list item's bullet do
	/// not count.
	var caretLine: String {
		let value = ( focusedField.value as? String ?? "" )
			.replacingOccurrences( of: "\u{FEFF}", with: "" )
		return value.split( separator: "\n", omittingEmptySubsequences: false )
			.last.map { $0.trimmingCharacters( in: CharacterSet( charactersIn: "•· " ) ) } ?? ""
	}

	/// Waits until the field with the keyboard has one of these labels and
	/// the caret is on an empty line.
	func waitForEmptyLine( in labels: Set< String >, _ message: String ) {
		let empty = NSPredicate { _, _ in
			self.focusedField.exists && labels.contains( self.focusedField.label ) && self.caretLine.isEmpty
		}
		let done = XCTNSPredicateExpectation( predicate: empty, object: nil )
		XCTAssertEqual( XCTWaiter.wait( for: [ done ], timeout: 10 ), .completed, message )
	}

	/// The keyboard updates shortly after focus moves.
	func assertCapitalized( _ message: String ) {
		let upperCase = NSPredicate( format: "label == 'A'" )
		XCTAssertTrue( keyboard.keys.matching( upperCase ).firstMatch.waitForExistence( timeout: 5 ), message )
		XCTAssertTrue( key( "shift" ).isSelected, message )
	}

	func testReturnStartsTheNextFieldCapitalized() throws {
		let base = ProcessInfo.processInfo.environment[ "WP_BASE_URL" ] ?? "http://127.0.0.1:9400"
		app.launchEnvironment[ "START_URL" ] = base + "/wp-admin/post-new.php"
		app.launch()

		// The editor loads in a minute or more on a runner. A web view only
		// shows the keyboard for a field the user tapped, so tap the title.
		let title = editor.canvas.textViews[ "Add title" ]
		XCTAssertTrue( title.waitForExistence( timeout: 240 ), "The editor did not load" )
		editor.focus( at: title.coordinate( withNormalizedOffset: CGVector( dx: 0.5, dy: 0.5 ) ) )
		waitForEmptyLine( in: [ "Add title" ], "The tap did not focus the title" )

		// A simulator that has had a hardware keyboard connected keeps the
		// software keyboard hidden.
		let shown = XCTNSPredicateExpectation( predicate: NSPredicate( format: "hittable == true" ), object: key( "return" ) )
		XCTAssertEqual( XCTWaiter.wait( for: [ shown ], timeout: 10 ), .completed, "No software keyboard" )
		assertCapitalized( "An empty title should start capitalized" )

		type( "title" )
		XCTAssertEqual( focusedField.value as? String, "Title", "The keyboard should have capitalized the first letter" )
		XCTAssertFalse( key( "shift" ).isSelected, "After a word the keyboard should be lowercase" )

		key( "return" ).tap()
		waitForEmptyLine( in: Self.emptyParagraph, "Return in the title did not focus an empty paragraph" )
		assertCapitalized( "The paragraph after the title should start capitalized" )

		type( "hello" )
		XCTAssertEqual( caretLine, "Hello", "The keyboard should have capitalized the first letter" )
		XCTAssertFalse( key( "shift" ).isSelected, "After a word the keyboard should be lowercase" )

		// With a second paragraph the canvas becomes the editing host: one
		// field holding every block, with the caret on its last line.
		key( "return" ).tap()
		waitForEmptyLine( in: Self.emptyParagraph, "Return did not start a new empty paragraph" )
		assertCapitalized( "The paragraph after Return should start capitalized" )

		// Return inside the editing host, from an empty paragraph.
		key( "return" ).tap()
		waitForEmptyLine( in: Self.emptyParagraph, "Return on the empty paragraph did not start another one" )
		assertCapitalized( "The paragraph after Return in the editing host should start capitalized" )

		// A list item splits differently from a paragraph. Turn this paragraph
		// into a list with the "- " prefix; the dash is on the numbers layout.
		key( "numbers" ).tap()
		key( "-" ).tap()
		key( " " ).tap()
		waitForEmptyLine( in: [ "List text" ], "The prefix did not turn the paragraph into a list" )
		type( "one" )
		XCTAssertEqual( caretLine, "One", "The keyboard should have capitalized the first letter" )

		key( "return" ).tap()
		waitForEmptyLine( in: [ "List text", "Editor canvas" ], "Return did not start a new list item" )
		assertCapitalized( "The list item after Return should start capitalized" )

		// Return on an empty list item ends the list with a paragraph, a
		// separate handler in the list item block.
		key( "return" ).tap()
		waitForEmptyLine( in: Self.emptyParagraph, "Return on the empty list item did not start a paragraph after the list" )
		assertCapitalized( "The paragraph after the list should start capitalized" )

		// The canvas reads as the title, a blank line, then one line per
		// block: the earlier fields kept their text.
		XCTAssertEqual( ( focusedField.value as? String )?.replacingOccurrences( of: "\u{FEFF}", with: "" ), "Title\n\nHello\n\n• One\n" )
	}
}
