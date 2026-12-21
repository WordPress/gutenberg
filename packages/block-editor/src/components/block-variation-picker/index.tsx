import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { layout } from '@wordpress/icons';
import type { ComponentProps } from 'react';
import type { BlockTypeIconDescriptor } from '@wordpress/blocks';
import Placeholder from '../placeholder';
import type { BlockVariationPickerProps } from './types';

function BlockVariationPicker( {
	icon = layout,
	label = __( 'Choose variation' ),
	instructions = __( 'Select a variation to start with:' ),
	variations,
	onSelect,
	allowSkip,
}: BlockVariationPickerProps ) {
	const classes = clsx( 'block-editor-block-variation-picker', {
		'has-many-variations': variations.length > 4,
	} );

	return (
		<Placeholder
			icon={ icon }
			label={ label }
			instructions={ instructions }
			className={ classes }
		>
			{ /*
			 * Disable reason: The `list` ARIA role is redundant but
			 * Safari+VoiceOver won't announce the list otherwise.
			 */
			/* eslint-disable jsx-a11y/no-redundant-roles */ }
			<ul
				className="block-editor-block-variation-picker__variations"
				role="list"
				aria-label={ __( 'Block variations' ) }
			>
				{ variations.map( ( variation ) => (
					<li key={ variation.name }>
						<WCButton
							__next40pxDefaultSize
							variant="tertiary"
							// A variation icon is a descriptor or the icon itself.
							icon={
								( variation.icon &&
								( variation.icon as BlockTypeIconDescriptor )
									.src
									? (
											variation.icon as BlockTypeIconDescriptor
										 ).src
									: variation.icon ) as ComponentProps<
									typeof WCButton
								>[ 'icon' ]
							}
							iconSize={ 48 }
							onClick={ () => onSelect( variation ) }
							className="block-editor-block-variation-picker__variation"
							label={ variation.description || variation.title }
						/>
						<span className="block-editor-block-variation-picker__variation-label">
							{ variation.title }
						</span>
					</li>
				) ) }
			</ul>
			{ /* eslint-enable jsx-a11y/no-redundant-roles */ }
			{ allowSkip && (
				<div className="block-editor-block-variation-picker__skip">
					<WCButton
						__next40pxDefaultSize
						variant="link"
						onClick={ () => onSelect() }
					>
						{ __( 'Skip' ) }
					</WCButton>
				</div>
			) }
		</Placeholder>
	);
}

export default BlockVariationPicker;
