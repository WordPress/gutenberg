/** Plain sentences for everything the reader meets but cannot show. */
import type { Loss } from './types.ts';

const MESSAGES: Record< string, string > = {
	appearance:
		'Fonts, text sizes, spacing, borders and similar details follow your WordPress theme here. They stay in the Word file.',
	'text-effects':
		'Text effects such as small capitals, shadows and character spacing are not shown. They stay in the Word file.',
	capitals:
		'Text that Word shows in capitals is imported as capital letters. The original spelling stays in the Word file.',
	'hidden-text':
		'Text marked as hidden in Word is not shown. It stays in the Word file.',
	'hidden-paragraph-mark':
		'The end of a paragraph is hidden in Word, so its text and the next paragraph are shown as one paragraph here. The first part does not keep its own heading or list style. The Word file keeps both paragraphs.',
	'moved-row':
		'Everything in a table row was moved. When the move is accepted, or rejected at its new place, the empty row goes too.',
	'numbering-change':
		'A tracked change to the numbering of a list item or heading is not shown. It stays in the Word file.',
	'format-change-not-shown':
		'A tracked formatting change affects only details WordPress does not show, such as the font. It stays in the Word file.',
	'table-format-change':
		'A tracked change to the look or layout of a table is not shown in detail. It stays in the Word file.',
	'table-format-authors':
		'Several people changed the look or layout of the same table. One change stands for all of them and carries one name. The other changes stay in the Word file.',
	'section-format-change':
		'A tracked change to page settings is not shown. It stays in the Word file.',
	'hidden-tracked-change':
		'Some tracked changes are in places WordPress does not show. Accepting or rejecting all changes in WordPress does not touch them: decide them in Word.',
	'content-control-change':
		'A tracked change to a content control (a form field or placeholder) is not shown. It stays in the Word file.',
	'page-header': 'Page headers are not shown. They stay in the Word file.',
	'page-footer': 'Page footers are not shown. They stay in the Word file.',
	'page-layout':
		'Page size, margins, columns and other page settings are not shown. They stay in the Word file.',
	'section-break':
		'Section breaks are not shown. They stay in the Word file.',
	'page-break-before':
		'A paragraph that starts on a new page is shown without the page break. The setting stays in the Word file.',
	frame: 'A positioned paragraph is shown in the normal text flow. Its position stays in the Word file.',
	'text-direction':
		'Right-to-left settings are not shown. They stay in the Word file.',
	'custom-heading':
		'A paragraph that Word treats as a heading through a custom style or an outline level is shown as normal text, as in Google Docs. Its style stays in the Word file.',
	'heading-numbering':
		'Automatic numbers in front of headings are not shown. They stay in the Word file. References such as “see 1.2” may be hard to follow.',
	'list-numbering':
		'List numbers in a special form are shown as plain 1, 2, 3. The original numbers stay in the Word file.',
	'text-box':
		'The text of a text box is shown as plain text, with its tracked changes as if accepted. The box itself stays in the Word file.',
	'text-box-content':
		'Tables, pictures or equations inside a text box are not shown, or only as plain text. They stay in the Word file.',
	drawing: 'A shape or drawing is not shown. It stays in the Word file.',
	chart: 'A chart is not shown. It stays in the Word file.',
	diagram: 'A SmartArt diagram is not shown. It stays in the Word file.',
	ink: 'Handwriting (ink) is not shown. It stays in the Word file.',
	'embedded-object':
		'An embedded object, such as a spreadsheet, is not shown as an object. Its picture or a label stands in for it. The object stays in the Word file.',
	'image-missing':
		'The file refers to an image it does not contain, so the image cannot be shown.',
	'image-position':
		'Images placed freely on the page are shown in the text flow. Their position stays in the Word file.',
	'horizontal-line':
		'A horizontal line is not part of the text. It stays in the Word file.',
	equation:
		'Equations are shown as plain text. The real equation stays in the Word file.',
	field: 'Fields such as cross-references, dates and page numbers are shown as their last saved text. The field stays in the Word file.',
	'field-without-result':
		'A field has no saved text, so it is not shown. It stays in the Word file.',
	'field-code-text':
		'Text inside a field code is not shown. It stays in the Word file.',
	'index-entry':
		'Hidden index and table-of-contents entries are not shown. They stay in the Word file.',
	checkbox:
		'Form checkboxes are shown as a symbol. The form field stays in the Word file.',
	'internal-link':
		'Links to a place inside the document are shown as plain text. They stay in the Word file.',
	bookmark: 'Bookmarks are not shown. They stay in the Word file.',
	'content-control':
		'Content controls (form fields and placeholders) are shown as normal text. They stay in the Word file.',
	'custom-xml-markup':
		'Custom XML or smart tag markup is not shown; its text is. It stays in the Word file.',
	ruby: 'Pronunciation guides above characters are not shown. They stay in the Word file.',
	symbol: 'A symbol from a special font is shown as its closest standard character. The original stays in the Word file.',
	'symbol-missing':
		'A symbol from a special font has no matching character here and is not shown. It stays in the Word file.',
	'alternate-content':
		'Content that needs a newer program version is not shown. It stays in the Word file.',
	'imported-file':
		'The file contains another file that Word had not merged yet. Its text is imported here in the look of this document.',
	'imported-file-missing':
		'Text is missing: the file contains another file that cannot be read here. To get its text, open the document in Word, save it and import it again.',
	subdocument:
		'Text is missing: part of the document is in another, linked file. To get its text, open the document in Word, unlink the subdocument, save it and import it again.',
	'merged-cell-text':
		'Text hidden behind a merged table cell is not shown. It stays in the Word file.',
	'table-layout':
		'A table row that starts or ends away from the table edge is filled up with empty cells. The layout stays in the Word file.',
	'tracked-comment':
		'Tracked changes inside a comment are shown as accepted. They stay in the Word file.',
	'comment-content':
		'Images, tables or formatting inside a comment are shown as plain text only. The original stays in the Word file.',
	'comment-threads':
		'The file says which comments are replies or resolved, but some of this cannot be read. Those comments are shown as separate, open comments.',
	'comment-missing':
		'The text of a comment is missing from the file, so it cannot be shown.',
	'comment-unanchored': 'A comment is not attached to any text in the file.',
	'footnote-missing':
		'The text of a footnote is missing from the file, so it cannot be shown.',
	'footnote-unused':
		'A footnote nothing refers to is not shown. It stays in the Word file.',
	endnotes:
		'Endnotes are shown as footnotes. They stay endnotes in the Word file.',
	'editing-permission':
		'Editing permissions and document protection are not applied. They stay in the Word file.',
	macros: 'Macros are not shown or run. They stay in the Word file.',
	glossary:
		'Building blocks (AutoText) are not shown. They stay in the Word file.',
	signature:
		'The digital signature does not cover the changes made here and will be invalid after export.',
	'damaged-bytes':
		'A part of the file was changed or damaged after it was saved, so text may be wrong or missing. Compare it with the original.',
	'missing-part':
		'The file refers to a part it does not contain, so something is missing. Open the document in Word to check it.',
	'damaged-part':
		'A part of the file is damaged and could not be read. It stays in the Word file as it is.',
	'unknown-element':
		'The file contains something this importer does not know. It stays in the Word file.',
};

