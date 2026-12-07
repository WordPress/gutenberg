import clsx from 'clsx';
import { __, _x, isRTL } from '@wordpress/i18n';
import {
	ToolbarButton,
	ToggleControl,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	BlockControls,
	InspectorControls,
	RichText,
	useBlockProps,
	useSettings,
	useBlockEditingMode,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import type { BlockEditProps } from '@wordpress/blocks';
import { getBlockSupport } from '@wordpress/blocks';
import { formatLTR } from '@wordpress/icons';
import { useOnEnter } from './use-enter';
import useDeprecatedAlign from './deprecated-attributes';
import DropCapOptionsControl from './drop-cap-options';
import {
	getDropCapOptions,
	getDropCapStyles,
	RESET_DROP_CAP,
} from './drop-cap';
import type {
	DropCapControlProps,
	ParagraphAttributes,
	ParagraphRTLControlProps,
} from './types';

function ParagraphRTLControl( {
	direction,
	setDirection,
}: ParagraphRTLControlProps ) {
	return (
		<ToolbarButton
			icon={ formatLTR }
			title={ _x( 'Left to right', 'editor button' ) }
			isActive={ direction === 'ltr' }
			onClick={ () => {
				setDirection( direction === 'ltr' ? undefined : 'ltr' );
			} }
		/>
	);
}

function hasDropCapDisabled( align?: string ) {
	return align === ( isRTL() ? 'left' : 'right' ) || align === 'center';
}

function DropCapControl( {
	clientId,
	attributes,
	setAttributes,
	name,
}: DropCapControlProps ) {
	// Please do not add a useSelect call to the paragraph block unconditionally.
	// Every useSelect added to a (frequently used) block will degrade load
	// and type performance. By moving it within InspectorControls, the subscription is
	// now only added for the selected block(s).
	const [ isDropCapFeatureEnabled ] = useSettings( 'typography.dropCap' );
	const hasSelectedStyleState = useSelect(
		( select ) => {
			const { hasSelectedBlockStyleState } = select( blockEditorStore );

			return hasSelectedBlockStyleState( clientId );
		},
		[ clientId ]
	);

	const { style, dropCap } = attributes;
	if ( ( ! isDropCapFeatureEnabled && ! dropCap ) || hasSelectedStyleState ) {
		return null;
	}

	const textAlign = style?.typography?.textAlign;

	let helpText: string;
	if ( hasDropCapDisabled( textAlign ) ) {
		helpText = __( 'Not available for aligned text.' );
	} else if ( dropCap ) {
		helpText = __( 'Showing large initial letter.' );
	} else {
		helpText = __( 'Show a large initial letter.' );
	}

	const isDropCapControlEnabledByDefault = getBlockSupport(
		name,
		'typography.defaultControls.dropCap',
		false
	) as boolean;

	return (
		<InspectorControls group="typography">
			<ToolsPanelItem
				hasValue={ () =>
					!! dropCap ||
					Object.values(
						getDropCapOptions( attributes.dropCapOptions )
					).some( ( value ) => value !== undefined )
				}
				label={ __( 'Drop cap' ) }
				isShownByDefault={ isDropCapControlEnabledByDefault }
				onDeselect={ () => setAttributes( RESET_DROP_CAP ) }
				resetAllFilter={ () => RESET_DROP_CAP }
				panelId={ clientId }
			>
				<div className="block-library-paragraph__drop-cap-control">
					{ isDropCapFeatureEnabled === true &&
						! hasDropCapDisabled( textAlign ) && (
							<DropCapOptionsControl
								attributes={ attributes }
								setAttributes={ setAttributes }
							/>
						) }
					<ToggleControl
						label={ __( 'Drop cap' ) }
						checked={ !! dropCap }
						onChange={ () =>
							setAttributes( { dropCap: ! dropCap } )
						}
						help={ helpText }
						disabled={ hasDropCapDisabled( textAlign ) }
					/>
				</div>
			</ToolsPanelItem>
		</InspectorControls>
	);
}

function ParagraphBlock( {
	attributes,
	mergeBlocks,
	onReplace,
	onRemove,
	setAttributes,
	clientId,
	isSelected: isSingleSelected,
	name,
}: BlockEditProps< ParagraphAttributes > ) {
	const { content, direction, dropCap, placeholder, style } = attributes;
	const textAlign = style?.typography?.textAlign;
	const hasDropCap = ! hasDropCapDisabled( textAlign ) && dropCap;
	const { preset } = getDropCapOptions( attributes.dropCapOptions );
	useDeprecatedAlign( attributes.align, style, setAttributes );
	const blockProps = useBlockProps( {
		ref: useOnEnter( { clientId, content: content as string } ),
		className: clsx( {
			'has-drop-cap': hasDropCap,
			[ `has-drop-cap-${ preset }` ]: hasDropCap && preset,
		} ),
		dir: direction,
		style: {
			direction,
			...( hasDropCap && getDropCapStyles( attributes ) ),
		},
		'aria-label': RichText.isEmpty( content )
			? __(
					'Empty block; start writing or type forward slash to choose a block'
				)
			: __( 'Block: Paragraph' ),
	} );
	const blockEditingMode = useBlockEditingMode();

	return (
		<>
			{ /* An empty fill would still draw an empty toolbar group. */ }
			{ blockEditingMode === 'default' && isRTL() && (
				<BlockControls group="block">
					<ParagraphRTLControl
						direction={ direction }
						setDirection={ ( newDirection ) =>
							setAttributes( { direction: newDirection } )
						}
					/>
				</BlockControls>
			) }
			{ isSingleSelected && (
				<DropCapControl
					name={ name }
					clientId={ clientId }
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			) }
			<RichText
				identifier="content"
				tagName="p"
				{ ...blockProps }
				value={ content as string }
				onChange={ ( newContent ) =>
					setAttributes( { content: newContent } )
				}
				onMerge={ mergeBlocks }
				onReplace={ onReplace }
				onRemove={ onRemove }
				data-empty={ RichText.isEmpty( content ) }
				placeholder={ placeholder || __( 'Type / to choose a block' ) }
				data-custom-placeholder={ placeholder ? true : undefined }
				__unstableEmbedURLOnPaste
				__unstableAllowPrefixTransformations
			/>
		</>
	);
}

export default ParagraphBlock;
