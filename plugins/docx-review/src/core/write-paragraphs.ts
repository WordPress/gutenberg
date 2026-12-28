/** Paragraphs around their runs: tag, properties, tracked marks and moves. */
import { asFragment } from './write-pairs.ts';
import type { Paragraph } from './types.ts';
import { textAlignOf } from './blocks.ts';
import { attr, child, descendants } from './xml.ts';
import type { XmlElement } from './xml.ts';
import type { Leaf, LeafFormat } from './write-leaves.ts';
import type { PackageWriter } from './write-package.ts';
import { separate } from './write-joined.ts';
import { openTag, Properties } from './write-props.ts';
import type { RunContext, Status } from './write-runs.ts';
import { addMarks, markChangesOf, setMark } from './write-tables.ts';

export interface ParagraphOptions {
	/** Suggestions on the paragraph as a whole. */
	status: Status;
	/** The paragraph it replaces. */
	element?: XmlElement;
	/** The block an import makes of that paragraph, or of the model. */
	base?: Leaf;
	baseStatus?: Status;
	/** A paragraph to take the properties from. */
	model?: XmlElement;
	/** Whether its mark is written anew. */
	isRemarked?: boolean;
	/** Changes on other marks that this one takes over. */
	lent?: XmlElement[];
	/** Changes for its mark that no block shows. */
	idle?: XmlElement[];
}

const same = ( a: unknown, b: unknown ) =>
	JSON.stringify( a ?? null ) === JSON.stringify( b ?? null );

const listShape = ( { list }: LeafFormat ) =>
	list && [ list.ordered, list.level ];

const isSameShape = ( a: LeafFormat, b: LeafFormat ) =>
	same( a.heading, b.heading ) &&
	same( a.align, b.align ) &&
	same( listShape( a ), listShape( b ) ) &&
	!! a.quote === !! b.quote &&
	!! a.caption === !! b.caption;

const kindOf = ( { heading, list, quote, caption }: LeafFormat ) => {
	if ( caption ) {
		return 'caption';
	}
	if ( heading ) {
		return `h${ heading }`;
	}
	if ( list ) {
		return `list ${ list.ordered }`;
	}
	return quote ? 'quote' : 'p';
};

/**
 * Whether a suggestion changes what a paragraph is. The number a list starts
 * with is no property of its paragraphs: it follows from the ones above.
 * @param marker
 * @param marker.type
 * @param marker.after
 */
const isProposal = ( { type, after }: Leaf[ 'markers' ][ 0 ] ) =>
	type === 'pending-attributes' &&
	Object.keys( after ?? {} ).some( ( key ) => key !== 'start' );

export class ParagraphWriter {
	private writer: PackageWriter;
	private context: RunContext;
	private paragraphs: Map< string, Paragraph >;
	private leaves: Leaf[];
	/** Paragraphs of the file, by key, to model new ones on. */
	private elements: Map< string, XmlElement >;
	/** What the file has for each of them. */
	private imported = new Map< string, Leaf >();

	constructor(
		writer: PackageWriter,
		context: RunContext,
		paragraphs: Map< string, Paragraph >,
		leaves: Leaf[],
		elements: Map< string, XmlElement >,
		imported: Leaf[]
	) {
		for ( const leaf of imported ) {
			this.imported.set( leaf.key!, leaf );
		}
		this.writer = writer;
		this.context = context;
		this.paragraphs = paragraphs;
		this.leaves = leaves;
		this.elements = elements;
	}

