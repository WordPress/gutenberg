import type { BlockEditProps } from '@wordpress/blocks';
import { BlockIcon, RichText, useBlockProps } from '@wordpress/block-editor';
import { useEntityProp } from '@wordpress/core-data';
import { __ } from '@wordpress/i18n';
import { Placeholder } from '@wordpress/components';
import { Notice } from '@wordpress/ui';
import { formatListNumbered as icon } from '@wordpress/icons';
import type { FootnoteItem, FootnotesContext } from './types';

const isFootnote = ( footnote: unknown ): footnote is FootnoteItem =>
	typeof ( footnote as FootnoteItem | null )?.id === 'string' &&
	( footnote as FootnoteItem ).id !== '';

export default function FootnotesEdit( {
	context: { postType, postId },
}: BlockEditProps & {
	context: FootnotesContext;
} ) {
	const [ meta, updateMeta ] = useEntityProp<
		{ footnotes?: string; [ key: string ]: unknown } | undefined
	>( 'postType', postType!, 'meta', postId );
	const footnotesSupported = 'string' === typeof meta?.footnotes;
	// The meta is a string that something else may have written, so it can be
	// malformed or hold something other than an array. Treat anything
	// unreadable as no footnotes and fall through to the placeholder below.
	let parsed: unknown;
	try {
		parsed = JSON.parse( meta?.footnotes || '[]' );
	} catch {
		// Left undefined, which the check below treats as no footnotes, along
		// with a value of the wrong shape.
	}
	// Skip items that aren't footnotes, such as `null` or a string.
	const footnotes = Array.isArray( parsed )
		? parsed.filter( isFootnote )
		: [];
	const blockProps = useBlockProps();

	if ( ! footnotesSupported ) {
		return (
			<div { ...blockProps }>
				<Notice.Root intent="warning" icon={ icon }>
					<Notice.Title>{ __( 'Footnotes' ) }</Notice.Title>
					<Notice.Description>
						{ __(
							'Footnotes are not supported here. Add this block to post or page content.'
						) }
					</Notice.Description>
				</Notice.Root>
			</div>
		);
	}

	if ( ! footnotes.length ) {
		return (
			<div { ...blockProps }>
				<Placeholder
					icon={ <BlockIcon icon={ icon } /> }
					label={ __( 'Footnotes' ) }
					instructions={ __(
						'Footnotes found in blocks within this document will be displayed here.'
					) }
				/>
			</div>
		);
	}

	return (
		<ol { ...blockProps }>
			{ footnotes.map( ( { id, content } ) => (
				/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */
				<li
					key={ id }
					onMouseDown={ ( event ) => {
						// When clicking on the list item (not on descendants),
						// focus the rich text element since it's only 1px wide when
						// empty.
						if ( event.target === event.currentTarget ) {
							(
								event.currentTarget
									.firstElementChild as HTMLElement
							 ).focus();
							event.preventDefault();
						}
					} }
				>
					<RichText
						id={ id }
						tagName="span"
						value={ content }
						identifier={ id }
						// To do: figure out why the browser is not scrolling
						// into view when it receives focus.
						onFocus={ ( event ) => {
							if ( ! event.currentTarget.textContent!.trim() ) {
								event.currentTarget.scrollIntoView();
							}
						} }
						onChange={ ( nextFootnote ) => {
							updateMeta( {
								...meta,
								footnotes: JSON.stringify(
									footnotes.map( ( footnote ) => {
										return footnote.id === id
											? {
													content: nextFootnote,
													id,
												}
											: footnote;
									} )
								),
							} );
						} }
					/>{ ' ' }
					<a href={ `#${ id }-link` }>↩︎</a>
				</li>
			) ) }
		</ol>
	);
}
