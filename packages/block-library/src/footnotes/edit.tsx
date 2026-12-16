import type { BlockEditProps } from '@wordpress/blocks';
import {
	BlockIcon,
	RichText,
	store as blockEditorStore,
	useBlockEditingMode,
	useBlockProps,
} from '@wordpress/block-editor';
import { useEntityProp } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { Placeholder } from '@wordpress/components';
import { formatListNumbered as icon } from '@wordpress/icons';
import type { FootnoteItem, FootnotesContext } from './types';

const isFootnote = ( footnote: unknown ): footnote is FootnoteItem =>
	typeof ( footnote as FootnoteItem | null )?.id === 'string' &&
	( footnote as FootnoteItem ).id !== '';

export default function FootnotesEdit( {
	clientId,
	context: { postType, postId },
}: BlockEditProps & {
	context: FootnotesContext;
} ) {
	const [ meta, updateMeta ] = useEntityProp<
		{ footnotes?: string; [ key: string ]: unknown } | undefined
	>( 'postType', postType!, 'meta', postId );
	const footnotesSupported = 'string' === typeof meta?.footnotes;
	// A synced pattern disables its blocks, but footnote text belongs to the
	// post, so editing it doesn't change the pattern. Allow it only where the
	// pattern itself is editable: not nested, zoomed out or in a locked template.
	const editingModeInPattern = useSelect(
		( select ) => {
			const { getBlockParentsByBlockName, getBlockEditingMode } =
				select( blockEditorStore );
			const [ pattern ] = getBlockParentsByBlockName(
				clientId,
				'core/block',
				true
			);
			if ( ! pattern ) {
				return undefined;
			}

			// A container such as a Query Loop can supply another post's
			// metadata, so only the edited post's footnotes are editable.
			// Access core/editor by string to avoid an @wordpress/editor dependency.
			// eslint-disable-next-line @wordpress/data-no-store-string-literals
			const editor = select( 'core/editor' ) as
				| {
						getCurrentPostType: () => string;
						getCurrentPostId: () => number | string;
				  }
				| undefined;
			const isEditable =
				footnotesSupported &&
				getBlockEditingMode( pattern ) === 'default' &&
				editor?.getCurrentPostType() === postType &&
				editor?.getCurrentPostId() === postId;
			// Disable explicitly, as a binding would make the block contentOnly.
			return isEditable ? 'contentOnly' : 'disabled';
		},
		[ clientId, footnotesSupported, postType, postId ]
	);
	useBlockEditingMode( editingModeInPattern );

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
				<Placeholder
					icon={ <BlockIcon icon={ icon } /> }
					label={ __( 'Footnotes' ) }
					instructions={
						// Editors without a post, such as the pattern editor,
						// pass no post type.
						postType
							? __(
									'Footnotes are not supported here. Add this block to post or page content.'
								)
							: __(
									'Edit footnotes in the post or page where they appear.'
								)
					}
				/>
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
