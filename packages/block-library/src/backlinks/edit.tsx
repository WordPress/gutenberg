import {
	BlockControls,
	HeadingLevelDropdown,
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	RangeControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { useDisabled } from '@wordpress/compose';
import { SwitchControl } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import type { BlockEditProps } from '@wordpress/blocks';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { BacklinksAttributes } from './types';

const DEFAULT_POSTS_TO_SHOW = 5;
const MIN_POSTS_TO_SHOW = 1;
const MAX_POSTS_TO_SHOW = 20;
const HEADING_LEVELS = [ 2, 3, 4, 5, 6 ];
/**
 * The canvas shows sample items, as Comments does in a template: a template
 * has no real post whose backlinks could be looked up.
 */
const MAX_SAMPLE_ITEMS = 3;

function getSampleItems() {
	return [
		{
			title: __( 'A post that links here' ),
			context: __(
				'This is the sentence in the other post that holds the link.'
			),
		},
		{
			title: __( 'Untitled, December 3' ),
			context: __(
				'A short note without a title still makes sense because of its sentence.'
			),
		},
		{
			title: __( 'A page that links here' ),
			context: __( 'Each item shows the sentence around its link.' ),
		},
	];
}

export default function BacklinksEdit( {
	attributes,
	setAttributes,
}: BlockEditProps< BacklinksAttributes > ) {
	const { heading, level, showContext, postsToShow } = attributes;
	const blockProps = useBlockProps();
	const disabledRef = useDisabled();
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const TagName = `h${ level }` as 'h2';
	const sampleItems = getSampleItems().slice(
		0,
		Math.min( postsToShow, MAX_SAMPLE_ITEMS )
	);

	return (
		<>
			<BlockControls group="block">
				<HeadingLevelDropdown
					value={ level }
					options={ HEADING_LEVELS }
					onChange={ ( newLevel: number ) =>
						setAttributes( { level: newLevel } )
					}
				/>
			</BlockControls>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () =>
						setAttributes( {
							showContext: true,
							postsToShow: DEFAULT_POSTS_TO_SHOW,
						} )
					}
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						hasValue={ () => ! showContext }
						label={ __( 'Show context' ) }
						onDeselect={ () =>
							setAttributes( { showContext: true } )
						}
						isShownByDefault
					>
						<SwitchControl
							label={ __( 'Show context' ) }
							description={ __(
								'Show the sentence that holds each link.'
							) }
							checked={ showContext }
							onCheckedChange={ ( value: boolean ) =>
								setAttributes( { showContext: value } )
							}
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						hasValue={ () => postsToShow !== DEFAULT_POSTS_TO_SHOW }
						label={ __( 'Number of items' ) }
						onDeselect={ () =>
							setAttributes( {
								postsToShow: DEFAULT_POSTS_TO_SHOW,
							} )
						}
						isShownByDefault
					>
						<RangeControl
							label={ __( 'Number of items' ) }
							value={ postsToShow }
							onChange={ ( value ) =>
								setAttributes( {
									postsToShow: value ?? DEFAULT_POSTS_TO_SHOW,
								} )
							}
							min={ MIN_POSTS_TO_SHOW }
							max={ MAX_POSTS_TO_SHOW }
							required
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<div { ...blockProps }>
				<RichText
					identifier="heading"
					tagName={ TagName }
					className="wp-block-backlinks__heading"
					aria-label={ __( 'Backlinks heading' ) }
					placeholder={ __( 'Add heading' ) }
					value={ heading ?? __( 'Linked from' ) }
					onChange={ ( value: string ) =>
						setAttributes( { heading: value } )
					}
					allowedFormats={ [ 'core/bold', 'core/italic' ] }
				/>
				<ul className="wp-block-backlinks__list" ref={ disabledRef }>
					{ sampleItems.map( ( item ) => (
						<li
							key={ item.title }
							className="wp-block-backlinks__item"
						>
							<a
								className="wp-block-backlinks__link"
								href="#backlinks-pseudo-link"
							>
								{ item.title }
							</a>
							{ showContext && (
								<p className="wp-block-backlinks__context">
									{ item.context }
								</p>
							) }
						</li>
					) ) }
				</ul>
			</div>
		</>
	);
}
