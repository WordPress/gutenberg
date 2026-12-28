/**
 * Imports many files into the real editor, decides everything with its
 * "Accept all" and "Reject all" buttons, saves, and compares the saved post:
 *
 * - `model`: with `resolveAll()` (what the converter expects);
 * - `markup`: with every tag and attribute of `resolveAll()`, formatting too;
 * - `source`: with the outline of the file itself (what the converter read);
 * - `google`: with what Google Docs gives for the file, where there is a record.
 *
 * The post is reloaded before it is compared and exported, and exported with
 * the menu item. `untouched` (exported before any decision, against the bytes
 * of the original) and `exported` (exported after, read back, against the
 * decided outline of the file) compare the files.
 *
 * With `--half`, it takes every file with changes and decides a random half one
 * by one with the buttons on the cards instead. After each press it compares
 * the editor with the model (`steps`), and at the end what is left: text,
 * authors, dates, and the changes in the exported file. The same `--seed` gives
 * the same decisions. `--blind` does not look between presses, so that each
 * follows the last at once, or after `--pace` milliseconds.
 *
 * `--chains n` adds n generated files of paragraphs that several people split,
 * joined and moved, from each of the generators in test/write and test/map.
 * The latter have no Word file, so nothing is compared with one. They are the
 * same ones for the same number, from `--first` on.
 *
 * `node test/e2e/batch.mjs [folder|file…] --out results.json [--referee folder]
 *  [--match text] [--limit n] [--jobs 2] [--half] [--seed n] [--blind]
 *  [--pace ms] [--chains n] [--first n]`
 */
