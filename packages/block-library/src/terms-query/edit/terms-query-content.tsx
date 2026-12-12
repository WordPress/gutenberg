import type { ElementType } from 'react';
import { useCallback } from '@wordpress/element';
import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import TermsQueryInspectorControls from './inspector-controls';
import type { SetQuery, TermsQueryEditProps } from '../types';

export default function TermsQueryContent( {
	attributes,
	setAttributes,
	clientId,
	context,
}: TermsQueryEditProps ) {
	const TagName = attributes.tagName as ElementType;
	const blockProps = useBlockProps();
	const innerBlocksProps = useInnerBlocksProps( blockProps, {} );
	const setQuery: SetQuery = useCallback(
		( newQuery ) =>
			setAttributes( ( prevAttributes ) => ( {
				termQuery: { ...prevAttributes.termQuery, ...newQuery },
			} ) ),
		[ setAttributes ]
	);
	return (
		<>
			<TermsQueryInspectorControls
				attributes={ attributes }
				setQuery={ setQuery }
				setAttributes={ setAttributes }
				clientId={ clientId }
				templateSlug={ context?.templateSlug }
			/>
			<TagName { ...innerBlocksProps } />
		</>
	);
}