	/**
	 * A whole paragraph around its content.
	 * @param leaf
	 * @param content
	 * @param root0
	 * @param root0.status
	 * @param root0.element
	 * @param root0.base
	 * @param root0.baseStatus
	 * @param root0.model
	 * @param root0.isRemarked
	 * @param root0.lent
	 * @param root0.idle
	 */
	paragraph(
		leaf: Leaf,
		content: string,
		{
			status,
			element,
			base,
			baseStatus,
			model,
			isRemarked,
			lent = [],
			idle = [],
		}: ParagraphOptions
	): string {
		const { prefix } = this.context;
		let from = base;
		let source = element ?? model;
		if (
			! source ||
			( ! element && ! isSameShape( base?.format ?? {}, leaf.format ) )
		) {
			const near = this.nearest( leaf );
			if ( near || ! source ) {
				from = near;
				source = near && this.elements.get( near.key! );
			}
		}
		const pPr = child( source, 'w:pPr' );
		const properties = new Properties( 'pPr', prefix, pPr );
		if ( ! element ) {
			properties.remove(
				'sectPr',
				'pageBreakBefore',
				'framePr',
				'pPrChange'
			);
		}
		this.shape( properties, leaf, this.asWritten( from ), pPr );
		if ( ! element || isRemarked || ! same( status, baseStatus ) ) {
			setMark( properties, status, this.context, pPr, [
				...markChangesOf( element ),
				...lent,
			] );
		}
		if ( idle.length ) {
			addMarks( properties, prefix, idle );
		}
		if ( ! element && properties.has( 'rPr' ) ) {
			// What somebody changed in the model is no change here.
			properties.set(
				'rPr',
				properties
					.get( 'rPr' )!
					.replace(
						/<([\w.-]*:)?rPrChange\b[^>]*[^/]>[^]*?<\/\1rPrChange>/,
						''
					)
			);
		}
		if ( leaf.kind === 'line' && ! element ) {
			properties.set(
				'pBdr',
				properties.element(
					'pBdr',
					{},
					properties.element( 'bottom', {
						val: 'single',
						sz: '6',
						space: '1',
						color: 'auto',
					} )
				)
			);
		}
		// What another program noted about the properties stays with them.
		const start = element && pPr?.attributes.length ? openTag( pPr ) : '';
		const mark = start && child( pPr, 'w:rPr' );
		const markStart = mark ? openTag( mark ) : `<${ prefix }rPr>`;
		return separate(
			`${ element ? openTag( element ) : `<${ prefix }p>` }${
				start
					? `${ start }${ properties
							.inner()
							.replace(
								`<${ prefix }rPr>`,
								() => markStart
							) }</${ prefix }pPr>`
					: properties
			}`,
			content,
			`${ prefix }p`
		);
	}

	/**
	 * A block with the heading its paragraph has in the file. The block can show
	 * another one, that of the paragraph it is to be merged with.
	 * @param leaf
	 */
	private asWritten( leaf: Leaf | undefined ): Leaf | undefined {
		const own = this.paragraphs.get( leaf?.key ?? '' );
		if ( ! leaf || ! own || ! this.context.isRetry ) {
			return leaf;
		}
		const isBefore = leaf.markers.some( isProposal );
		const { heading } =
			( isBefore && own.formatChange?.before ) || own.format;
		return heading === leaf.format.heading
			? leaf
			: { ...leaf, format: { ...leaf.format, heading } };
	}

	/**
	 * Brings the properties in line with what the block shows and proposes.
	 * @param properties
	 * @param leaf
	 * @param base
	 * @param pPr
	 */
	private shape(
		properties: Properties,
		leaf: Leaf,
		base: Leaf | undefined,
		pPr: XmlElement | undefined
	) {
		const proposal = ( item?: Leaf ) => item?.markers.find( isProposal );
		const now = proposal( leaf );
		const former = proposal( base );
		if (
			isSameShape( base?.format ?? {}, leaf.format ) &&
			same( now?.after, former?.after )
		) {
			return;
		}
		if ( former ) {
			// The block shows what the change replaces.
			const before = new Properties(
				'pPr',
				this.context.prefix,
				child( child( pPr, 'w:pPrChange' ), 'w:pPr' )
			);
			const kept = properties.items.filter( ( { local } ) =>
				[ 'rPr', 'sectPr' ].includes( local )
			);
			properties.items = before.items;
			kept.forEach( ( { local, xml } ) => properties.set( local, xml ) );
		}
		this.reshape( properties, base?.format ?? {}, leaf.format, leaf, base );
		if ( ! now ) {
			return;
		}
		const after: LeafFormat = { ...leaf.format };
		for ( const [ key, value ] of Object.entries( now.after! ) ) {
			if ( key === 'level' ) {
				after.heading = value ?? 2;
			} else if ( key === 'style' ) {
				after.align = textAlignOf( { style: value } ) ?? undefined;
			}
		}
		if ( isSameShape( after, leaf.format ) ) {
			return;
		}
		const before = properties
			.clone()
			.remove( 'rPr', 'sectPr', 'pPrChange' );
		this.reshape( properties, leaf.format, after, leaf, base );
		const p = this.context.prefix;
		properties.set(
			'pPrChange',
			`<${ p }pPrChange ${ this.context.revision(
				String( now.commentId )
			) }><${ p }pPr>${ before.inner() }</${ p }pPr></${ p }pPrChange>`
		);
	}

