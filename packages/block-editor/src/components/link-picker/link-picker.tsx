import {
	BaseControl,
	Button as WCButton,
	Popover as WCPopover,
	useBaseControlProps,
} from '@wordpress/components';
import { VisuallyHidden } from '@wordpress/ui';
import { useState, useId, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { MouseEvent } from 'react';
import LinkControl from '../link-control';
import { LinkPreview } from './link-preview';
import type { LinkControlValue } from '../link-control/types';
import type { LinkPickerProps } from './types';

/**
 * LinkPicker component that combines the preview button and search input.
 * Shows a preview button as a trigger, and opens a popover with search input when clicked.
 *
 * @param props                  - Component props
 * @param props.preview          - Preview data object
 * @param props.onSelect         - Callback when a suggestion is selected
 * @param props.suggestionsQuery - Query parameters for suggestions
 * @param props.label            - Label for the control
 * @param props.help             - Help text for the control
 */
export function LinkPicker( {
	preview,
	onSelect,
	suggestionsQuery,
	label,
	help,
}: LinkPickerProps ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const instanceId = useId();
	const dialogTitleId = `link-picker-title-${ instanceId }`;
	const dialogDescriptionId = `link-picker-description-${ instanceId }`;
	const anchorRef = useRef< HTMLButtonElement >( null );
	const wasOpenOnPressRef = useRef( false );

	// Use the proper BaseControl pattern for associating help text
	const { baseControlProps, controlProps } = useBaseControlProps( {
		help,
	} );

	const handleChange = ( newValue: LinkControlValue ) => {
		// Close the popover immediately
		setIsOpen( false );

		// When a link is selected in LinkControl
		if ( newValue ) {
			const suggestion = {
				url: newValue.url,
				kind: newValue.kind,
				type: newValue.type,
				id: newValue.id,
				title: newValue.title,
			};
			onSelect( suggestion );
		}
	};

	return (
		<BaseControl { ...baseControlProps }>
			<BaseControl.VisualLabel>{ label }</BaseControl.VisualLabel>
			<WCButton
				ref={ anchorRef }
				onMouseDown={ () => {
					wasOpenOnPressRef.current = isOpen;
				} }
				// Non-pointer activation has no press, and a `detail` of 0.
				onClick={ ( event: MouseEvent ) =>
					setIsOpen(
						event.detail === 0
							? ! isOpen
							: ! wasOpenOnPressRef.current
					)
				}
				aria-haspopup="dialog"
				aria-expanded={ isOpen }
				aria-describedby={ controlProps[ 'aria-describedby' ] }
				variant="secondary"
				__next40pxDefaultSize
				className="link-preview-button"
			>
				{ label && <VisuallyHidden>{ label }:</VisuallyHidden> }
				<LinkPreview
					title={ preview.title || __( 'Add link' ) }
					url={ preview.url }
					image={ preview.image }
					badges={ preview.badges }
				/>
			</WCButton>
			{ isOpen && (
				<WCPopover
					anchor={ anchorRef.current }
					onClose={ () => setIsOpen( false ) }
					placement="left-start"
					offset={ 36 }
					shift
				>
					<div
						role="dialog"
						aria-labelledby={ dialogTitleId }
						aria-describedby={ dialogDescriptionId }
					>
						<VisuallyHidden>
							<h2 id={ dialogTitleId }>
								{ __( 'Select a link' ) }
							</h2>
							<p id={ dialogDescriptionId }>
								{ __(
									'Search for and add a link to the navigation item.'
								) }
							</p>
						</VisuallyHidden>
						<LinkControl
							// @ts-expect-error `LinkControl` reads a `null` value as no link.
							value={ null }
							onChange={ handleChange }
							suggestionsQuery={ suggestionsQuery }
							showInitialSuggestions
							forceIsEditingLink
							settings={ [] }
						/>
					</div>
				</WCPopover>
			) }
		</BaseControl>
	);
}
