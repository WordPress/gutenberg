import { __ } from '@wordpress/i18n';
import { link, button, heading, caption } from '@wordpress/icons';

export interface ElementDefinition {
	name: string;
	label: string;
	description: string;
	icon: typeof link;
	isShownByDefault: boolean;
}

export const BASE_ELEMENTS: readonly ElementDefinition[] = [
	{
		name: 'link',
		label: __( 'Link' ),
		description: __( 'Manage the appearance of links.' ),
		icon: link,
		isShownByDefault: true,
	},
	{
		name: 'button',
		label: __( 'Button' ),
		description: __( 'Manage the appearance of buttons.' ),
		icon: button,
		isShownByDefault: true,
	},
	{
		name: 'heading',
		label: __( 'Heading' ),
		description: __( 'Manage the appearance of all headings.' ),
		icon: heading,
		isShownByDefault: true,
	},
	{
		name: 'caption',
		label: __( 'Caption' ),
		description: __( 'Manage the appearance of captions.' ),
		icon: caption,
		isShownByDefault: true,
	},
];

export const HEADING_LEVELS: readonly ElementDefinition[] = [
	{
		name: 'h1',
		label: __( 'H1' ),
		description: __( 'Manage the appearance of level 1 headings.' ),
		icon: heading,
		isShownByDefault: false,
	},
	{
		name: 'h2',
		label: __( 'H2' ),
		description: __( 'Manage the appearance of level 2 headings.' ),
		icon: heading,
		isShownByDefault: false,
	},
	{
		name: 'h3',
		label: __( 'H3' ),
		description: __( 'Manage the appearance of level 3 headings.' ),
		icon: heading,
		isShownByDefault: false,
	},
	{
		name: 'h4',
		label: __( 'H4' ),
		description: __( 'Manage the appearance of level 4 headings.' ),
		icon: heading,
		isShownByDefault: false,
	},
	{
		name: 'h5',
		label: __( 'H5' ),
		description: __( 'Manage the appearance of level 5 headings.' ),
		icon: heading,
		isShownByDefault: false,
	},
	{
		name: 'h6',
		label: __( 'H6' ),
		description: __( 'Manage the appearance of level 6 headings.' ),
		icon: heading,
		isShownByDefault: false,
	},
];

const ALL_ELEMENTS: readonly ElementDefinition[] = [
	...BASE_ELEMENTS,
	...HEADING_LEVELS,
];

export const ELEMENT_BY_NAME: Record< string, ElementDefinition > =
	Object.fromEntries( ALL_ELEMENTS.map( ( el ) => [ el.name, el ] ) );
