/* Trial page: runs the same converter core as the plugin, on the visitor's machine. */
{
	const $ = ( id ) => document.getElementById( id );
	const core = window.docxReview;
	let now,
		original,
		name,
		urls = [];
	const history = [];

	const status = ( text, bad ) => {
		$( 'status' ).textContent = text;
		$( 'status' ).className = bad ? 'bad' : '';
	};
	const el = ( tag, cls, text ) => {
		const node = document.createElement( tag );
		if ( cls ) {
			node.className = cls;
		}
		if ( text !== undefined ) {
			node.textContent = text;
		}
		return node;
	};

	// Block markup to DOM. Only known-safe tags and attributes are kept: the file is untrusted.
	const TAGS = new Set(
		'P H1 H2 H3 H4 H5 H6 UL OL LI BLOCKQUOTE TABLE THEAD TBODY TFOOT TR TD TH FIGURE FIGCAPTION IMG MARK STRONG EM B I U S SUB SUP CODE PRE A BR SPAN HR CITE BDO KBD DEL INS'.split(
			' '
		)
	);
	const ATTRS = new Set( [
		'class',
		'colspan',
		'rowspan',
		'data-suggestion-id',
		'data-fn',
		'data-note-id',
		'data-id',
		'start',
		'reversed',
		'alt',
		'width',
		'height',
		'dir',
		'lang',
	] );
	const clean = ( root ) => {
		for ( const node of [ ...root.querySelectorAll( '*' ) ] ) {
			if ( ! TAGS.has( node.tagName ) ) {
				node.replaceWith( document.createTextNode( node.textContent ) );
				continue;
			}
			for ( const attr of [ ...node.attributes ] ) {
				if (
					node.tagName === 'IMG' &&
					attr.name === 'src' &&
					attr.value.startsWith( 'docx-media:' )
				) {
					const item = now.media[ attr.value.slice( 11 ) ];
					node.removeAttribute( 'src' );
					if (
						item &&
						/^image\/(png|jpeg|gif|webp|bmp)$/.test(
							item.contentType
						)
					) {
						const url = URL.createObjectURL(
							new Blob( [ item.bytes ], {
								type: item.contentType,
							} )
						);
						urls.push( url );
						node.src = url;
					}
				} else if (
					node.tagName === 'A' &&
					attr.name === 'href' &&
					/^https?:/i.test( attr.value )
				) {
					node.rel = 'noopener';
				} else if ( ! ATTRS.has( attr.name ) ) {
					node.removeAttribute( attr.name );
				}
			}
		}
		return root;
	};

	const KIND = {
		'pending-insert': 'ins',
		'pending-remove': 'rem',
		'pending-attributes': 'att',
		'pending-move': 'mov',
	};
	const drawBlocks = () => {
		urls.forEach( URL.revokeObjectURL );
		urls = [];
		const root = $( 'sheet' );
		root.textContent = '';
		const stack = [ root ];
		const tokens = now.content.split( /(<!--\s+\/?wp:[\s\S]*?-->)/ );
		// Wrap each block's opening element, so a marker on the block shows on it.
		let html = '';
		const marks = [];
		for ( const token of tokens ) {
			const open =
				/^<!--\s+wp:([a-z0-9/-]+)\s*({[\s\S]*})?\s*(\/)?-->$/.exec(
					token
				);
			if ( open ) {
				const attrs = open[ 2 ] ? JSON.parse( open[ 2 ] ) : {};
				const s = attrs.metadata?.suggestion;
				if ( s || attrs.metadata?.noteId ) {
					marks.push( { s, noteId: attrs.metadata.noteId } );
					html += `<span data-blk="${ marks.length - 1 }"></span>`;
				}
			} else if ( ! /^<!--/.test( token ) ) {
				html += token;
			}
		}
		const doc = new window.DOMParser().parseFromString( html, 'text/html' );
		for ( const span of doc.querySelectorAll( '[data-blk]' ) ) {
			const m = marks[ +span.dataset.blk ];
			const target = span.nextElementSibling;
			if ( target ) {
				if ( m.s ) {
					target.classList.add( 'blk', KIND[ m.s.type ] || 'att' );
					target.setAttribute( 'data-suggestion-id', m.s.commentId );
				} else {
					target.setAttribute(
						'data-note-id',
						[].concat( m.noteId )[ 0 ]
					);
				}
			}
			span.remove();
			// A change to a whole table has no marks inside it: show the result beside it.
			if (
				target?.querySelector( 'table' ) &&
				m.s?.type === 'pending-attributes'
			) {
				const id = m.s.commentId;
				const after = new window.DOMParser().parseFromString(
					core
						.resolve( now, { [ id ]: 'accept' } )
						.content.replace( /<!--[\s\S]*?-->/g, '' ),
					'text/html'
				);
				const index = [
					...doc.querySelectorAll(
						'figure.wp-block-table:not(.proposed)'
					),
				].indexOf( target );
				const table = after.querySelectorAll( 'figure.wp-block-table' )[
					index
				];
				if ( table ) {
					table.classList.add( 'proposed' );
					table.setAttribute( 'data-suggestion-id', id );
					target.after(
						el(
							'p',
							'cap',
							'The same table with its changes accepted:'
						),
						table
					);
				}
			}
		}
		stack[ 0 ].append( ...clean( doc.body ).childNodes );
		if ( now.footnotes.length ) {
			const list = el( 'ol' );
			for ( const f of now.footnotes ) {
				const li = el( 'li' );
				li.append(
					...clean(
						new window.DOMParser().parseFromString(
							f.content,
							'text/html'
						).body
					).childNodes
				);
				list.append( li );
			}
			root.append( el( 'h3', '', 'Footnotes' ), list );
		}
	};

	const LABEL = {
		insert: 'Added',
		delete: 'Deleted',
		'move-from': 'Moved from here',
		'move-to': 'Moved to here',
		format: 'Formatting',
		'paragraph-format': 'Paragraph formatting',
		'paragraph-insert': 'New paragraph',
		'paragraph-delete': 'Removed paragraph break',
		'row-insert': 'Added row',
		'row-delete': 'Deleted row',
		'cell-insert': 'Added cell',
		'cell-delete': 'Deleted cell',
		'cell-merge': 'Merged cells',
		'table-format': 'Table formatting',
		numbering: 'Numbering',
	};
	const when = ( d ) => {
		const t = d && new Date( d );
		return t && ! isNaN( t )
			? t.toLocaleDateString( undefined, {
					day: 'numeric',
					month: 'short',
					year: 'numeric',
					timeZone: 'UTC',
				} )
			: 'no date in the file';
	};
	const anchors = ( id ) =>
		document.querySelectorAll(
			`#sheet [data-suggestion-id="${ id }"], #sheet [data-note-id="${ id }"], #sheet [data-id="${ id }"]`
		);
	const focusNote = ( id, from ) => {
		document
			.querySelectorAll( '.on' )
			.forEach( ( n ) => n.classList.remove( 'on' ) );
		const card = $( 'notes' ).querySelector( `[data-card="${ id }"]` );
		card?.classList.add( 'on' );
		const found = anchors( id );
		found.forEach( ( n ) => n.classList.add( 'on' ) );
		( from === 'sheet' ? card : found[ 0 ] )?.scrollIntoView( {
			block: 'nearest',
		} );
	};
	const drawNotes = () => {
		const box = $( 'notes' );
		box.textContent = '';
		const top = now.notes.filter( ( n ) => ! n.parent );
		const changes = top.filter( ( n ) => n.kind === 'suggestion' ).length;
		const talk = top.length - changes;
		$( 'count' ).textContent =
			`${ changes } ${ changes === 1 ? 'change' : 'changes' }, ${ talk } ${ talk === 1 ? 'comment' : 'comments' }`;
		for ( const n of top.slice( 0, 400 ) ) {
			let label = LABEL[ n.word?.kind ] || 'Change';
			if ( n.kind === 'comment' ) {
				label = n.resolved ? 'Comment, resolved' : 'Comment';
			}
			const card = el( 'div', 'note' );
			card.dataset.card = n.id;
			card.tabIndex = 0;
			card.append(
				el( 'b', '', n.author || 'Unknown author' ),
				el( 'small', '', `${ label }, ${ when( n.date ) }` )
			);
			const text =
				n.kind === 'comment'
					? n.text
					: [
							...document.querySelectorAll(
								`#sheet [data-suggestion-id="${ n.id }"]`
							),
						]
							.map( ( a ) => a.textContent )
							.join( ' … ' )
							.slice( 0, 160 );
			if ( text ) {
				card.append( el( 'p', '', text ) );
			}
			for ( const r of now.notes.filter( ( x ) => x.parent === n.id ) ) {
				const reply = el( 'div', 'reply' );
				reply.append(
					el( 'b', '', r.author ),
					el( 'small', '', when( r.date ) ),
					el( 'p', '', r.text )
				);
				card.append( reply );
			}
			if ( n.kind === 'suggestion' ) {
				const acts = el( 'div', 'acts' );
				for ( const [ word, d ] of [
					[ 'Accept', 'accept' ],
					[ 'Reject', 'reject' ],
				] ) {
					const b = el( 'button', '', word );
					b.onclick = ( e ) => {
						e.stopPropagation();
						decide( { [ n.id ]: d } );
					};
					acts.append( b );
				}
				card.append( acts );
			}
			card.onclick = () => focusNote( n.id );
			box.append( card );
		}
		if ( top.length > 400 ) {
			box.append(
				el(
					'p',
					'',
					`And ${ top.length - 400 } more, not listed here.`
				)
			);
		}
	};
	const drawKept = () => {
		const box = $( 'kept' );
		box.textContent = '';
		const group = ( title, list ) => {
			if ( ! list.length ) {
				return;
			}
			box.append( el( 'b', '', title ) );
			const ul = el( 'ul' );
			list.forEach( ( l ) =>
				ul.append(
					el(
						'li',
						'',
						l.count > 1
							? `${ l.message } (${ l.count })`
							: l.message
					)
				)
			);
			box.append( ul );
		};
		group(
			'Not carried over',
			now.losses.filter( ( l ) => l.severity === 'lost' )
		);
		group(
			'Not shown here, kept in the Word file',
			now.losses.filter( ( l ) => l.severity === 'preserved' )
		);
		if ( ! now.losses.length ) {
			box.append( el( 'b', '', 'Everything in this file is shown.' ) );
		}
	};
	const draw = () => {
		drawBlocks();
		drawNotes();
		drawKept();
		$( 'undo' ).disabled = ! history.length;
		const open = now.notes.some( ( n ) => n.kind === 'suggestion' );
		$( 'acc' ).disabled = $( 'rej' ).disabled = ! open;
	};
	const decide = ( decisions ) => {
		try {
			const next = core.resolve( now, decisions );
			history.push( now );
			now = next;
			draw();
			const left = now.notes.filter(
				( n ) => n.kind === 'suggestion'
			).length;
			status(
				left
					? `${ left } ${ left === 1 ? 'change' : 'changes' } left.`
					: 'No changes left.'
			);
		} catch ( error ) {
			status( `That decision did not work: ${ error.message }`, true );
		}
	};
	const all = ( d ) =>
		decide(
			Object.fromEntries(
				now.notes
					.filter( ( n ) => n.kind === 'suggestion' )
					.map( ( n ) => [ n.id, d ] )
			)
		);

	const load = async ( bytes, label ) => {
		status( 'Reading the file…' );
		await new Promise( ( r ) => setTimeout( r, 20 ) );
		try {
			const start = performance.now();
			now = core.toWordPress( core.readDocx( bytes ) );
			original = bytes;
			name = label;
			history.length = 0;
			$( 'fname' ).textContent = label;
			draw();
			const s = now.stats;
			const many = ( n, word ) =>
				`${ n } ${ word }${ n === 1 ? '' : 's' }`;
			status(
				`Read in ${ Math.round( performance.now() - start ) } ms: ${ many( s.paragraphs, 'paragraph' ) }, ${ many( s.tables, 'table' ) }, ${ many( s.authors.length, 'reviewer' ) }.`
			);
		} catch ( error ) {
			status( `This file could not be opened: ${ error.message }`, true );
		}
	};
	const open = async ( file ) =>
		file && load( new Uint8Array( await file.arrayBuffer() ), file.name );

	$( 'pick' ).onchange = ( e ) => open( e.target.files[ 0 ] );
	document.addEventListener(
		'dragover',
		( e ) => ( e.preventDefault(), document.body.classList.add( 'drag' ) )
	);
	document.addEventListener( 'dragleave', () =>
		document.body.classList.remove( 'drag' )
	);
	document.addEventListener(
		'drop',
		( e ) => (
			e.preventDefault(),
			document.body.classList.remove( 'drag' ),
			open( e.dataTransfer.files[ 0 ] )
		 )
	);
	$( 'sheet' ).onclick = ( e ) => {
		const hit = e.target.closest(
			'[data-suggestion-id],[data-note-id],[data-id]'
		);
		if ( hit ) {
			focusNote(
				hit.dataset.suggestionId ||
					hit.dataset.noteId ||
					hit.dataset.id,
				'sheet'
			);
		}
	};
	$( 'acc' ).onclick = () => all( 'accept' );
	$( 'rej' ).onclick = () => all( 'reject' );
	$( 'undo' ).onclick = () => {
		now = history.pop();
		draw();
		status( 'Undone.' );
	};
	const saver = window.claude?.use
		? window.claude.use( 'downloads' )
		: Promise.resolve( null );
	saver.then( ( downloads ) => {
		if (
			! core.fromWordPress ||
			( ! downloads && ! window.docxTrialLocal )
		) {
			return;
		}
		$( 'save' ).hidden = false;
		$( 'save' ).onclick = async () => {
			try {
				const out = core.fromWordPress( {
					content: now.content,
					notes: now.notes,
					footnotes: now.footnotes,
					media: now.media,
					source: original,
				} );
				window.docxLastExport = out.bytes;
				const filename =
					name.replace( /\.docx$/i, '' ) + ' (from WordPress).docx';
				if ( downloads ) {
					await downloads.save( {
						filename,
						data: new Blob( [ out.bytes ], {
							type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
						} ),
					} );
				}
				status(
					out.losses.length
						? `Saved. Please check: ${ out.losses.map( ( l ) => l.message ).join( ' ' ) }`
						: 'Saved. Open it in Word to check the changes that are left.'
				);
			} catch ( error ) {
				status(
					`The Word file was not saved: ${ error.message || error }`,
					true
				);
			}
		};
	} );
	fetch( 'sample.json' )
		.then( ( r ) => r.json() )
		.then( ( j ) =>
			load(
				Uint8Array.from( atob( j.docx ), ( c ) => c.charCodeAt( 0 ) ),
				'Sample contract (made up).docx'
			)
		)
		.catch( () => status( 'Open a Word file to start.' ) );
}