import {
	existsSync,
	readFileSync,
	statSync,
	readdirSync,
	writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { compareOutlines } from '../../tools/compare.ts';
import { outlineOf } from '../../src/core/outline.ts';
import { readDocx } from '../../src/core/read.ts';
import {
	outlineOfContent,
	resolve,
	resolveAll,
} from '../../src/core/resolve.ts';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { fitPayloads } from '../../src/editor/fit-payloads.ts';
import * as t from './lib.mjs';
import { compareMarkup } from './markup.mjs';
import { chainOf } from '../map/chains.ts';
import { chainCase } from '../write/chains.ts';

// A generator that gives the same numbers for the same text.
const randomOf = ( name ) => {
	let seed = [ ...name ].reduce(
		( sum, letter ) => ( sum * 31 + letter.charCodeAt( 0 ) ) % 2147483647,
		7
	);
	return () => ( seed = ( seed * 48271 ) % 2147483647 ) / 2147483647;
};

const { values: options, positionals } = parseArgs( {
	allowPositionals: true,
	options: {
		out: { type: 'string' },
		referee: { type: 'string' },
		match: { type: 'string' },
		limit: { type: 'string' },
		jobs: { type: 'string', default: '2' },
		half: { type: 'boolean' },
		// Milliseconds between two decisions, and before saving.
		pace: { type: 'string', default: '0' },
		seed: { type: 'string', default: '1' },
		blind: { type: 'boolean' },
		chains: { type: 'string', default: '0' },
		first: { type: 'string', default: '0' },
	},
} );
const files = positionals
	.flatMap( ( path ) =>
		statSync( path ).isDirectory()
			? readdirSync( path )
					.filter( ( name ) => name.endsWith( '.docx' ) )
					.sort()
					.map( ( name ) => join( path, name ) )
			: [ path ]
	)
	.filter( ( path ) => ! options.match || path.includes( options.match ) )
	.slice( 0, options.limit ? Number( options.limit ) : undefined )
	.map( ( path ) => ( {
		name: basename( path ),
		read: () => {
			const bytes = new Uint8Array( readFileSync( path ) );
			return { bytes, doc: readDocx( bytes ) };
		},
	} ) );
for ( let i = 0; i < Number( options.chains ); i++ ) {
	const number = Number( options.first ) + i;
	files.push(
		{
			name: `chain-write-${ number }.docx`,
			read: () => {
				const { bytes } = chainCase( number );
				return { bytes, doc: readDocx( bytes ) };
			},
		},
		{
			name: `chain-map-${ number }.docx`,
			// The server wants some Word file. Nothing is compared with it.
			read: () => ( {
				bytes: fromWordPress( {
					content: '',
					notes: [],
					footnotes: [],
				} ).bytes,
				doc: chainOf( number ),
				isWithoutFile: true,
			} ),
		}
	);
}

const words = { accept: 'accepted', reject: 'rejected' };
const compare = ( expected, actual ) => {
	const result = compareOutlines( expected, actual );
	return { pass: result.pass, failures: result.failures.slice( 0, 5 ) };
};
const flat = ( text ) => text.replace( /\s+/g, ' ' ).trim();

const isOpen = ( note ) => note.kind === 'suggestion' && ! note.decision;

/**
 * Compares the editor, as it is now, with the model.
 *
 * Some suggestions only make sense together, like the halves of a move, and the
 * editor decides those with one button. So the model gets the decisions that
 * were recorded, and only a pressed one must be as pressed.
 *
 * @param {Object} page   Page with the editor open.
 * @param {Object} record What was imported, and the post made of it.
 */
async function lookAt( page, record ) {
	const { imported, made } = record;
	const saved = await t.exportData( page, made.post );
	const recorded = new Map(
		saved.notes.map( ( note ) => [ note.id, note.decision ] )
	);
	const decisions = {};
	for ( const note of imported.notes.filter( isOpen ) ) {
		const decision = recorded.get( made.notes[ note.id ] );
		if ( decision ) {
			decisions[ note.id ] =
				decision === words.accept ? 'accept' : 'reject';
		}
	}
	const model = resolve( imported, decisions );
	const { content, footnotes } = await page.evaluate( () => {
		const editor = window.wp.data.select( 'core/editor' );
		return {
			content: editor.getEditedPostContent(),
			footnotes: JSON.parse(
				editor.getEditedPostAttribute( 'meta' )?.footnotes || '[]'
			),
		};
	} );
	const rest = {
		...imported,
		content,
		footnotes,
		notes: saved.notes.filter( ( note ) => ! note.decision ),
	};
	// What is left, read both ways, says that text and markers are right.
	let result;
	for ( const side of [ 'accept', 'reject' ] ) {
		result = compare(
			outlineOfContent( resolveAll( model, side ), model.footnotes ),
			outlineOfContent( resolveAll( rest, side ), footnotes )
		);
		if ( ! result.pass ) {
			break;
		}
	}
	return { saved, decisions, model, result };
}

async function decideHalf(
	page,
	{ record, result, imported, doc, made, isWithoutFile }
) {
	const random = randomOf( `${ options.seed } ${ record.file }` );
	const chosen = imported.notes
		.filter( isOpen )
		.map( ( { id } ) => ( { id, sort: random() } ) )
		.sort( ( a, b ) => a.sort - b.sort )
		.slice( 0, Math.ceil( record.suggestions / 2 ) )
		.map( ( { id } ) => ( {
			id,
			decision: random() < 0.5 ? 'accept' : 'reject',
		} ) )
		// The order `resolve()` works in.
		.sort( ( a, b ) =>
			a.decision === 'reject' && b.decision === 'reject'
				? b.id - a.id
				: Number( a.decision === 'reject' ) -
						Number( b.decision === 'reject' ) || a.id - b.id
		);
	await t.openNotes( page );
	await page.waitForSelector( '.editor-collab-sidebar-bulk-actions', {
		timeout: 60000,
	} );
	const pressed = [];
	for ( const { id, decision } of chosen ) {
		record.stage = `half: ${ decision } ${ id }`;
		let isPressed;
		try {
			isPressed = await t.decideOne( page, made.notes[ id ], decision );
		} catch ( error ) {
			if (
				! /Original block deleted|no longer in the post/.test(
					error.message
				)
			) {
				throw error;
			}
			// An earlier decision took the block, but not this suggestion.
			result.dead = [ ...( result.dead ?? [] ), id ];
		}
		if ( isPressed ) {
			// No card may stay that offers a decision nobody can make.
			const off = () =>
				page
					.locator(
						'.interface-complementary-area button[aria-label="Accept suggestion"][aria-disabled="true"]'
					)
					.count();
			const offUntil = Date.now() + 2000;
			let disabled = await off();
			while ( disabled && Date.now() < offUntil ) {
				await page.waitForTimeout( 100 );
				disabled = await off();
			}
			result.disabled = Math.max( result.disabled ?? 0, disabled );
			pressed.push( { id, decision } );
			if ( ! options.blind ) {
				// The editor may still be busy with others of the group.
				const until = Date.now() + 5000;
				let look = await lookAt( page, { imported, made } );
				while ( ! look.result.pass && Date.now() < until ) {
					await page.waitForTimeout( 250 );
					look = await lookAt( page, { imported, made } );
				}
				result.steps ??= { pass: true, failures: [], of: 0 };
				result.steps.of++;
				if ( ! look.result.pass ) {
					result.steps.pass = false;
					result.steps.failures.push( {
						...look.result.failures[ 0 ],
						press: pressed.length,
						note: id,
						decision,
						decisions: look.decisions,
					} );
				}
			}
		}
		if ( Number( options.pace ) ) {
			await page.waitForTimeout( Number( options.pace ) );
		}
	}
	result.pressed = pressed.length;
	record.stage = 'half: save';
	await t.save( page );
	await t.openEditor( page, made.post );
	record.stage = 'half: compare';
	result.invalid.push( ...( await t.invalidBlocks( page ) ) );
	const look = await lookAt( page, { imported, made } );
	const { saved, decisions, model } = look;
	const unlike = pressed.filter(
		( { id, decision } ) => decisions[ id ] !== decision
	);
	result.recorded = {
		pass: unlike.length === 0,
		failures: unlike.map( ( { id, decision } ) => ( {
			category: 'decision',
			expected: `${ id } ${ decision }`,
			actual: String( decisions[ id ] ),
		} ) ),
	};
	result.together = Object.keys( decisions ).length - pressed.length;
	result.model = look.result;
	const stored = new Map( saved.notes.map( ( note ) => [ note.id, note ] ) );
	const facts = ( notes, idOf ) =>
		notes
			.map(
				( note ) =>
					`${ idOf( note ) } ${ note.author } ${ note.date ?? '' }`
			)
			.sort();
	const wanted = facts( model.notes, ( note ) => made.notes[ note.id ] );
	const kept = facts(
		model.notes
			.map( ( note ) => stored.get( made.notes[ note.id ] ) )
			.filter( ( note ) => note && ! note.decision ),
		( note ) => note.id
	);
	result.remaining = wanted.length;
	result.authorsAndDates = {
		pass: JSON.stringify( wanted ) === JSON.stringify( kept ),
		failures: [
			{
				category: 'note',
				expected: wanted
					.filter( ( item ) => ! kept.includes( item ) )
					.join( '; ' ),
				actual: kept
					.filter( ( item ) => ! wanted.includes( item ) )
					.join( '; ' ),
			},
		],
	};
	if ( isWithoutFile ) {
		return;
	}
	record.stage = 'half: export';
	const reread = readDocx( await t.exportFile( page ) );
	result.exported = compare(
		outlineOfContent( resolveAll( model, 'accept' ), model.footnotes ),
		outlineOf( reread, 'accept' )
	);
	if ( result.exported.pass ) {
		result.exported = compare(
			outlineOfContent( resolveAll( model, 'reject' ), model.footnotes ),
			outlineOf( reread, 'reject' )
		);
	}
	const who = ( list ) =>
		new Set(
			list.map( ( { author, date } ) => `${ author } ${ date ?? '' }` )
		);
	const before = who( Object.values( doc.changes ) );
	const inFile = who( Object.values( reread.changes ) );
	const open = who(
		model.notes.filter( isOpen ).map( ( note ) => note.word )
	);
	result.exportedPeople = {
		pass:
			[ ...open ].every( ( item ) => inFile.has( item ) ) &&
			[ ...inFile ].every( ( item ) => before.has( item ) ),
		failures: [
			{
				category: 'people',
				expected: [ ...open ]
					.filter( ( item ) => ! inFile.has( item ) )
					.join( '; ' ),
				actual: [ ...inFile ]
					.filter( ( item ) => ! before.has( item ) )
					.join( '; ' ),
			},
		],
	};
}

async function runFile( context, file ) {
	const record = { file: file.name, stage: 'read', decisions: {} };
	const page = await t.newPage( context );
	const posts = [];
	const watch = { started: Date.now() };
	try {
		let bytes, doc, isWithoutFile;
		try {
			( { bytes, doc, isWithoutFile } = file.read() );
		} catch ( error ) {
			record.refused = `${ error.code ?? error.name }: ${ error.message }`;
			return record;
		}
		record.stage = 'convert';
		const converted = toWordPress( doc );
		const imported = fitPayloads( converted, 65536, 'too large' );
		record.suggestions = imported.notes.filter(
			( note ) => note.kind === 'suggestion'
		).length;
		record.comments = imported.notes.length - record.suggestions;
		record.tooLarge = converted.notes.length - imported.notes.length;
		record.losses = imported.losses.map(
			( loss ) => `${ loss.severity }:${ loss.code }`
		);
		// The sidebar folds the middle replies of a long thread.
		const names = new Set(
			imported.notes
				.filter( ( note ) => ! note.parent )
				.map( ( note ) => note.author )
		);
		if ( options.half && ! record.suggestions ) {
			record.skipped = true;
			return record;
		}
		const refereeFile =
			options.referee &&
			join( options.referee, record.file.replace( /\.docx$/, '.json' ) );
		const referee =
			refereeFile && existsSync( refereeFile )
				? JSON.parse( readFileSync( refereeFile, 'utf8' ) )
				: null;
		const data = {
			title: record.file,
			content: imported.content,
			notes: imported.notes,
			footnotes: imported.footnotes,
			media: Object.values( imported.media ).map(
				( { part, contentType } ) => ( { part, contentType } )
			),
			losses: imported.losses,
			stats: imported.stats,
			file: {
				name: record.file,
				data: Buffer.from( bytes ).toString( 'base64' ),
			},
		};
		// Without suggestions there is nothing to decide: one pass is enough.
		const modes = record.suggestions
			? [ 'accept', 'reject' ]
			: [ 'accept' ];
		for ( const decision of options.half ? [ 'half' ] : modes ) {
			const result = ( record.decisions[ decision ] = {} );
			record.stage = `${ decision }: import`;
			const response = await context.request.post(
				`${ t.BASE }/wp-json/docx-review/v1/import`,
				{ data, headers: context.auth, timeout: 300000 }
			);
			const made = await response.json();
			if ( ! response.ok() ) {
				throw new Error( `${ response.status() } ${ made.message }` );
			}
			posts.push( made.post );
			record.serverLosses = made.report.losses
				.slice( imported.losses.length )
				.map( ( loss ) => `${ loss.severity }:${ loss.code }` );
			record.stage = `${ decision }: open`;
			page.problems.length = 0;
			await t.openEditor( page, made.post );
			result.invalid = await t.invalidBlocks( page );
			if ( decision === 'half' ) {
				record.stage = 'half: decide';
				await decideHalf( page, {
					record,
					result,
					imported,
					doc,
					made,
					isWithoutFile,
				} );
				if ( result.dead ) {
					// The bar decides what is still in the post, and closes the rest.
					record.stage = 'half: accept the rest';
					const bar = page.locator(
						'.editor-collab-sidebar-bulk-actions'
					);
					await t.openNotes( page );
					await page.waitForTimeout( 2000 );
					result.hasBar = await bar.isVisible();
					if ( result.hasBar ) {
						await t.decideAll( page, 'accept' );
						await t.save( page );
					}
					// By status: what lost its text is out of date, not open.
					result.afterAll = await page.evaluate( async ( post ) => {
						const notes = await window.wp.apiFetch( {
							path: `/wp/v2/comments?type=note&status=all&context=edit&per_page=100&post=${ post }`,
						} );
						return notes.reduce( ( counts, { meta } ) => {
							const status =
								meta?._wp_suggestion_status || 'none';
							counts[ status ] = ( counts[ status ] ?? 0 ) + 1;
							return counts;
						}, {} );
					}, made.post );
				}
				result.problems = [ ...page.problems ];
				continue;
			}
			if ( decision === 'accept' && ! isWithoutFile ) {
				record.stage = 'export untouched';
				record.untouched = {
					pass: Buffer.from( await t.exportFile( page ) ).equals(
						Buffer.from( bytes )
					),
				};
			}
			if ( record.suggestions ) {
				record.stage = `${ decision }: sidebar`;
				await t.openNotes( page );
				await page.waitForSelector(
					'.editor-collab-sidebar-bulk-actions',
					{ timeout: 60000 }
				);
				await page.waitForTimeout( 500 );
				if ( decision === 'accept' ) {
					const sidebar = flat(
						await page
							.locator( '.interface-complementary-area' )
							.innerText()
					);
					record.missingNames = [ ...names ].filter(
						( name ) =>
							! sidebar.includes(
								flat( name )
									.replaceAll( '<', '‹' )
									.replaceAll( '>', '›' ) || 'Unknown author'
							)
					);
				}
				record.stage = `${ decision }: decide`;
				result.notice = await t.decideAll( page, decision );
				record.stage = `${ decision }: save`;
				await t.save( page );
				record.stage = `${ decision }: reload`;
				await t.openEditor( page, made.post );
				result.invalid.push( ...( await t.invalidBlocks( page ) ) );
			}
			record.stage = `${ decision }: compare`;
			const saved = await t.exportData( page, made.post );
			result.undecided = saved.notes.filter(
				( note ) =>
					note.kind === 'suggestion' &&
					note.decision !== words[ decision ]
			).length;
			result.leftovers = (
				saved.content.match( /wp-suggestion-|"suggestion":/g ) ?? []
			).length;
			const content = await t.contentOf( page );
			const outline = outlineOfContent( content, saved.footnotes );
			result.model = compare(
				outlineOfContent(
					resolveAll( imported, decision ),
					imported.footnotes
				),
				outline
			);
			result.markup = compareMarkup(
				resolveAll( imported, decision ),
				content
			);
			result.source = compare( outlineOf( doc, decision ), outline );
			if ( referee?.[ words[ decision ] ] ) {
				result.google = compare(
					referee[ words[ decision ] ],
					outline
				);
			}
			if ( isWithoutFile ) {
				result.problems = [ ...page.problems ];
				continue;
			}
			record.stage = `${ decision }: export`;
			const reread = readDocx( await t.exportFile( page ) );
			// Decided changes are gone from the file, so both readings of it
			// have to be the decided text.
			result.exported = compare(
				outlineOf( doc, decision ),
				outlineOf( reread, 'accept' )
			);
			if ( result.exported.pass ) {
				result.exported = compare(
					outlineOf( doc, decision ),
					outlineOf( reread, 'reject' )
				);
			}
			result.exportComments = [
				doc.comments.length,
				reread.comments.length,
			];
			result.problems = [ ...page.problems ];
		}
		record.stage = 'done';
	} catch ( error ) {
		record.error = String( error.message ).slice( 0, 600 );
		record.problems = page.problems.slice( 0, 5 );
	} finally {
		for ( const post of posts ) {
			await context.request
				.delete(
					`${ t.BASE }/wp-json/wp/v2/posts/${ post }?force=true`,
					{ headers: context.auth }
				)
				.catch( () => {} );
		}
		await page.close().catch( () => {} );
		record.seconds =
			Math.round( ( Date.now() - watch.started ) / 100 ) / 10;
	}
	return record;
}

const { browser, context } = await t.start();
context.auth = {
	'X-WP-Nonce': await (
		await context.request.get(
			`${ t.BASE }/wp-admin/admin-ajax.php?action=rest-nonce`
		)
	).text(),
};
const results = [];
const queue = [ ...files ];
await Promise.all(
	Array.from( { length: Number( options.jobs ) }, async () => {
		while ( queue.length ) {
			results.push( await runFile( context, queue.shift() ) );
			if ( options.out ) {
				writeFileSync(
					options.out,
					JSON.stringify( results, null, 1 )
				);
			}
		}
	} )
);
await browser.close();

const each = ( record ) => Object.values( record.decisions );
const countFiles = ( test ) => results.filter( test ).length;
const rate = ( key ) => {
	const compared = results.flatMap( ( record ) =>
		each( record )
			.filter( ( decision ) => decision[ key ] )
			.map( ( decision ) => decision[ key ] )
	);
	const categories = {};
	for ( const { pass, failures } of compared ) {
		if ( ! pass ) {
			const name = failures[ 0 ]?.category ?? 'unknown';
			categories[ name ] = ( categories[ name ] ?? 0 ) + 1;
		}
	}
	return {
		pass: compared.filter( ( { pass } ) => pass ).length,
		of: compared.length,
		firstFailure: categories,
	};
};
console.log(
	JSON.stringify(
		{
			files: results.length,
			skipped: countFiles( ( r ) => r.skipped ),
			refused: countFiles( ( r ) => r.refused ),
			stopped: results
				.filter( ( r ) => r.error )
				.map(
					( r ) =>
						`${ r.file } [${ r.stage }] ${ r.error.split( '\n' )[ 0 ] }`
				),
			steps: rate( 'steps' ),
			presses: results.reduce(
				( sum, record ) =>
					sum + ( record.decisions.half?.steps?.of ?? 0 ),
				0
			),
			model: rate( 'model' ),
			markup: rate( 'markup' ),
			source: rate( 'source' ),
			google: rate( 'google' ),
			exported: rate( 'exported' ),
			recorded: rate( 'recorded' ),
			authorsAndDates: rate( 'authorsAndDates' ),
			exportedPeople: rate( 'exportedPeople' ),
			untouched: `${ countFiles(
				( r ) => r.untouched?.pass
			) } of ${ countFiles( ( r ) => r.untouched ) }`,
			commentsLostInExport: countFiles( ( r ) =>
				each( r ).some(
					( { exportComments: [ before, after ] = [ 0, 0 ] } ) =>
						after !== before
				)
			),
			invalidBlocks: countFiles( ( r ) =>
				each( r ).some( ( d ) => d.invalid?.length )
			),
			undecided: countFiles( ( r ) =>
				each( r ).some( ( d ) => d.undecided || d.leftovers )
			),
			disabledAccept: countFiles( ( r ) =>
				each( r ).some( ( { disabled } ) => disabled )
			),
			deadCards: countFiles( ( r ) =>
				each( r ).some( ( { dead } ) => dead )
			),
			missingNames: countFiles( ( r ) => r.missingNames?.length ),
			serverLosses: countFiles( ( r ) => r.serverLosses?.length ),
			tooLarge: countFiles( ( r ) => r.tooLarge ),
			failedRequests: countFiles( ( r ) =>
				each( r ).some( ( d ) =>
					d.problems?.some( ( text ) => ! text.startsWith( 'slow' ) )
				)
			),
		},
		null,
		1
	)
);
