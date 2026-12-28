/** What Word loads from other addresses, or starts, when it opens a file. */
import { decodeEntities } from './html.ts';
import { attr, descendants, parseXml, textContent } from './xml.ts';
import type { XmlElement } from './xml.ts';
import type { Loss } from './types.ts';
import { openPackage } from './zip.ts';
import type { OpcPackage } from './zip.ts';

type Kind =
	| 'program'
	| 'template'
	| 'picture'
	| 'object'
	| 'document'
	| 'frame'
	| 'data'
	| 'other';

export interface ExternalPart {
	kind: Kind;
	/** The address as the file has it. */
	target: string;
	/** Where it is, or the name of the program. */
	host: string;
}

const NAMES: Record< Kind, [ string, string ] > = {
	program: [ 'a link to another program', 'links to other programs' ],
	template: [ 'a document template', 'document templates' ],
	picture: [ 'a linked picture', 'linked pictures' ],
	object: [ 'a linked object', 'linked objects' ],
	document: [ 'a linked document', 'linked documents' ],
	frame: [ 'a frame', 'frames' ],
	data: [ 'a data source', 'data sources' ],
	other: [ 'other content', 'other items' ],
};

/** Kinds of relationships, in lower case. */
const RELATIONSHIPS: Record< string, Kind > = {
	attachedtemplate: 'template',
	image: 'picture',
	oleobject: 'object',
	package: 'object',
	subdocument: 'document',
	afchunk: 'document',
	frame: 'frame',
	mailmergesource: 'data',
	mailmergeheadersource: 'data',
	recipientdata: 'data',
};

const FIELDS: Record< string, Kind > = {
	INCLUDEPICTURE: 'picture',
	IMPORT: 'picture',
	INCLUDETEXT: 'document',
	INCLUDE: 'document',
	RD: 'document',
	LINK: 'object',
	// Data from a program, which Word starts if it does not run.
	DDE: 'object',
	DDEAUTO: 'object',
	DATABASE: 'data',
};

const UNKNOWN = 'an unknown address';
const UNKNOWN_PROGRAM = 'an unknown program';
const MAX_HOSTS = 5;
const MAX_LENGTH = 60;
/** Fields nested without end would repeat their code without end. */
const MAX_CODE = 5000;

function hostName( authority: string ): string {
	try {
		return new URL( `http://${ authority }/` ).hostname || UNKNOWN;
	} catch {
		return UNKNOWN;
	}
}

/**
 * The computer Word asks for an address, or undefined if it is on this one.
 * @param address
 */
