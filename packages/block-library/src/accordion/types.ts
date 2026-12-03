export interface AccordionAttributes extends Record< string, unknown > {
	iconPosition: string;
	showIcon: boolean;
	autoclose: boolean;
	headingLevel: number;
	levelOptions?: number[];
}

export interface AccordionItemState {
	id: string;
	isOpen: boolean;
}

export interface AccordionContext {
	id: string;
	autoclose: boolean;
	openByDefault: boolean;
	accordionItems: AccordionItemState[];
}
