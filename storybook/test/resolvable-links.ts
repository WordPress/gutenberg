import { globSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STORY_GLOBS } from '../story-globs';

const STORYBOOK_DIR = path.resolve( import.meta.dirname, '..' );
const ROOT_DIR = path.resolve( STORYBOOK_DIR, '..' );

/**
 * Returns the paths of the files whose text Storybook shows: its documents
 * and story files, the Markdown files that documents import, and the sources
 * of each package with stories, whose JSDoc the generated docs show.
 */
function getDocumentedFiles(): string[] {
	const storyFiles = globSync( STORY_GLOBS, { cwd: STORYBOOK_DIR } ).map(
		( file ) => path.resolve( STORYBOOK_DIR, file )
	);

	const markdownFiles = storyFiles
		.filter( ( file ) => file.endsWith( '.mdx' ) )
		.flatMap( ( file ) =>
			Array.from(
				readFileSync( file, 'utf8' ).matchAll(
					/from '([^']+\.md)\?raw'/g
				),
				( [ , specifier ] ) =>
					createRequire( file ).resolve( specifier )
			)
		);

	const packages = new Set(
		STORY_GLOBS.flatMap(
			( glob ) => glob.match( /^\.\.\/packages\/([^/]+)\// )?.[ 1 ] ?? []
		)
	);
	const sourceFiles = globSync(
		Array.from(
			packages,
			( name ) => `packages/${ name }/src/**/*.{js,jsx,ts,tsx}`
		),
		{ cwd: ROOT_DIR }
	).map( ( file ) => path.resolve( ROOT_DIR, file ) );

	return [
		...new Set( [ ...storyFiles, ...markdownFiles, ...sourceFiles ] ),
	].map( ( file ) => path.relative( ROOT_DIR, file ) );
}

/**
 * Returns the text of a file that Storybook shows: all of a Markdown or story
 * file, or the JSDoc comments of other scripts.
 *
 * @param file The file path, relative to the repository root.
 */
function getDocumentedText( file: string ): string {
	const source = readFileSync( path.join( ROOT_DIR, file ), 'utf8' );

	// Storybook shows the strings of a story file, such as descriptions and
	// status notes. In other scripts, code such as a regular expression can
	// look like a link.
	if ( /\.(mdx?|story\.\w+)$/.test( file ) ) {
		return source;
	}

	return source.match( /\/\*\*[\s\S]*?\*\//g )?.join( '\n' ) ?? '';
}

/**
 * Returns the IDs that Storybook gives the headings of a Markdown text, which
 * a `#` link targets. A heading in a code block shows as text, so it has no ID.
 *
 * @param markdown The Markdown text.
 */
function getHeadingIds( markdown: string ): Set< string > {
	const headings = markdown
		.replace( /^[ \t]*(`{3,}|~{3,})[\s\S]*?^[ \t]*\1/gm, '' )
		.matchAll( /^#+ (.+)$/gm );

	return new Set(
		Array.from( headings, ( [ , heading ] ) =>
			heading
				.toLowerCase()
				// Storybook slugs MDX headings with `github-slugger` after it renders
				// them, and headings of the `<Markdown>` block with `markdown-to-jsx`.
				// Both remove emphasis markers, such as the underscores of `_why_`.
				.replace( /[^\p{L}\p{N} -]/gu, '' )
				.trim()
				.replace( / /g, '-' )
		)
	);
}

describe( 'Storybook documentation', () => {
	const documents = getDocumentedFiles()
		.map( ( file ) => [ file, getDocumentedText( file ) ] )
		.filter( ( [ , text ] ) => text.includes( '](' ) );

	// A path to a file in the repository resolves against the Storybook URL,
	// not the repository, and the design system MCP server serves the same
	// text to agents that work outside the repository.
	it.each( documents )( '%s has links that resolve', ( file, text ) => {
		const headingIds = /\.mdx?$/.test( file )
			? getHeadingIds( text )
			: null;

		const brokenLinks = Array.from(
			text.matchAll( /(!?)\[[^\]]*\]\(([^)\s]+)/g )
		)
			// Some documents replace the image paths of the Markdown they show.
			.filter( ( [ , image ] ) => ! image )
			.map( ( [ , , href ] ) => href )
			.filter( ( href ) => {
				if ( URL.canParse( href ) || href.startsWith( '?path=' ) ) {
					return false;
				}

				if ( href.startsWith( '#' ) ) {
					return !! headingIds && ! headingIds.has( href.slice( 1 ) );
				}

				return true;
			} );

		expect( brokenLinks ).toEqual( [] );
	} );
} );
