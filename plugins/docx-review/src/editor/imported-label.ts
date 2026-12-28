import { store as coreStore } from '@wordpress/core-data';
import { select, subscribe } from '@wordpress/data';
import { dateI18n, getDate } from '@wordpress/date';
import { __ } from '@wordpress/i18n';

/*
 * Labels the names of notes that come from a Word file. Nobody checked who
 * these people are, and a user of the site may have the same name.
 *
 * A card has no place for a plugin to add to, so this writes style rules. The
 * name itself stays as it is, and with it the initials of the avatar.
 */

const NAME = '.editor-collab-sidebar-panel__user-name';
const INFO = '.editor-collab-sidebar-panel__user-info';
const TIME = '.editor-collab-sidebar-panel__user-time';

interface Note {
	id: number;
	parent?: number;
	date?: string | null;
	docx_review_imported?: boolean;
}

/**
 * The selector of a note's name: only a thread has an id in the page, so the
 * date tells its replies apart.
 *
 * @param note        Note.
 * @param note.id     Its ID.
 * @param note.parent ID of the note it replies to.
 * @param note.date   Its date.
 */
function selectorOf( { id, parent, date }: Note ): string {
	const time = date
		? `:has(${ TIME }[datetime="${ dateI18n( 'c', getDate( date ), undefined ) }"])`
		: `:not(:has(${ TIME }))`;
	return `#note-thread-${ Number( parent || id ) } ${ INFO }${ time } ${ NAME }::after`;
}

/**
 * The rules for a list of notes.
 *
 * @param notes Notes.
 */
function rulesOf( notes: Note[] ): string {
	const names = notes
		.filter( ( note ) => note.docx_review_imported )
		.map( selectorOf );
	if ( ! names.length ) {
		return '';
	}
	// A quoted string in CSS ends at a quote, a backslash or a line break.
	const label = __( 'Imported from Word' ).replace( /["\\\n<]/g, ' ' );
	// One rule each: a browser drops a whole rule for one selector it rejects.
	return [ ...new Set( names ) ]
		.map(
			( name ) =>
				`${ name }{content:"${ label }";display:block;font-size:11px;font-weight:400;opacity:.8}`
		)
		.join( '\n' );
}

let last: Note[] | null = null;
let style: HTMLStyleElement | undefined;

subscribe( () => {
	// By name: `@wordpress/editor` is not loaded in every block editor.
	const post = (
		select( { name: 'core/editor' } as any ) as any
	 )?.getCurrentPostId?.();
	if ( typeof post !== 'number' ) {
		return;
	}
	const core: any = select( coreStore );
	// The query of the Notes sidebar. Only read when the sidebar asked for it.
	const query = [
		'root',
		'comment',
		{ post, type: 'note', status: 'all', per_page: -1 },
	];
	const notes: Note[] | null = core.hasStartedResolution(
		'getEntityRecords',
		query
	)
		? core.getEntityRecords( ...query )
		: null;
	if ( ! notes || notes === last ) {
		return;
	}
	last = notes;
	if ( ! style ) {
		style = document.createElement( 'style' );
		style.id = 'docx-review-imported-labels';
		document.head.append( style );
	}
	style.textContent = rulesOf( notes );
} );
