import { __ } from '@wordpress/i18n';
import { useInstanceId } from '@wordpress/compose';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Menu, pending WordPress/gutenberg#76135.
	Menu,
	VisuallyHidden,
} from '@wordpress/ui';
import BlockPreview from '../block-preview';
import type {
	BlockPatternProps,
	PatternTransformationsMenuProps,
	TransformedPatternsProps,
} from './types';

function PatternTransformationsMenu( {
	patterns,
	onSelect,
	onSubmenuOpenChange,
}: PatternTransformationsMenuProps ) {
	if ( ! patterns.length ) {
		return null;
	}

	return (
		<Menu.SubmenuRoot onOpenChange={ onSubmenuOpenChange }>
			<Menu.SubmenuTrigger>
				<Menu.ItemLabel>{ __( 'Patterns' ) }</Menu.ItemLabel>
			</Menu.SubmenuTrigger>
			<Menu.Popup className="block-editor-block-switcher__pattern__transforms__menugroup">
				<div className="block-editor-block-switcher__preview">
					<BlockPatternsList
						patterns={ patterns }
						onSelect={ onSelect }
					/>
				</div>
			</Menu.Popup>
		</Menu.SubmenuRoot>
	);
}

function BlockPatternsList( { patterns, onSelect }: TransformedPatternsProps ) {
	const baseClassName =
		'block-editor-block-switcher__preview-patterns-container';
	const descriptionPrefix = useInstanceId(
		BlockPatternsList,
		`${ baseClassName }-list__item-description`
	);

	return (
		<>
			<Menu.Group
				className={ baseClassName }
				aria-label={ __( 'Patterns' ) }
			>
				{ patterns.map( ( pattern, index ) => (
					<BlockPattern
						key={ pattern.name }
						pattern={ pattern }
						descriptionId={
							pattern.description
								? `${ descriptionPrefix }-${ index }`
								: undefined
						}
						onSelect={ onSelect }
					/>
				) ) }
			</Menu.Group>
			{ patterns.map(
				( pattern, index ) =>
					!! pattern.description && (
						<VisuallyHidden
							key={ pattern.name }
							id={ `${ descriptionPrefix }-${ index }` }
						>
							{ pattern.description }
						</VisuallyHidden>
					)
			) }
		</>
	);
}

function BlockPattern( {
	pattern,
	descriptionId,
	onSelect,
}: BlockPatternProps ) {
	const baseClassName =
		'block-editor-block-switcher__preview-patterns-container';
	return (
		<Menu.Item
			label={ pattern.title }
			aria-label={ pattern.title }
			aria-describedby={ descriptionId }
			className={ `${ baseClassName }-list__item` }
			onClick={ () => onSelect( pattern.transformedBlocks ) }
		>
			<Menu.ItemLabel render={ <div /> }>
				<div aria-hidden="true">
					<BlockPreview
						blocks={ pattern.transformedBlocks }
						// Patterns may set the width of their preview.
						viewportWidth={
							( pattern.viewportWidth as number | undefined ) ||
							500
						}
					/>
				</div>
				<div className={ `${ baseClassName }-list__item-title` }>
					{ pattern.title }
				</div>
			</Menu.ItemLabel>
		</Menu.Item>
	);
}

export default PatternTransformationsMenu;