	private reshape(
		properties: Properties,
		from: LeafFormat,
		to: LeafFormat,
		leaf: Leaf,
		base: Leaf | undefined
	) {
		if ( to.caption && ! from.caption ) {
			properties.remove( 'outlineLvl' ).setValue( 'pStyle', {
				val: this.writer.style( 'Caption' ),
			} );
		} else if (
			from.heading !== to.heading ||
			!! from.quote !== !! to.quote
		) {
			properties.remove( 'outlineLvl' );
			if ( to.heading ) {
				properties.setValue( 'pStyle', {
					val: this.writer.style( `Heading${ to.heading }` ),
				} );
			} else if ( to.quote ) {
				properties.setValue( 'pStyle', {
					val: this.writer.style( 'Quote' ),
				} );
			} else {
				properties.remove( 'pStyle' );
			}
		}
		if ( ! same( listShape( from ), listShape( to ) ) ) {
			if ( to.list ) {
				const { numId, level } = this.numbering( leaf, base );
				const numPr = new Properties( 'numPr', this.context.prefix )
					.setValue( 'ilvl', { val: String( level ) } )
					.setValue( 'numId', { val: numId } );
				properties.set( 'numPr', numPr.toString() );
			} else {
				const isDirect = properties.has( 'numPr' );
				properties.remove( 'numPr' );
				if ( /list/i.test( properties.value( 'pStyle' ) ?? '' ) ) {
					properties.remove( 'pStyle' );
				} else if ( ! isDirect && properties.has( 'pStyle' ) ) {
					// The style has the numbering: only 0 turns it off.
					properties.set(
						'numPr',
						new Properties( 'numPr', this.context.prefix )
							.setValue( 'numId', { val: '0' } )
							.toString()
					);
				}
			}
			properties.remove( 'ind' );
		}
		if ( from.align !== to.align ) {
			properties.setValue( 'jc', { val: to.align ?? 'left' } );
		}
	}

	/**
	 * Numbering for an item: that of its list, or a new one.
	 * @param leaf
	 * @param base
	 */
	private numbering(
		leaf: Leaf,
		base: Leaf | undefined
	): { numId: string; level: number } {
		const { list } = leaf.format;
		const clamp = ( level: number ) => Math.min( Math.max( level, 0 ), 8 );
		const known = ( item: Leaf | undefined ) => {
			const own = this.paragraphs.get( item?.key ?? '' )?.format.list;
			return own && own.ordered === list!.ordered ? own : undefined;
		};
		const own = known( base );
		if ( own && base!.format.list ) {
			return {
				numId: own.numId,
				level: clamp(
					own.level + list!.level - base!.format.list.level
				),
			};
		}
		// Others in the list, nested ones too: they are next to each other.
		const at = this.leaves.indexOf( leaf );
		for ( const step of [ -1, 1 ] ) {
			for (
				let i = at + step;
				this.leaves[ i ]?.format.list;
				i += step
			) {
				const other = this.leaves[ i ];
				const format = known( other );
				if ( format && other.format.list!.id === list!.id ) {
					return { numId: format.numId, level: format.level };
				}
			}
		}
		return {
			numId: this.writer.list(
				`l${ list!.id }`,
				list!.ordered,
				list!.start
			),
			level: clamp( list!.level ),
		};
	}

