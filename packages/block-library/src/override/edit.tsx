import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';

/**
 * The editor doesn't show Override blocks: the Pattern or Template Part block
 * around them reads them when the content is loaded, and fills the Slot they
 * name with their inner blocks. This only shows their inner blocks, in case
 * one is shown anyway.
 */
export default function OverrideEdit() {
	const innerBlocksProps = useInnerBlocksProps( useBlockProps() );
	return <div { ...innerBlocksProps } />;
}
