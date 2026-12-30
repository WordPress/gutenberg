/**
 * What a decision changes in the notes of the formatting suggestions around
 * it: deciding one suggestion can shorten the text another formats, and the
 * original recorded for that one has to follow, or rejecting it later puts
 * back the wrong text or formatting.
 *
 * The content half of a decision is on the undo stack and the notes are not,
 * so each revision is kept with the decision that made it, to be taken back
 * and made again with it.
 */
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { INLINE_OP_TYPE } from './operations';
import type { SuggestionStore } from './suggestion-store';

const SAVE_MAX_ATTEMPTS = 3;
const SAVE_RETRY_MS = 5000;
const SAVE_FAILED_NOTICE_ID = 'editor/suggestion-mode/format-revision-failed';

/** The fields of a formatting op that follow the text. */
interface RevisedFields {
	beforeHTML?: string;
	afterHTML?: string;
	delta?: any;
}

interface Revision {
	/** The decision that made it. */
	decisionId: string;
	before: RevisedFields;
	after: RevisedFields;
	isUndone: boolean;
}

interface FormatNote {
	/** Oldest first. */
	revisions: Revision[];
	isSaving: boolean;
}

// Per registry, by the formatting suggestion's note id.
const formatNotes = new WeakMap< object, Map< string, FormatNote > >();

function formatNotesOf( registry: object ) {
	let notes = formatNotes.get( registry );
	if ( ! notes ) {
		notes = new Map();
		formatNotes.set( registry, notes );
	}
	return notes;
}

const isFormatOp = ( op: any ) =>
	op.type === INLINE_OP_TYPE && op.suggestionType === 'format';

const pickRevisedFields = ( {
	beforeHTML,
	afterHTML,
	delta,
}: any ): RevisedFields => ( {
	...( beforeHTML !== undefined && { beforeHTML } ),
	...( afterHTML !== undefined && { afterHTML } ),
	...( delta !== undefined && { delta } ),
} );

/**
 * The fields as the decisions in effect leave them.
 *
 * @param note The note's revisions.
 * @return The fields, or undefined when no decision revised them.
 */
function currentFields( note: FormatNote | undefined ) {
	const undone = note?.revisions.find( ( { isUndone } ) => isUndone );
	return undone ? undone.before : note?.revisions.at( -1 )?.after;
}

function withFields( op: any, fields: RevisedFields | undefined ) {
	if ( ! fields ) {
		return op;
	}
	const { beforeHTML, afterHTML, delta, ...rest } = op;
	return { ...rest, ...fields };
}

/**
 * The op of a formatting suggestion, with revisions its note may not have yet.
 *
 * @param registry Data registry.
 * @param store    Suggestion store.
 * @param formatId Note id of the formatting suggestion.
 * @return The op, or null when the note holds none.
 */
export function readFormatOp(
	registry: object,
	store: SuggestionStore,
	formatId: number | string
): any {
	const op = store
		.getSuggestion( Number( formatId ) )
		?.payload?.operations.find( isFormatOp );
	return op
		? withFields(
				op,
				currentFields(
					formatNotesOf( registry ).get( String( formatId ) )
				)
			)
		: null;
}

/**
 * Save the current fields to the note, and again when they change or the
 * request fails. One request at a time, so the last one wins.
 *
 * @param registry Data registry.
 * @param store    Suggestion store.
 * @param formatId Note id of the formatting suggestion.
 */
async function save( registry: any, store: SuggestionStore, formatId: string ) {
	const note = formatNotesOf( registry ).get( formatId );
	if ( ! note || note.isSaving ) {
		return;
	}
	note.isSaving = true;
	let saved: RevisedFields | undefined;
	let attempt = 1;
	while ( saved !== currentFields( note ) ) {
		const fields = currentFields( note );
		const payload = store.getSuggestion( Number( formatId ) )?.payload;
		if ( ! payload ) {
			break;
		}
		try {
			await store.updateNote( Number( formatId ), {
				...payload,
				operations: payload.operations.map( ( op: any ) =>
					isFormatOp( op ) ? withFields( op, fields ) : op
				),
			} );
			saved = fields;
			attempt = 1;
		} catch {
			if ( attempt === SAVE_MAX_ATTEMPTS ) {
				registry
					.dispatch( noticesStore )
					.createNotice(
						'warning',
						__(
							'A formatting suggestion could not be updated. Rejecting it after a reload may not restore the original formatting.'
						),
						{
							id: SAVE_FAILED_NOTICE_ID,
							type: 'snackbar',
							isDismissible: true,
						}
					);
				break;
			}
			attempt++;
			await new Promise( ( resolve ) =>
				setTimeout( resolve, SAVE_RETRY_MS )
			);
		}
	}
	note.isSaving = false;
}

/**
 * Revise the note of a formatting suggestion after a decision.
 *
 * @param registry   Data registry.
 * @param store      Suggestion store.
 * @param formatId   Note id of the formatting suggestion.
 * @param decisionId Note id of the suggestion decided.
 * @param revise     Returns the fields to change, given the op as it is now.
 */
export function reviseFormatNote(
	registry: any,
	store: SuggestionStore,
	formatId: string,
	decisionId: number | string,
	revise: ( op: any ) => RevisedFields
) {
	const op = readFormatOp( registry, store, formatId );
	if ( ! op ) {
		return;
	}
	const notes = formatNotesOf( registry );
	const note = notes.get( formatId ) ?? { revisions: [], isSaving: false };
	notes.set( formatId, note );
	const before = pickRevisedFields( op );
	note.revisions = [
		// A new decision leaves nothing to redo.
		...note.revisions.filter( ( { isUndone } ) => ! isUndone ),
		{
			decisionId: String( decisionId ),
			before,
			after: { ...before, ...pickRevisedFields( revise( op ) ) },
			isUndone: false,
		},
	];
	save( registry, store, formatId );
}

/**
 * Take back the revisions a decision made, or make them again, when undo or
 * redo does that to the decision.
 *
 * @param registry   Data registry.
 * @param store      Suggestion store.
 * @param decisionId Note id of the suggestion decided.
 * @param isUndone   Whether the decision is now undone.
 */
export function followDecisionHistory(
	registry: any,
	store: SuggestionStore,
	decisionId: number | string,
	isUndone: boolean
) {
	for ( const [ formatId, note ] of formatNotesOf( registry ) ) {
		const revision = note.revisions.find(
			( entry ) =>
				entry.decisionId === String( decisionId ) &&
				entry.isUndone !== isUndone
		);
		if ( revision ) {
			revision.isUndone = isUndone;
			save( registry, store, formatId );
		}
	}
}