export class LossList {
	private items = new Map< string, Loss >();
	private examples = new Map< string, string[] >();
	private who = new Map< string, Map< string, number > >();

	add(
		code: string,
		key?: string,
		options: {
			severity?: Loss[ 'severity' ];
			count?: number;
			detail?: string;
			/** Up to three are quoted in the message. */
			example?: string;
			/** How many each person made. */
			who?: Map< string, number >;
		} = {}
	): void {
		const {
			severity = 'preserved',
			count = 1,
			detail,
			example,
			who,
		} = options;
		const id = `${ severity } ${ code } ${ detail ?? '' }`;
		let loss = this.items.get( id );
		if ( ! loss ) {
			loss = {
				severity,
				code,
				message:
					( MESSAGES[ code ] ?? MESSAGES[ 'unknown-element' ] ) +
					( detail ? ` (${ detail })` : '' ),
				count: 0,
			};
			this.items.set( id, loss );
		}
		loss.count += count;
		if ( who ) {
			const people = this.who.get( id ) ?? new Map();
			this.who.set( id, people );
			for ( const [ name, made ] of who ) {
				people.set( name, ( people.get( name ) ?? 0 ) + made );
			}
		}
		if ( example ) {
			const examples = this.examples.get( id ) ?? [];
			this.examples.set( id, examples );
			if ( examples.length < 3 && ! examples.includes( example ) ) {
				examples.push( example );
			}
		}
		if ( key ) {
			loss.keys ??= [];
			if (
				loss.keys.length < 200 &&
				loss.keys[ loss.keys.length - 1 ] !== key
			) {
				loss.keys.push( key );
			}
		}
	}

	/**
	 * Adds a loss with a message of its own.
	 *
	 * @param loss
	 */
	put( loss: Loss ): void {
		this.items.set( `${ loss.severity } ${ loss.code } ${ loss.message }`, {
			...loss,
		} );
	}

	/**
	 * Adds the losses of a file inside this one.
	 *
	 * @param other
	 */
	merge( other: LossList ): void {
		for ( const [ id, loss ] of other.items ) {
			const mine = this.items.get( id );
			if ( mine ) {
				mine.count += loss.count;
				mine.keys = [
					...( mine.keys ?? [] ),
					...( loss.keys ?? [] ),
				].slice( 0, 200 );
			} else {
				this.items.set( id, loss );
			}
			const examples = [
				...( this.examples.get( id ) ?? [] ),
				...( other.examples.get( id ) ?? [] ),
			];
			if ( examples.length ) {
				this.examples.set( id, examples.slice( 0, 3 ) );
			}
			const people = new Map( this.who.get( id ) );
			for ( const [ name, made ] of other.who.get( id ) ?? [] ) {
				people.set( name, ( people.get( name ) ?? 0 ) + made );
			}
			if ( people.size ) {
				this.who.set( id, people );
			}
		}
	}

	list(): Loss[] {
		return [ ...this.items ].map( ( [ id, loss ] ) => {
			let { message } = loss;
			const people = [ ...( this.who.get( id ) ?? [] ) ].map(
				( [ name, made ] ) => `${ name } (${ made })`
			);
			if ( people.length ) {
				const rest = people.length - 20;
				message += ` By ${ people.slice( 0, 20 ).join( '; ' ) }${
					rest > 0 ? ` and ${ rest } more` : ''
				}.`;
			}
			const examples = this.examples.get( id );
			if ( examples ) {
				const label =
					loss.code === 'custom-heading' ? 'Styles' : 'Examples';
				message += ` ${ label }: ${ examples
					.map( ( item ) => `“${ item }”` )
					.join( ', ' ) }.`;
			}
			return { ...loss, message };
		} );
	}
}
