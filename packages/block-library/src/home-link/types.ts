export interface HomeLinkAttributes {
	label?: string;
	opensInNewTab?: boolean;
	description?: string;
	textColor?: string;
	backgroundColor?: string;
	style?: {
		color?: {
			text?: string;
			background?: string;
		};
	};
	[ key: string ]: unknown;
}

export interface HomeLinkContext {
	textColor?: string;
	customTextColor?: string;
	backgroundColor?: string;
	customBackgroundColor?: string;
	fontSize?: string;
	customFontSize?: string;
	style?: {
		color?: {
			text?: string;
			background?: string;
		};
	};
}
