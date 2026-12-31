/**
 * Checks whether a core block is excluded from WordPress core, based on the
 * `__experimental` field of its `block.json` file. Both `"pluginOnly"` blocks
 * and experimental (`true`) blocks are only available in the Gutenberg plugin.
 *
 * @param metadata Parsed block.json metadata.
 * @return Whether the block is only available in the Gutenberg plugin.
 */
export default function isBlockMetadataExperimental(
	metadata: Record< string, unknown > | undefined
): boolean | undefined {
	return (
		metadata &&
		( metadata.__experimental === true ||
			metadata.__experimental === 'pluginOnly' )
	);
}
