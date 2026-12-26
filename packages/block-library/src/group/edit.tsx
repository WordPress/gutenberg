import { useDispatch, useSelect } from '@wordpress/data';
import {
	InnerBlocks,
	useBlockProps,
	InspectorControls,
	useInnerBlocksProps,
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { BlockEditProps, BlockVariation } from '@wordpress/blocks';
import GroupPlaceHolder, { useShouldShowPlaceHolder } from './placeholder';
import { unlock } from '../lock-unlock';
import type {
	GroupAttributes,
	GroupEditControlsProps,
	GroupLayout,
} from './types';

const { HTMLElementControl } = unlock( blockEditorPrivateApis );

/**
 * Render inspector controls for the Group block.
 *
 * @param props                 Component props.
 * @param props.tagName         The HTML tag name.
 * @param props.onSelectTagName onChange function for the SelectControl.
 * @param props.clientId        The client ID of the current block.
 *
 * @return The control group.
 */
function GroupEditControls( {
	tagName,
	onSelectTagName,
	clientId,
}: GroupEditControlsProps ) {
	return (
		<InspectorControls group="advanced">
			<HTMLElementControl
				tagName={ tagName }
				onChange={ onSelectTagName }
				clientId={ clientId }
				options={ [
					{ label: __( 'Default (<div>)' ), value: 'div' },
					{ label: '<header>', value: 'header' },
					{ label: '<main>', value: 'main' },
					{ label: '<section>', value: 'section' },
					{ label: '<article>', value: 'article' },
					{ label: '<aside>', value: 'aside' },
					{ label: '<footer>', value: 'footer' },
				] }
			/>
		</InspectorControls>
	);
}

function GroupEdit( {
	attributes,
	name,
	setAttributes,
	clientId,
}: BlockEditProps< GroupAttributes > ) {
	const { hasInnerBlocks, themeSupportsLayout } = useSelect(
		( select ) => {
			const { getBlock, getSettings } = select( blockEditorStore );
			const block = getBlock( clientId );
			return {
				hasInnerBlocks: !! ( block && block.innerBlocks.length ),
				themeSupportsLayout: getSettings()?.supportsLayout,
			};
		},
		[ clientId ]
	);

	const {
		tagName: TagName = 'div',
		templateLock,
		allowedBlocks,
		layout = {},
	} = attributes;

	// Layout settings.
	const { type = 'default', isManualPlacement } = layout as GroupLayout;
	const layoutSupportEnabled =
		themeSupportsLayout || type === 'flex' || type === 'grid';

	// State, not a ref, so that the element is there on the next render.
	const [ dropZoneElement, setDropZoneElement ] =
		useState< HTMLElement | null >( null );
	const blockProps = useBlockProps( { ref: setDropZoneElement } );

	const [ showPlaceholder, setShowPlaceholder ] = useShouldShowPlaceHolder( {
		attributes,
		usedLayoutType: type,
		hasInnerBlocks,
	} );

	// Default to the regular appender being rendered.
	let renderAppender:
		typeof InnerBlocks.ButtonBlockAppender | false | undefined;
	if ( showPlaceholder ) {
		// In the placeholder state, ensure the appender is not rendered.
		// This is needed because `...innerBlocksProps` is used in the placeholder
		// state so that blocks can dragged onto the placeholder area
		// from both the list view and in the editor canvas.
		renderAppender = false;
	} else if (
		type === 'grid' &&
		isManualPlacement &&
		window.__experimentalEnableGridInteractivity
	) {
		// The Canvas has its own grid cell appenders.
		renderAppender = false;
	} else if ( ! hasInnerBlocks ) {
		// When there is no placeholder, but the block is also empty,
		// use the larger button appender.
		renderAppender = InnerBlocks.ButtonBlockAppender;
	}

	const innerBlocksProps = useInnerBlocksProps(
		layoutSupportEnabled
			? blockProps
			: { className: 'wp-block-group__inner-container' },
		{
			dropZoneElement,
			templateLock,
			allowedBlocks: allowedBlocks as string[] | undefined,
			renderAppender,
		}
	);

	const { selectBlock } = useDispatch( blockEditorStore );

	const selectVariation = (
		nextVariation: BlockVariation< GroupAttributes >
	) => {
		setAttributes( nextVariation.attributes! );
		selectBlock( clientId, -1 );
		setShowPlaceholder( false );
	};

	const TagNameComponent = TagName as 'div';

	return (
		<>
			<GroupEditControls
				tagName={ TagName }
				onSelectTagName={ ( value ) =>
					setAttributes( { tagName: value } )
				}
				clientId={ clientId }
			/>
			{ showPlaceholder && (
				<div>
					{ innerBlocksProps.children }
					<GroupPlaceHolder
						name={ name }
						onSelect={ selectVariation }
					/>
				</div>
			) }
			{ layoutSupportEnabled && ! showPlaceholder && (
				<TagNameComponent { ...innerBlocksProps } />
			) }
			{ /* Ideally this is not needed but it's there for backward compatibility reason
				to keep this div for themes that might rely on its presence */ }
			{ ! layoutSupportEnabled && ! showPlaceholder && (
				<TagNameComponent { ...blockProps }>
					<div { ...innerBlocksProps } />
				</TagNameComponent>
			) }
		</>
	);
}

export default GroupEdit;
