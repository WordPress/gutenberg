/**
 * Suggestion payload: the JSON stored in a note's `_wp_suggestion` meta.
 * Pure helpers to build, measure, parse and migrate it.
 */
/**
 * A single suggestion operation.
 *
 * `type` is one of `attribute-set` / `inline-suggestion` (Phase 2) or the
 * structural variants `block-insert-after` / `block-remove` / `block-move`
 * (Phase 6, issue #77434). Other fields vary by type:
 *   - `attribute`      The attribute being changed (`attribute-set`) or
 *                      carrying the marker (`inline-suggestion`), as a path
 *                      for text inside one (`body.0.cells.1.content`).
 *   - `scope`          `row` or `cell` (`inline-suggestion`, `add` or `del`)
 *                      when the table row or cell around the text is what is
 *                      proposed. For the summary only: what a decision does
 *                      is read off the markers (`data-suggestion-scope`).
 *   - `suggestionType` Inline marker kind (`inline-suggestion` only): `del`
 *                      wraps existing text proposed for removal, `add` wraps
 *                      proposed new text, `format` wraps a run whose
 *                      formatting changed (text unchanged), `replace` owns
 *                      an `add` run and the `del` run after it.
 *   - `beforeHTML`     Original run HTML captured for a `format` suggestion,
 *                      so a reject can restore the pre-suggestion formatting.
 *   - `afterHTML`      Proposed run HTML for a `format` suggestion, used to
 *                      summarize which formats changed.
 *   - `decidedText` /
 *     `decidedDeletedText` The marker's text when the suggestion was decided
 *                      (`inline-suggestion`), for the summary once the
 *                      marker is gone. The second is a replacement's
 *                      replaced text.
 *   - `textBeforeHTML` /
 *     `textAfterHTML`  Never stored: the proposed text of an addition in its
 *                      neighbor's formatting and in its own, resolved from
 *                      the marker so the summary can name the difference.
 *   - `before`/`after` The baseline and proposed values (`attribute-set`).
 *   - `excerpt`        The start of the block's text, plain and at most
 *                      `BLOCK_EXCERPT_MAX_CHARS` long (`block-remove`,
 *                      `block-insert-after`), for the summary once the block
 *                      is gone. An insertion's is refreshed when it is
 *                      decided. Payloads written before it carry the whole
 *                      block in `block`, which is only read for its text.
 */
export interface SuggestionOperation {
	type: string;
	[ key: string ]: any;
}

export interface SuggestionPayload {
	/** Payload schema version. */
	schemaVersion: number;
	/** Block name at capture time. */
	blockName: string;
	/**
	 * Post `modified_gmt` at capture, used by Phase 3 to detect stale
	 * suggestions.
	 */
	baseRevision: string | null;
	/** Ordered operations. */
	operations: SuggestionOperation[];
	/**
	 * Token shared by the notes of one change that shows in more than one
	 * block, such as a change inside a paragraph an import shows before and
	 * after a split. The copies are decided together, see `isCopyOf()` in
	 * `../copies.ts`. Letters, digits, `-` and `_`, at most 64.
	 */
	copyOf?: string;
}

/**
 * Suggestion payload schema version. v1 emitted only `attribute-set`
 * operations; v2 reserves the structural op types (`block-insert-after`,
 * `block-remove`, `block-move`) tracked in issue #77434.
 *
 * Reader rule:
 *   parsed < SCHEMA_VERSION → migrate forward, then apply.
 *   parsed === SCHEMA_VERSION → apply as-is.
 *   parsed > SCHEMA_VERSION → refuse (newer-editor notice; offer Reject only).
 *
 * Bumping this constant requires a corresponding migration step in
 * `parseSuggestionPayload`.
 */
export const SCHEMA_VERSION = 2;

/**
 * What a `copyOf` token looks like. Mirrors
 * `gutenberg_is_suggestion_copy_token()` in
 * `lib/compat/wordpress-7.3/block-suggestions.php`.
 */
const COPY_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Maximum byte length of a serialized suggestion payload. Mirrors
 * `GUTENBERG_SUGGESTION_PAYLOAD_MAX_BYTES` in
 * `lib/compat/wordpress-7.3/block-suggestions.php`. The client checks before
 * submitting so a doomed request never leaves the browser; the REST
 * controller is the authoritative gate.
 */
