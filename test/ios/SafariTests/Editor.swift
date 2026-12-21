import XCTest

/// A block in the editor canvas as accessibility reports it: the title from
/// its "Block: <title>" label and its content as text. A UI test has no way
/// to run the editor's JavaScript, so this stands in for the block list of
/// the Playwright end-to-end tests.
struct Block: Equatable, CustomStringConvertible {
	let title: String
	let content: String

	var description: String {
		"\( title ): \"\( content )\""
	}
}

/// Utilities for the block editor in the host app's web view.
struct Editor {
	let app: XCUIApplication

	var canvas: XCUIElement {
		app.webViews.firstMatch
	}

	/// How long the first tap gets to open the keyboard before a retry.
	/// The keyboard can take over 3 seconds to show when the tap lands, and
	/// a retry on a field that is about to focus opens the edit menu, so
	/// retry only once the tap has clearly been dropped.
	static let focusRetryTimeout: TimeInterval = 10

	/// Taps a field and waits for the keyboard. The simulator now and then
	/// loses the lift of a test's first tap, so tap again if the keyboard
	/// does not show. Focus is no sign: the editor focuses an empty title.
	func focus( at coordinate: XCUICoordinate, file: StaticString = #filePath, line: UInt = #line ) {
		coordinate.tap()
		let keyboard = app.keyboards.firstMatch
		if !keyboard.waitForExistence( timeout: Self.focusRetryTimeout ) {
			coordinate.tap()
		}
		XCTAssertTrue( keyboard.waitForExistence( timeout: 10 ), "The tap did not open the keyboard", file: file, line: line )
	}

	/// The block with this title and exactly this content.
	func block( title: String, content: String ) -> XCUIElement {
		canvas.textViews
			.matching( NSPredicate( format: "label == %@ AND value == %@", "Block: " + title, content ) )
			.firstMatch
	}

	/// The blocks in the canvas, in document order.
	func getBlocks() -> [ Block ] {
		canvas.descendants( matching: .any )
			.matching( NSPredicate( format: "label BEGINSWITH 'Block: '" ) )
			.allElementsBoundByIndex
			.map { Block( title: String( $0.label.dropFirst( "Block: ".count ) ), content: $0.value as? String ?? "" ) }
	}

	/// Waits until the canvas holds exactly these blocks.
	func expectBlocks(
		_ expected: [ Block ],
		timeout: TimeInterval = 5,
		file: StaticString = #filePath,
		line: UInt = #line
	) {
		let deadline = Date( timeIntervalSinceNow: timeout )
		var actual = getBlocks()
		while actual != expected && Date() < deadline {
			usleep( 250_000 )
			actual = getBlocks()
		}
		XCTAssertEqual( actual, expected, "The blocks differ", file: file, line: line )
	}
}
