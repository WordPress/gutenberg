const getSymbolTagsByName = require( '../get-symbol-tags-by-name' );
const { createProcessor } = require( './processor' );
const { getDefinitions, parseWithDefinitions } = require( './definitions' );

const cleanSpaces = ( paragraph ) =>
	paragraph
		? paragraph
				.split( '\n' )
				.map( ( sentence ) => sentence.trim() )
				.reduce( ( acc, current ) => acc + ' ' + current, '' )
				.trim()
		: '';

const LIST_ITEM_START = /^(?:[-*+]|(\d+)[.)])\s/;

/**
 * Joins the lines of a description rendered as a list item. A line starting
 * with a list marker starts a nested list item instead of joining the line
 * before it. As in CommonMark, an ordered list must start at 1 to interrupt
 * the text before it; later items may have any number.
 *
 * @param {string} paragraph Description.
 *
 * @return {string} Description for a list item.
 */
const cleanListItemSpaces = ( paragraph ) => {
	let isInList = false;
	return paragraph
		? paragraph
				.split( '\n' )
				.map( ( line ) => line.trim() )
				.reduce( ( acc, line ) => {
					const marker = LIST_ITEM_START.exec( line );
					if (
						marker &&
						( isInList ||
							marker[ 1 ] === undefined ||
							Number( marker[ 1 ] ) === 1 )
					) {
						isInList = true;
						return acc + '\n  ' + line;
					}
					return acc + ' ' + line;
				}, '' )
				.trim()
		: '';
};

const formatTag = ( title, tags, formatter, docs ) => {
	if ( tags && tags.length > 0 ) {
		docs.push( '\n' );
		docs.push( '\n' );
		docs.push( `*${ title }*` );
		docs.push( '\n' );
		docs.push( ...tags.map( ( tag ) => `\n${ formatter( tag ) }` ) );
	}
};

const formatExamples = ( tags, docs ) => {
	if ( tags && tags.length > 0 ) {
		docs.push( '\n' );
		docs.push( '\n' );
		docs.push( '*Usage*' );
		docs.push( '\n' );
		docs.push( '\n' );
		docs.push(
			...tags.map( ( tag ) => `${ tag.description }` ).join( '\n\n' )
		);
	}
};

const formatSince = ( tags, docs ) => {
	if ( tags && tags.length > 0 ) {
		docs.push( '\n' );
		docs.push( '\n' );
		docs.push( '*Changelog*' );
		docs.push( '\n' );
		docs.push( '\n' );
		docs.push(
			...tags.map(
				( tag ) =>
					`\n${ cleanSpaces(
						`\`${ tag.name }\` ${ tag.description }`
					) }`
			)
		);
	}
};

const formatDeprecated = ( tags, docs ) => {
	if ( tags && tags.length > 0 ) {
		docs.push( '\n' );
		docs.push(
			...tags.map(
				( tag ) =>
					`\n> **Deprecated** ${ cleanSpaces(
						`${ tag.name } ${ tag.description }`
					) }`
			)
		);
	}
};

const normalizeDescription = ( node, alertLine ) => {
	if ( node.type === 'githubAlert' ) {
		alertLine = node.position.start.line;
	}
	node.children?.forEach( ( child ) =>
		normalizeDescription( child, alertLine )
	);
	if ( node.type === 'text' && node.value ) {
		// Keep the alert marker on its own line.
		const bodyStart =
			node.position.start.line === alertLine
				? node.value.indexOf( '\n' ) + 1
				: 0;
		// Replace line breaks with spaces and remove line-ending hyphens.
		node.value =
			node.value.slice( 0, bodyStart ) +
			node.value
				.slice( bodyStart )
				.replace( /([A-Za-z])-\n([A-Za-z])/g, '$1$2' )
				.replace( /\n/g, ' ' );
	}
};

const formatDescription = ( description, definitions, docs ) => {
	const tree = parseWithDefinitions( description, definitions );
	normalizeDescription( tree );
	const processedDescription = createProcessor().stringify( tree );

	docs.push( '\n' );
	docs.push( '\n' );
	docs.push( processedDescription );
};

const getHeading = ( index, text ) => {
	return '#'.repeat( index ) + ' ' + text;
};

const getTypeOutput = ( tag ) => {
	// Types are copied from the doc comment as written, so `{ Foo }` keeps its
	// inner whitespace. Trim it so the code span does not carry it.
	const type = typeof tag.type === 'string' ? tag.type.trim() : tag.type;
	if ( tag.optional ) {
		return `\`[${ type }]\``;
	}
	return `\`${ type }\``;
};

