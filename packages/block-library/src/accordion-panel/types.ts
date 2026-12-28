export interface AccordionPanelAttributes extends Record< string, unknown > {
	templateLock: 'all' | 'insert' | 'contentOnly' | false;
	allowedBlocks?: string[];
}

export interface AccordionPanelBlockContext {
	'core/accordion-open-by-default'?: boolean;
}
