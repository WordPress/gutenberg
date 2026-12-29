import { addFilter } from '@wordpress/hooks';
import { hasBlockSupport } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import deprecated from '@wordpress/deprecated';
import type { BlockMetadata } from './types';

/**
 * Default label callback for blocks that support renaming.
 * Uses `metadata.name` for the list view and breadcrumb contexts.
 *
 * @param attributes      Block attributes.
 * @param options         Options object.
 * @param options.context The context for the label (e.g. 'list-view', 'breadcrumb').
 *
 * @return The label, or undefined.
 */
function defaultBlockLabelCallback(
	attributes: Record< string, unknown >,
	{ context }: { context: string }
): string | void {
	// Block attributes are not validated against a schema.
	const { metadata } = attributes as { metadata?: BlockMetadata };

	// In the list view and breadcrumb, use the block's name attribute as the label.
	if (
		( context === 'list-view' || context === 'breadcrumb' ) &&
		metadata?.name
	) {
		return metadata.name;
	}
}

/**
 * Filters registered block settings, adding a `label` callback if one does not already exist.
 *
 * @param settings Original block settings.
 *
 * @return Filtered block settings.
 */
export function addLabelCallback( settings: BlockType ): BlockType {
	// If blocks provide their own label callback, do not override it.
	if ( settings.label ) {
		return settings;
	}

	if ( settings.__experimentalLabel ) {
		deprecated( '__experimentalLabel block type property', {
			since: '7.3',
			version: '7.5',
			alternative: 'label',
			hint: 'Update your block registration to use the stable `label` property.',
		} );
		return settings;
	}

	const supportsBlockNaming = hasBlockSupport(
		settings,
		'renaming',
		true // default value
	);

	// Check whether block metadata is supported before using it.
	if ( supportsBlockNaming ) {
		settings.label = defaultBlockLabelCallback;
	}

	return settings;
}

addFilter(
	'blocks.registerBlockType',
	'core/metadata/addLabelCallback',
	addLabelCallback
);