module.exports = (
	rootDir,
	docPath,
	symbols,
	headingTitle,
	headingStartIndex,
	definitions
) => {
	const docs = [];
	let headingIndex = headingStartIndex || 1;
	if ( headingTitle ) {
		docs.push( getHeading( headingIndex, `${ headingTitle }` ) );
		headingIndex++;
	}
	docs.push( '\n' );
	docs.push( '\n' );
	symbols.sort( ( first, second ) => {
		const firstName = first.name.toUpperCase();
		const secondName = second.name.toUpperCase();
		if ( firstName < secondName ) {
			return -1;
		}
		if ( firstName > secondName ) {
			return 1;
		}
		return 0;
	} );
	if ( symbols && symbols.length > 0 ) {
		const documentDefinitions = [
			definitions,
			...symbols.map( ( symbol ) =>
				getDefinitions( symbol.description )
			),
		]
			.filter( Boolean )
			.join( '\n' );

		symbols.forEach( ( symbol ) => {
			docs.push( getHeading( headingIndex, symbol.name ) );
			formatDeprecated(
				getSymbolTagsByName( symbol, 'deprecated' ),
				docs
			);
			formatDescription( symbol.description, documentDefinitions, docs );
			formatTag(
				'Related',
				getSymbolTagsByName( symbol, 'see', 'link' ),
				( tag ) => {
					const name = tag.name.trim();
					const desc = tag.description.trim();

					// prettier-ignore
					return desc
						? `- ${ name } ${ desc }`
						: `- ${ name }`;
				},
				docs
			);
			formatExamples( getSymbolTagsByName( symbol, 'example' ), docs );
			formatTag(
				'Type',
				getSymbolTagsByName( symbol, 'type' ),
				( tag ) => {
					const type = tag.type && getTypeOutput( tag );
					const desc = cleanSpaces(
						`${ tag.name } ${ tag.description }`
					);

					// prettier-ignore
					return type
						? `- ${ type }${ desc }`
						: `- ${ desc }`;
				},
				docs
			);
			formatTag(
				'Parameters',
				getSymbolTagsByName( symbol, 'param' ),
				( tag ) => {
					const name = tag.name;
					const type = tag.type && getTypeOutput( tag );
					const desc = cleanListItemSpaces( tag.description );

					return type
						? `- *${ name }* ${ type }: ${ desc }`
						: `- *${ name }* ${ desc }`;
				},
				docs
			);
			formatTag(
				'Returns',
				getSymbolTagsByName( symbol, 'return' ),
				( tag ) => {
					const type = tag.type && getTypeOutput( tag );
					const desc = cleanListItemSpaces(
						`${ tag.name } ${ tag.description }`
					);

					// prettier-ignore
					return type
						? `- ${ type }: ${ desc }`
						: `- ${ desc }`;
				},
				docs
			);
			formatTag(
				'Type Definition',
				getSymbolTagsByName( symbol, 'typedef' ),
				( tag ) => {
					const name = tag.name;
					const type = getTypeOutput( tag );
					const desc = cleanSpaces( tag.description );
					return `- *${ name }* ${ type }${
						desc ? `: ${ desc }` : ''
					}`;
				},
				docs
			);
			formatTag(
				'Properties',
				getSymbolTagsByName( symbol, 'property' ),
				( tag ) => {
					const name = tag.name;
					const type = tag.type && getTypeOutput( tag );
					const desc = cleanListItemSpaces( tag.description );

					// prettier-ignore
					return type
						? `- *${ name }* ${ type }: ${ desc }`
						: `- *${ name }* ${ desc }`
				},
				docs
			);
			formatSince( getSymbolTagsByName( symbol, 'since' ), docs );
			docs.push( '\n' );
			docs.push( '\n' );
		} );
		docs.pop(); // Remove last \n, we want one blank line at the end of the file.
	} else {
		docs.push( 'Nothing to document.' );
		docs.push( '\n' );
	}
	return docs.join( '' );
};
