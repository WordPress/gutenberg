export interface AccordionHeadingAttributes extends Record< string, unknown > {
	openByDefault: boolean;
	title?: string;
	level?: number;
	iconPosition: 'left' | 'right';
	showIcon: boolean;
}

export interface AccordionHeadingBlockContext {
	'core/accordion-icon-position'?: 'left' | 'right';
	'core/accordion-show-icon'?: boolean;
	'core/accordion-heading-level'?: number;
}
