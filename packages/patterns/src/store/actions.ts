import apiFetch from '@wordpress/api-fetch';
import { getBlockType, cloneBlock } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import type { Block } from '@wordpress/blocks';
import {
	PATTERN_OVERRIDES_BINDING_SOURCE,
	PATTERN_SYNC_TYPES,
} from '../constants';
import { readZipEntries } from '../utils/read-zip';
import type { Binding, BlockMetadata } from '../types';
import type {
	PatternJSON,
	PatternOverrides,
	PatternsThunkArgs,
	SetEditingPatternAction,
} from './types';

/**
 * Returns the record to save for a new pattern.
 *
 * @param title      Pattern title.
 * @param syncType   They way block is synced, 'fully' or 'unsynced'.
 * @param content    Optional serialized content of the pattern.
 * @param categories Ids of any selected categories.
 */
function getNewPatternRecord(
	title: string,
	syncType: string | undefined,
	content?: string,
	categories?: Array< number >
) {
	const meta =
		syncType === PATTERN_SYNC_TYPES.unsynced
			? {
					wp_pattern_sync_status: syncType,
				}
			: undefined;

	return {
		title,
		content,
		status: 'publish',
		meta,
		wp_pattern_category: categories,
	};
}

/**
 * Returns a generator converting one or more static blocks into a pattern, or creating a new empty pattern.
 *
 * @param title      Pattern title.
 * @param syncType   They way block is synced, 'fully' or 'unsynced'.
 * @param content    Optional serialized content of blocks to convert to pattern.
 * @param categories Ids of any selected categories.
 */
export const createPattern =
	(
		title: string,
		syncType: string | undefined,
		content?: string,
		categories?: Array< number >
	) =>
	async ( { registry }: PatternsThunkArgs ) => {
		const updatedRecord = await registry
			.dispatch( coreStore )
			.saveEntityRecord(
				'postType',
				'wp_block',
				getNewPatternRecord( title, syncType, content, categories ),
				{
					throwOnError: true,
				}
			);

		return updatedRecord;
	};

/**
 * Reads the pattern in a JSON file. Rejects if the file isn't a pattern's.
 *
 * @param file The JSON file instance of the pattern.
 */
async function readPatternFile( file: File ): Promise< PatternJSON > {
	const fileContent = await file.text();
	let parsedContent: PatternJSON;
	try {
		parsedContent = JSON.parse( fileContent );
	} catch {
		throw new Error( __( 'Invalid JSON file' ) );
	}
	if (
		// `null` is valid JSON.
		parsedContent?.__file !== 'wp_block' ||
		! parsedContent.title ||
		! parsedContent.content ||
		typeof parsedContent.title !== 'string' ||
		typeof parsedContent.content !== 'string' ||
		( parsedContent.syncStatus &&
			typeof parsedContent.syncStatus !== 'string' )
	) {
		throw new Error( __( 'Invalid pattern JSON file' ) );
	}
	return parsedContent;
}

/**
 * Create a pattern from a JSON file.
 * @param file       The JSON file instance of the pattern.
 * @param categories Ids of any selected categories.
 */
export const createPatternFromFile =
	( file: File, categories?: Array< number > ) =>
	async ( { dispatch }: PatternsThunkArgs ) => {
		const { title, syncStatus, content } = await readPatternFile( file );
		const pattern = await dispatch.createPattern(
			title,
			syncStatus,
			content,
			categories
		);

		return pattern;
	};

/**
 * The number of files to name when importing them fails. A notice has no room
 * for more.
 */
const MAX_NAMED_FAILURES = 5;

interface PatternFile {
	name: string;
	getFile: () => File | Promise< File >;
}

interface ImportedPattern {
	id: number;
	title: { raw: string };
}

interface ImportFailure {
	name: string;
	message: string;
}

/**
 * Returns the message of a failure. A failed REST request rejects with a plain
 * object instead of an `Error`.
 *
 * @param error What was thrown.
 */
function getErrorMessage( error: unknown ) {
	const message = ( error as { message?: unknown } | undefined )?.message;
	return typeof message === 'string' && message
		? message
		: __( 'An unknown error occurred.' );
}

/**
 * Returns the pattern files in a zip archive, skipping the ones that an
 * operating system adds.
 *
 * @param archive The zip archive.
 */