export function hostOf( address: string ): string | undefined {
	const target = address
		// Addresses with these still work in Word and in browsers.

		.replace( /[\u0000-\u001f]/g, '' )
		.trim()
		.replace( /%5c/gi, '\\' );
	const isFile = /^file:/i.test( target );
	const path = ( isFile ? target.slice( 5 ) : target )
		.replace( isFile ? /%2f/gi : /$^/, '/' )
		.replace( /\\/g, '/' );
	const [ slashes ] = /^\/*/.exec( path )!;
	if ( isFile || slashes.length > 1 ) {
		// file:///C:/x is a path on this computer, file:////server/x is not.
		if ( slashes.length < 2 || ( isFile && slashes.length === 3 ) ) {
			return undefined;
		}
		const rest = path
			.slice( slashes.length )
			.replace( /^[?.]\/(?:UNC\/+)?/i, '' );
		const server = rest.split( '/' )[ 0 ];
		if ( ! server || /^(?:[a-z][:|].*|localhost)$/i.test( server ) ) {
			return undefined;
		}
		// server@SSL@8080 is a server reached over the web.
		return hostName( server.replace( /@(?:ssl|\d+)\b.*$/i, '' ) );
	}
	if ( ! /^[a-z][a-z\d+.-]+:/i.test( target ) || /^data:/i.test( target ) ) {
		return undefined;
	}
	// Addresses can hold another one, as in mhtml:https://….
	const inner = /^(?!(?:https?|ftps?):)[^:]+:.*?((?:https?|ftps?):.*)$/i.exec(
		target
	);
	try {
		return new URL( inner?.[ 1 ] ?? target ).hostname || UNKNOWN;
	} catch {
		return UNKNOWN;
	}
}

/**
 * The name of the program in the code of a DDE field, without its folder and
 * what it is told to do.
 * @param word Its first word.
 */
function programName( word = '' ): string {
	// Marks that reverse text could disguise the name.
	const path = word.replace( /["“”]|\p{C}/gu, '' ).trim();
	const [ , file ] =
		/([^\\/:]+\.(?:exe|com|bat|cmd|ps1|vbs|js|hta|scr|pif|lnk))(?=\s|$)/i.exec(
			path
		) ?? [];
	const name = ( file ?? path.split( /[\\/]/ ).pop()! ).trim();
	// The code of a field inside this one can only be worked out by Word.
	return ! name ||
		/^(?:QUOTE|SET|REF|IF|DOCPROPERTY|DOCVARIABLE)$/i.test( name )
		? UNKNOWN_PROGRAM
		: name;
}

/**
 * Addresses, and a program to start, in the code of a field.
 * @param code
 */
function fieldParts( code: string ): ExternalPart[] {
	const [ , name = '', rest = '' ] =
		/^\s*([a-z]+)([^]*)$/i.exec( code ) ?? [];
	const kind = FIELDS[ name.toUpperCase() ];
	if ( ! kind ) {
		return [];
	}
	// Backslashes are doubled in fields.
	const words = rest.match( /["“”][^"“”]*["“”]?|[^\s"“”]+/g ) ?? [];
	const program: ExternalPart[] = /^DDE/i.test( name )
		? [
				{
					kind: 'program',
					target: rest.trim(),
					host: programName( words[ 0 ] ),
				},
			]
		: [];
	const addresses = words.flatMap( ( word ): ExternalPart[] => {
		const target = word
			.replace( /["“”]/g, '' )
			.replace( /\\\\/g, '\\' )
			.replace( /^\\(?=[^\\\s]{2,}\\)/, '\\\\' );
		const host = hostOf( target );
		return host === undefined ? [] : [ { kind, target, host } ];
	} );
	return [ ...program, ...addresses ];
}

function partsIn( root: XmlElement ): ExternalPart[] {
	const found: ExternalPart[] = [];
	const open: Array< { code: string; inResult: boolean } > = [];
	const close = () => {
		const field = open.pop();
		if ( field ) {
			found.push( ...fieldParts( field.code ) );
			// A field in the code of another can hold its address.
			const outer = open[ open.length - 1 ];
			if ( outer && ! outer.inResult ) {
				outer.code += ` ${ field.code.slice( 0, MAX_CODE ) } `;
			}
		}
	};
	for ( const node of descendants( root ) ) {
		const field = open[ open.length - 1 ];
		switch ( node.tag ) {
			case 'w:fldSimple':
				found.push( ...fieldParts( attr( node, 'w:instr' ) ?? '' ) );
				break;
			case 'w:fldChar': {
				const type = attr( node, 'w:fldCharType' );
				if ( type === 'begin' ) {
					open.push( { code: '', inResult: false } );
				} else if ( type === 'separate' && field ) {
					field.inResult = true;
				} else if ( type === 'end' ) {
					close();
				}
				break;
			}
			case 'w:instrText':
			case 'w:delInstrText':
				if ( field && ! field.inResult ) {
					field.code += textContent( node );
				}
				break;
			case 'w:t': {
				// What a field in the code shows is part of the code.
				const outer = open[ open.length - 2 ];
				if ( field?.inResult && outer && ! outer.inResult ) {
					outer.code += textContent( node );
				}
				break;
			}
			case 'v:imagedata':
			case 'v:fill': {
				const target = attr( node, 'src' ) ?? '';
				const host = hostOf( target );
				if ( host !== undefined ) {
					found.push( { kind: 'picture', target, host } );
				}
				break;
			}
		}
	}
	while ( open.length ) {
		close();
	}
	return found;
}

/**
 * Addresses a web page loads by itself.
 * @param html
 */
function pageParts( html: string ): ExternalPart[] {
	const found: ExternalPart[] = [];
	const add = ( kind: Kind, target: string ) => {
		const host = hostOf( decodeEntities( target ) );
		if ( host !== undefined ) {
			found.push( { kind, target, host } );
		}
	};
	// Pages saved as one file break lines and write = as =3D.
	const source = html.replace( /=\r?\n/g, '' ).replace( /=3D/gi, '=' );
	for ( const [ tag, name ] of source.matchAll(
		/<([a-z][\w:-]*)(?=[\s/>])[^<>]*>/gi
	) ) {
		const isFrame = /^i?frame$/i.test( name );
		const isPicture = /^(?:img|input|v:imagedata|v:fill)$/i.test( name );
		const kindOf = ( attribute: string ): Kind => {
			if ( isFrame ) {
				return 'frame';
			}
			return isPicture || /^background$/i.test( attribute )
				? 'picture'
				: 'other';
		};
		for ( const [ , attribute, ...values ] of tag.matchAll(
			/\s(src|background|href|data|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi
		) ) {
			const isLink = /^href$/i.test( attribute );
			if ( ! isLink || /^(?:link|base)$/i.test( name ) ) {
				add(
					kindOf( attribute ),
					values.find( ( value ) => value !== undefined ) ?? ''
				);
			}
		}
	}
	for ( const [ , target ] of source.matchAll(
		/\burl\(\s*(?:&quot;|["'])?([^"'()\s]+?)(?:&quot;|["'])?\s*\)/gi
	) ) {
		add( 'picture', target );
	}
	return found;
}

/**
 * Files embedded with their text shown in the document.
 * @param pkg
 */
export function embeddedFiles( pkg: OpcPackage ): OpcPackage[] {
	return pkg.names().flatMap( ( name ) => {
		const [ , folder, part ] =
			/^(.*?)_rels\/([^/]*)\.rels$/i.exec( name ) ?? [];
		if ( part === undefined ) {
			return [];
		}
		try {
			return [ ...pkg.relationships( folder + part ).values() ].flatMap(
				( { kind, external, target } ) => {
					const bytes =
						! external && /^afchunk$/i.test( kind )
							? pkg.get( target )
							: undefined;
					// Zip files start with these letters.
					return bytes?.[ 0 ] === 0x50 && bytes[ 1 ] === 0x4b
						? openPackage( bytes )
						: [];
				}
			);
		} catch {
			return [];
		}
	} );
}

/**
 * Everything in a file that Word loads from another address, links aside.
 * @param pkg
 */
export function externalParts( pkg: OpcPackage ): ExternalPart[] {
	const found: ExternalPart[] = [];
	for ( const name of pkg.names() ) {
		// A damaged part has a notice of its own.
		try {
			const [ , folder, part ] =
				/^(.*?)_rels\/([^/]*)\.rels$/i.exec( name ) ?? [];
			if ( part !== undefined ) {
				for ( const relationship of pkg
					.relationships( folder + part )
					.values() ) {
					const { external, target } = relationship;
					const type = relationship.kind.toLowerCase();
					const host = external ? hostOf( target ) : undefined;
					if ( host !== undefined && type !== 'hyperlink' ) {
						const kind = RELATIONSHIPS[ type ] ?? 'other';
						found.push( { kind, target, host } );
					}
				}
			} else if (
				/\.(?:x?html?|mht(?:ml)?)$/i.test( name ) ||
				/html|rfc822/i.test( pkg.contentType( name ) )
			) {
				found.push( ...pageParts( pkg.text( name ) ?? '' ) );
			} else if (
				/\.xml$/i.test( name ) ||
				/\+xml$/i.test( pkg.contentType( name ) )
			) {
				const source = pkg.text( name ) ?? '';
				if ( /instr|fldChar|imagedata|:fill\b/i.test( source ) ) {
					found.push( ...partsIn( parseXml( source ).root ) );
				}
			}
		} catch {}
	}
	return found;
}

// The end of a long name says whose it is.
const short = ( host: string ) =>
	host.length > MAX_LENGTH ? `…${ host.slice( 1 - MAX_LENGTH ) }` : host;

/**
 * The notice for them, the same on import and export.
 * @param parts
 */
export function externalNotice( parts: ExternalPart[] ): Loss | undefined {
	if ( ! parts.length ) {
		return undefined;
	}
	const items = ( Object.keys( NAMES ) as Kind[] ).flatMap( ( kind ) => {
		const own = parts.filter( ( part ) => part.kind === kind );
		if ( ! own.length ) {
			return [];
		}
		const hosts = [ ...new Set( own.map( ( { host } ) => host ) ) ];
		const more = hosts.length - MAX_HOSTS;
		const [ one, many ] = NAMES[ kind ];
		return `${
			own.length > 1 ? `${ own.length } ${ many }` : one
		} (${ hosts.slice( 0, MAX_HOSTS ).map( short ).join( ', ' ) }${
			more > 0 ? ` and ${ more } more` : ''
		})`;
	} );
	return {
		severity: 'preserved',
		code: 'external-content',
		message: `Word can load these from outside this file when you open it: ${ items.join(
			', '
		) }. They stay in the Word file.`,
		count: parts.length,
	};
}

export const externalContent = ( pkg: OpcPackage ): Loss | undefined =>
	externalNotice( externalParts( pkg ) );
