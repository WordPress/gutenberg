/**
 * Checks whether a core block is plugin-only, based on the `__PluginOnly`
 * field of its `block.json` file. A plugin-only block is only available in
 * the Gutenberg plugin and is not shipped with WordPress core.
 *
 * @param metadata Parsed block.json metadata.
 * @return Whether the block is plugin-only.
 */
export default function isBlockMetadataPluginOnly(
	metadata: Record< string, unknown > | undefined
): boolean | undefined {
	return metadata && metadata.__PluginOnly === true;
}
