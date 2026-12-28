import { __ } from '@wordpress/i18n';
import { useBlockProps, PlainText } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import { QueryPaginationLinkTextControl } from '../query-pagination/query-pagination-link-text-control';
import type {
	QueryPaginationPreviousAttributes,
	QueryPaginationPreviousBlockContext,
} from './types';

const arrowMap = {
	none: '',
	arrow: '←',
	chevron: '«',
};

export default function QueryPaginationPreviousEdit( {
	attributes: { label },
	setAttributes,
	context: { paginationArrow, showLabel },
}: BlockEditProps< QueryPaginationPreviousAttributes > & {
	context: QueryPaginationPreviousBlockContext;
} ) {
	const displayArrow = arrowMap[ paginationArrow! ];
	const defaultLabel = __( 'Previous Page' );
	return (
		<>
			<QueryPaginationLinkTextControl
				value={ label }
				defaultLabel={ defaultLabel }
				onChange={ ( newLabel ) =>
					setAttributes( { label: newLabel } )
				}
			/>
			<a
				href="#pagination-previous-pseudo-link"
				onClick={ ( event ) => event.preventDefault() }
				{ ...useBlockProps() }
			>
				{ displayArrow && (
					<span
						className={ `wp-block-query-pagination-previous-arrow is-arrow-${ paginationArrow }` }
						aria-hidden
					>
						{ displayArrow }
					</span>
				) }
				{ showLabel && (
					<PlainText
						__experimentalVersion={ 2 }
						tagName="span"
						aria-label={ __( 'Previous page link' ) }
						placeholder={ defaultLabel }
						value={ label }
						onChange={ ( newLabel ) =>
							setAttributes( { label: newLabel } )
						}
					/>
				) }
			</a>
		</>
	);
}