export const PAYLOAD_MAX_BYTES = 65536;

/**
 * Byte length of a serialized payload, measured the way PHP `strlen()`
 * counts (UTF-8 bytes, not chars).
 *
 * @param payload Payload to measure.
 * @return UTF-8 byte length of the serialized JSON.
 */
export function payloadByteLength( payload: SuggestionPayload ): number {
	const serialized = JSON.stringify( payload );
	if ( typeof TextEncoder !== 'undefined' ) {
		return new TextEncoder().encode( serialized ).length;
	}
	// Conservative upper bound: 4 bytes per UTF-16 code unit covers all
	// possible UTF-8 expansions. Used only in test/JSDOM environments
	// without TextEncoder.
	return serialized.length * 4;
}

/**
 * Assemble a current-version payload.
 *
 * @param args              Payload fields.
 * @param args.blockName    Block name at capture time.
 * @param args.baseRevision Post `modified_gmt` at capture.
 * @param args.operations   Ordered operations.
 * @return The payload.
 */
export function buildSuggestionPayload( {
	blockName,
	baseRevision,
	operations,
}: {
	blockName: string;
	baseRevision: string | null;
	operations: SuggestionOperation[];
} ): SuggestionPayload {
	return {
		schemaVersion: SCHEMA_VERSION,
		blockName,
		baseRevision,
		operations,
	};
}

/**
 * Migrate a payload emitted by an older `SCHEMA_VERSION` up to the current
 * shape. v1 → v2 is a pure additive change (structural op types reserved but
 * v1 payloads never used them), so the migration just stamps the version
 * field forward — no shape rewriting is needed.
 *
 * Add a new `case` per future bump; never remove old cases, since the
 * comment-meta store may contain payloads written by every prior version.
 *
 * @param parsed Parsed JSON payload of a known older version.
 * @return Payload upgraded to the current schema.
 */
export function migrateSuggestionPayload(
	parsed: SuggestionPayload
): SuggestionPayload {
	let next = parsed;
	if ( next.schemaVersion === 1 ) {
		next = { ...next, schemaVersion: 2 };
	}
	return next;
}

/**
 * Drop a `copyOf` that is not a token, leaving a note that is decided alone.
 *
 * @param payload Payload of the current version.
 * @return The payload, the same object when there is nothing to drop.
 */
function withoutInvalidCopyToken(
	payload: SuggestionPayload
): SuggestionPayload {
	if (
		! ( 'copyOf' in payload ) ||
		( typeof payload.copyOf === 'string' &&
			COPY_TOKEN.test( payload.copyOf ) )
	) {
		return payload;
	}
	const { copyOf, ...rest } = payload;
	return rest;
}

/**
 * Parse a `_wp_suggestion` meta value into a typed payload. Refuses payloads
 * written by a newer editor (`schemaVersion > SCHEMA_VERSION`) so a partial
 * apply can't drop op types this consumer doesn't understand. Migrates
 * older payloads forward to the current shape.
 *
 * @param raw The raw JSON string from comment meta.
 * @return Parsed payload, or null when the input is
 * malformed or the payload was written by a newer editor.
 */
export function parseSuggestionPayload(
	raw: string | null | undefined
): SuggestionPayload | null {
	if ( ! raw ) {
		return null;
	}
	let parsed: any;
	try {
		parsed = JSON.parse( raw );
	} catch {
		return null;
	}
	if (
		typeof parsed !== 'object' ||
		parsed === null ||
		! Array.isArray( parsed.operations )
	) {
		return null;
	}
	// Pre-versioned payloads (schemaVersion missing) are treated as v1 — the
	// only writer that emitted them was the v1 implementation.
	const version =
		parsed.schemaVersion === undefined ? 1 : parsed.schemaVersion;
	// A version that is not a whole number cannot be compared: `"3"` must
	// not pass as an older payload.
	if (
		! Number.isInteger( version ) ||
		version < 1 ||
		version > SCHEMA_VERSION
	) {
		return null;
	}
	if ( version < SCHEMA_VERSION ) {
		return withoutInvalidCopyToken(
			migrateSuggestionPayload( { ...parsed, schemaVersion: version } )
		);
	}
	return withoutInvalidCopyToken( parsed );
}
