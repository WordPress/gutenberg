import { addFilter } from '@wordpress/hooks';
import type { ComponentType } from 'react';
import './canvas.css';
import './imported-label.ts';

/*
 * Marks the list items that only stand in for a level the document skips, so
 * that canvas.css can hide their empty line. Only the importer writes this
 * metadata, so an empty item that somebody made never gets the class.
 */
addFilter(
	'editor.BlockListBlock',
	'docx-review/spacer-class',
	( BlockListBlock: ComponentType< any > ) => ( props: any ) => {
		const isSpacer =
			props.name === 'core/list-item' &&
			props.attributes.metadata?.docx?.spacer === true;
		return (
			<BlockListBlock
				{ ...props }
				className={
					isSpacer
						? `${ props.className ?? '' } docx-review-spacer`.trim()
						: props.className
				}
			/>
		);
	}
);