async function getPatternFilesFromZip(
	archive: File
): Promise< Array< PatternFile > > {
	const patternFiles = ( await readZipEntries( archive ) )
		.map( ( { path, getFile } ) => ( {
			path,
			name: path.split( '/' ).pop()!,
			getFile,
		} ) )
		.filter(
			( { path, name } ) =>
				/\.json$/i.test( name ) &&
				! name.startsWith( '.' ) &&
				! path.startsWith( '__MACOSX/' )
		);
	if ( ! patternFiles.length ) {
		throw new Error( __( 'No pattern JSON files found' ) );
	}
	return patternFiles;
}

/**
 * Returns a sentence that names the files that weren't imported, and why.
 *
 * @param failures The failures. There has to be at least one.
 */
function getFailuresMessage( failures: Array< ImportFailure > ) {
	const named = failures
		.slice( 0, MAX_NAMED_FAILURES )
		.map( ( { name, message } ) =>
			sprintf(
				/* translators: 1: File name. 2: The reason the file wasn't imported. */
				__( '%1$s (%2$s)' ),
				name,
				message
			)
		)
		/* translators: Used between list items, there is a space after the comma. */
		.join( __( ', ' ) ); // eslint-disable-line @wordpress/i18n-no-flanking-whitespace
	const unnamedCount = failures.length - MAX_NAMED_FAILURES;

	return unnamedCount > 0
		? sprintf(
				/* translators: 1: List of file names and reasons. 2: Number of other files. */
				_n(
					"Couldn't import %1$s, and %2$d more file.",
					"Couldn't import %1$s, and %2$d more files.",
					unnamedCount
				),
				named,
				unnamedCount
			)
		: sprintf(
				/* translators: %s: List of file names and reasons. */
				__( "Couldn't import %s." ),
				named
			);
}

/**
 * Creates patterns from JSON files, or from zip archives of them such as the one
 * that exporting several patterns creates. A file that can't be imported doesn't
 * stop the others. Shows a notice with the result.
 *
 * @param files      The JSON files and zip archives.
 * @param categories Ids of any selected categories.
 *
 * @return The created patterns.
 */
export const importPatternFiles =
	( files: Array< File >, categories?: Array< number > ) =>
	async ( { registry }: PatternsThunkArgs ) => {
		const { createSuccessNotice, createErrorNotice, removeNotice } =
			registry.dispatch( noticesStore );
		// The error stays until it's dismissed, so clear the last import's.
		removeNotice( 'import-pattern-error' );

		const patterns: Array< ImportedPattern > = [];
		const failures: Array< ImportFailure > = [];

		for ( const file of files ) {
			let patternFiles: Array< PatternFile >;
			try {
				patternFiles = /\.zip$/i.test( file.name )
					? await getPatternFilesFromZip( file )
					: [ { name: file.name, getFile: () => file } ];
			} catch ( error ) {
				failures.push( {
					name: file.name,
					message: getErrorMessage( error ),
				} );
				continue;
			}

			// One at a time, to not flood the server with requests.
			for ( const { name, getFile } of patternFiles ) {
				try {
					const { title, syncStatus, content } =
						await readPatternFile( await getFile() );
					// Not `saveEntityRecord`, which would make the editor
					// request the list of patterns again after each one.
					patterns.push(
						await apiFetch< ImportedPattern >( {
							path: '/wp/v2/blocks',
							method: 'POST',
							data: getNewPatternRecord(
								title,
								syncStatus,
								content,
								categories
							),
						} )
					);
				} catch ( error ) {
					failures.push( {
						name,
						message: getErrorMessage( error ),
					} );
				}
			}
		}

		if ( patterns.length ) {
			registry
				.dispatch( coreStore )
				.receiveEntityRecords(
					'postType',
					'wp_block',
					patterns,
					undefined,
					true
				);
		}

		const messages: Array< string > = [];
		if ( patterns.length === 1 ) {
			messages.push(
				sprintf(
					// translators: %s: The imported pattern's title.
					__( 'Imported "%s" from JSON.' ),
					patterns[ 0 ].title.raw
				)
			);
		} else if ( patterns.length > 1 ) {
			messages.push(
				sprintf(
					/* translators: %d: Number of patterns. */
					_n(
						'%d pattern imported.',
						'%d patterns imported.',
						patterns.length
					),
					patterns.length
				)
			);
		}

		if ( failures.length ) {
			// A single notice, because announcing a second one to screen readers
			// would interrupt the first.
			messages.push( getFailuresMessage( failures ) );
			createErrorNotice( messages.join( ' ' ), {
				type: 'snackbar',
				id: 'import-pattern-error',
				explicitDismiss: true,
			} );
		} else if ( messages.length ) {
			createSuccessNotice( messages[ 0 ], {
				type: 'snackbar',
				id: 'import-pattern-success',
			} );
		}

		return patterns;
	};

