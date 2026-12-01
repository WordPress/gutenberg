import { __ } from '@wordpress/i18n';
import type { BlockEditProps } from '@wordpress/blocks';
import { useEffect } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	RichText,
	useBlockProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { generateAnchor, setAnchor } from './autogenerate-anchors';
import useDeprecatedTextAlign from '../utils/deprecated-text-align-attributes';
import type { HeadingAttributes, HeadingTagName } from './types';

function HeadingEdit(
	props: BlockEditProps< HeadingAttributes > & {
		style?: React.CSSProperties;
	}
) {
	const {
		attributes,
		setAttributes,
		mergeBlocks,
		onReplace,
		style,
		clientId,
	} = props;
	useDeprecatedTextAlign( props );
	const { content, level, placeholder, anchor } = attributes;
	const tagName = ( 'h' + level ) as HeadingTagName;
	const blockProps = useBlockProps( {
		style,
	} );

	const { canGenerateAnchors } = useSelect( ( select ) => {
		const { getGlobalBlockCount, getSettings } = select(
			blockEditorStore
		) as {
			getGlobalBlockCount: ( blockName: string ) => number;
			getSettings: () => { generateAnchors?: boolean };
		};
		const settings = getSettings();

		return {
			canGenerateAnchors:
				!! settings.generateAnchors ||
				getGlobalBlockCount( 'core/table-of-contents' ) > 0,
		};
	}, [] );

	const { __unstableMarkNextChangeAsNotPersistent } = useDispatch(
		blockEditorStore
	) as {
		__unstableMarkNextChangeAsNotPersistent: () => void;
	};

	// Initially set anchor for headings that have content but no anchor set.
	// This is used when transforming a block to heading, or for legacy anchors.
	useEffect( () => {
		if ( ! canGenerateAnchors ) {
			return;
		}

		if ( ! anchor && content ) {
			// This side-effect should not create an undo level.
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( {
				anchor:
					generateAnchor( clientId, content as string ) ?? undefined,
			} );
		}
		setAnchor( clientId, anchor ?? null );

		// Remove anchor map when block unmounts.
		return () => setAnchor( clientId, null );
	}, [
		anchor,
		content,
		clientId,
		canGenerateAnchors,
		setAttributes,
		__unstableMarkNextChangeAsNotPersistent,
	] );

	const onContentChange = ( value: string ) => {
		const newAttrs: Partial< HeadingAttributes > = { content: value };
		if (
			canGenerateAnchors &&
			( ! anchor ||
				! value ||
				generateAnchor( clientId, content as string ) === anchor )
		) {
			newAttrs.anchor = generateAnchor( clientId, value ) ?? undefined;
		}
		setAttributes( newAttrs );
	};

	return (
		<RichText
			identifier="content"
			tagName={ tagName }
			value={ content as string }
			onChange={ onContentChange }
			onMerge={ mergeBlocks }
			onReplace={ onReplace }
			onRemove={ onReplace ? () => onReplace( [] ) : undefined }
			placeholder={ placeholder || __( 'Heading' ) }
			{ ...blockProps }
		/>
	);
}

export default HeadingEdit;
