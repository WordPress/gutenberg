import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';

/**
 * The editor doesn't show Override blocks: the Template Part block reads them
 * when a template is loaded, and puts their inner blocks in the Group they
 * name. This only shows their inner blocks, in case one is shown anyway.
 */
export default function OverrideEdit() {
	const innerBlocksProps = useInnerBlocksProps( useBlockProps() );
	return <div { ...innerBlocksProps } />;
}
