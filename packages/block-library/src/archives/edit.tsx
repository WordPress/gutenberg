import clsx from 'clsx';
import {
	ToggleControl,
	Spinner as WCSpinner,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { useServerSideRender } from '@wordpress/server-side-render';
import { useDisabled, useMergeRefs } from '@wordpress/compose';
import { useMemo } from '@wordpress/element';
import { SelectControl } from '@wordpress/ui';
import type { BlockEditProps } from '@wordpress/blocks';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import HtmlRenderer from '../utils/html-renderer';
import type { ArchivesAttributes } from './types';

const ARCHIVE_TYPE_ITEMS = [
	{ label: __( 'Year' ), value: 'yearly' },
	{ label: __( 'Month' ), value: 'monthly' },
	{ label: __( 'Week' ), value: 'weekly' },
	{ label: __( 'Day' ), value: 'daily' },
];

export default function ArchivesEdit( {
	attributes,
	setAttributes,
	name,
}: BlockEditProps< ArchivesAttributes > ) {
	// The label is edited in place, so it is left out of the preview request:
	// typing in it must not fetch a new preview.
	const { label, ...previewAttributes } = attributes;
	const { showLabel, showPostCounts, displayAsDropdown, type } = attributes;
	const hasEditableLabel = displayAsDropdown && showLabel;

	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	const { content, status, error } = useServerSideRender( {
		attributes: previewAttributes,
		skipBlockSupportAttributes: true,
		block: name,
	} );

	// The preview is not interactive. With an editable label, only the
	// dropdown is disabled, so the label stays editable.
	const disabledRef = useDisabled();
	const blockProps = useBlockProps();
	const disabledBlockRef = useMergeRefs( [ blockProps.ref, disabledRef ] );

	// The server renders the default label, which the editable one replaces,
	// so only its dropdown is kept.
	const dropdownHtml = useMemo( () => {
		if ( ! hasEditableLabel || ! content ) {
			return '';
		}
		const doc = new window.DOMParser().parseFromString(
			content,
			'text/html'
		);
		return doc.querySelector( 'select' )?.outerHTML ?? '';
	}, [ hasEditableLabel, content ] );

	return (
		<>
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						setAttributes( {
							displayAsDropdown: false,
							showLabel: true,
							showPostCounts: false,
							type: 'monthly',
						} );
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						label={ __( 'Display as dropdown' ) }
						isShownByDefault
						hasValue={ () => displayAsDropdown }
						onDeselect={ () =>
							setAttributes( { displayAsDropdown: false } )
						}
					>
						<ToggleControl
							label={ __( 'Display as dropdown' ) }
							checked={ displayAsDropdown }
							onChange={ () =>
								setAttributes( {
									displayAsDropdown: ! displayAsDropdown,
								} )
							}
						/>
					</ToolsPanelItem>

					{ displayAsDropdown && (
						<ToolsPanelItem
							label={ __( 'Show label' ) }
							isShownByDefault
							hasValue={ () => ! showLabel }
							onDeselect={ () =>
								setAttributes( { showLabel: true } )
							}
						>
							<ToggleControl
								label={ __( 'Show label' ) }
								checked={ showLabel }
								onChange={ () =>
									setAttributes( {
										showLabel: ! showLabel,
									} )
								}
							/>
						</ToolsPanelItem>
					) }

					<ToolsPanelItem
						label={ __( 'Show post counts' ) }
						isShownByDefault
						hasValue={ () => showPostCounts }
						onDeselect={ () =>
							setAttributes( { showPostCounts: false } )
						}
					>
						<ToggleControl
							label={ __( 'Show post counts' ) }
							checked={ showPostCounts }
							onChange={ () =>
								setAttributes( {
									showPostCounts: ! showPostCounts,
								} )
							}
						/>
					</ToolsPanelItem>

					<ToolsPanelItem
						label={ __( 'Group by' ) }
						isShownByDefault
						hasValue={ () => type !== 'monthly' }
						onDeselect={ () =>
							setAttributes( { type: 'monthly' } )
						}
					>
						<SelectControl
							label={ __( 'Group by' ) }
							items={ ARCHIVE_TYPE_ITEMS }
							value={
								ARCHIVE_TYPE_ITEMS.find(
									( item ) => item.value === type
								) ?? ARCHIVE_TYPE_ITEMS[ 0 ]
							}
							onValueChange={ ( item ) =>
								item && setAttributes( { type: item.value! } )
							}
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			{ status === 'loading' && (
				<div { ...blockProps }>
					<WCSpinner />
				</div>
			) }
			{ status === 'error' && (
				<div { ...blockProps }>
					<p>
						{ sprintf(
							/* translators: %s: Error message. */
							__( 'Error: %s' ),
							error!
						) }
					</p>
				</div>
			) }
			{ status === 'success' && hasEditableLabel && (
				<div
					{ ...blockProps }
					className={ clsx(
						blockProps.className,
						'wp-block-archives-dropdown'
					) }
				>
					<RichText
						identifier="label"
						tagName="label"
						className="wp-block-archives__label"
						aria-label={ __( 'Label text' ) }
						placeholder={ __( 'Archives' ) }
						withoutInteractiveFormatting
						value={ label }
						onChange={ ( value: string ) =>
							setAttributes( { label: value || undefined } )
						}
					/>
					<div ref={ disabledRef }>
						<HtmlRenderer html={ dropdownHtml } />
					</div>
				</div>
			) }
			{ status === 'success' && ! hasEditableLabel && (
				<HtmlRenderer
					wrapperProps={ { ...blockProps, ref: disabledBlockRef } }
					html={ content }
				/>
			) }
		</>
	);
}