	/**
	 * The nearest block of the file that looks like this one.
	 * @param leaf
	 */
	private nearest( leaf: Leaf ): Leaf | undefined {
		const at = this.leaves.indexOf( leaf );
		const kind = kindOf( leaf.format );
		for ( let i = 1; i < this.leaves.length; i++ ) {
			for ( const other of [
				this.leaves[ at - i ],
				this.leaves[ at + i ],
			] ) {
				const own = this.imported.get( other?.key ?? '' );
				if (
					own &&
					other?.kind === 'text' &&
					other.key &&
					this.elements.get( other.key )?.tag === 'w:p' &&
					kindOf( other.format ) === kind &&
					isSameShape( other.format, leaf.format ) &&
					isSameShape( own.format, leaf.format ) &&
					! other.markers.length
				) {
					return own;
				}
			}
		}
		return undefined;
	}

	/**
	 * What must stay of a paragraph that goes: the end of a section, and the
	 * part of a field that began or ends in another paragraph.
	 * @param element
	 */
	remnant( element: XmlElement ): string {
		const pPr = child( element, 'w:pPr' );
		const section = child( pPr, 'w:sectPr' );
		let depth = 0;
		let fields = '';
		let isOpen = false;
		for ( const item of descendants( element, 'w:fldChar' ) ) {
			const type = attr( item, 'w:fldCharType' );
			depth += Number( type === 'begin' ) - Number( type === 'end' );
			isOpen ||= depth < 0;
		}
		if ( depth || isOpen ) {
			for ( const run of descendants( element, 'w:r' ) ) {
				if (
					child( run, 'w:fldChar' ) ||
					child( run, 'w:instrText' ) ||
					child( run, 'w:delInstrText' )
				) {
					let xml = run.src.slice( run.start, run.end );
					for (
						let at = run.parent as XmlElement;
						at && at !== element;
						at = at.parent as XmlElement
					) {
						if ( /^w:(ins|del)$/.test( at.tag ) ) {
							xml =
								at.src.slice( at.start, at.innerStart ) +
								xml +
								at.src.slice( at.innerEnd, at.end );
						}
					}
					fields += xml;
				}
			}
		}
		if ( ! section && ! fields ) {
			return '';
		}
		if ( ! section ) {
			return asFragment( fields );
		}
		const { prefix } = this.context;
		// The paragraph itself can be in another place, with its id.
		const open = openTag( element ).replace(
			/\s[\w.-]+:(?:paraId|textId)="[^"]*"/g,
			''
		);
		return `${ open }${ new Properties( 'pPr', prefix, pPr ).remove(
			'numPr',
			'pPrChange'
		) }${ fields }</${ prefix }p>`;
	}

	/**
	 * A paragraph as it is, for another place.
	 * @param element
	 */
	withoutSection( element: XmlElement ): string {
		const xml = element.src.slice( element.start, element.end );
		const section = child( child( element, 'w:pPr' ), 'w:sectPr' );
		return section
			? xml.slice( 0, section.start - element.start ) +
					xml.slice( section.end - element.start )
			: xml;
	}

	/**
	 * Turns the insertion or deletion of a paragraph into half of a move.
	 * @param xml
	 * @param side
	 * @param name
	 * @param revision
	 */
	moved(
		xml: string,
		side: 'from' | 'to',
		name: string,
		revision: string
	): string {
		const p = this.context.prefix;
		const [ old, tag ] =
			side === 'from' ? [ 'del', 'moveFrom' ] : [ 'ins', 'moveTo' ];
		// Changes other people made to the text keep their own marks.
		const isPlain = ! new RegExp(
			`<${ p }(?:${ side === 'from' ? 'ins' : 'del' }|moveFrom|moveTo)[ >]`
		).test( xml );
		if ( ! isPlain ) {
			return xml;
		}
		const renamed = xml
			.replace(
				new RegExp( `(</?${ p })${ old }(?=[ />])`, 'g' ),
				`$1${ tag }`
			)
			.replace( new RegExp( `(</?${ p })delText(?=[ >])`, 'g' ), '$1t' )
			.replace(
				new RegExp( `(</?${ p })delInstrText(?=[ >])`, 'g' ),
				'$1instrText'
			);
		const id = /id="(\d+)"/.exec( revision )![ 1 ];
		return `<${ p }${ tag }RangeStart ${ revision } ${ p }name="move${ name }"/>${ renamed }<${ p }${ tag }RangeEnd ${ p }id="${ id }"/>`;
	}
}