/**
 * Returns the bindings of a block that outlive detaching its pattern.
 *
 * Pattern overrides only apply while a block is part of a synced pattern, so
 * detaching drops them. Bindings to other sources, such as post meta, are kept.
 *
 * @param bindings The `metadata.bindings` of a block, which is untyped.
 *
 * @return The remaining bindings, or `undefined` when none remain.
 */
function getBindingsToKeep( bindings: unknown ) {
	if (
		! bindings ||
		typeof bindings !== 'object' ||
		Array.isArray( bindings )
	) {
		return undefined;
	}

	const kept = Object.fromEntries(
		Object.entries( bindings as Record< string, Binding | null > ).filter(
			( [ , binding ] ) =>
				binding?.source !== PATTERN_OVERRIDES_BINDING_SOURCE
		)
	);

	return Object.keys( kept ).length > 0 ? kept : undefined;
}

/**
 * Returns a generator converting a synced pattern block into a static block.
 *
 * @param clientId The client ID of the block to attach.
 */
export const convertSyncedPatternToStatic =
	( clientId: string ) =>
	( { registry }: PatternsThunkArgs ) => {
		// The action converts a pattern block that is in the editor.
		const patternBlock = registry
			.select( blockEditorStore )
			.getBlock( clientId )!;
		// The pattern block keeps each named block's overridden attributes.
		const existingOverrides = patternBlock.attributes?.content as
			PatternOverrides | undefined;

		function cloneBlocksAndRemoveOverrideBindings(
			blocks: Array< Block >
		): Array< Block > {
			return blocks.map( ( block ) => {
				// Block attributes are untyped; every block may carry `metadata`.
				let metadata = block.attributes.metadata as
					BlockMetadata | undefined;
				if ( metadata ) {
					metadata = { ...metadata };
					delete metadata.id;
					const bindings = getBindingsToKeep( metadata.bindings );
					if ( bindings ) {
						metadata.bindings =
							bindings as BlockMetadata[ 'bindings' ];
					} else {
						delete metadata.bindings;
					}
					// Use overridden values of the pattern block if they exist.
					// A block without a name reads the `undefined` key.
					if ( existingOverrides?.[ metadata.name as string ] ) {
						// Iterate over each overridden attribute.
						for ( const [ attributeName, value ] of Object.entries(
							// Checked above, under the same possibly `undefined` key.
							existingOverrides[ metadata.name as string ]
						) ) {
							// Skip if the attribute does not exist in the block type.
							if (
								! getBlockType( block.name )?.attributes[
									attributeName
								]
							) {
								continue;
							}
							// Update the block attribute with the override value.
							block.attributes[ attributeName ] = value;
						}
					}
				}
				return cloneBlock(
					block,
					{
						metadata:
							metadata && Object.keys( metadata ).length > 0
								? metadata
								: undefined,
					},
					cloneBlocksAndRemoveOverrideBindings( block.innerBlocks )
				);
			} );
		}

		const patternInnerBlocks = registry
			.select( blockEditorStore )
			.getBlocks( patternBlock.clientId );

		registry
			.dispatch( blockEditorStore )
			.replaceBlocks(
				patternBlock.clientId,
				cloneBlocksAndRemoveOverrideBindings( patternInnerBlocks )
			);
	};

/**
 * Returns an action descriptor for SET_EDITING_PATTERN action.
 *
 * @param clientId  The clientID of the pattern to target.
 * @param isEditing Whether the block should be in editing state.
 * @return Action descriptor.
 */
export function setEditingPattern(
	clientId: string,
	isEditing: boolean
): SetEditingPatternAction {
	return {
		type: 'SET_EDITING_PATTERN',
		clientId,
		isEditing,
	};
}
