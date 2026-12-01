export interface NavigationColorContext {
	textColor?: string;
	customTextColor?: string;
	backgroundColor?: string;
	customBackgroundColor?: string;
	overlayTextColor?: string;
	customOverlayTextColor?: string;
	overlayBackgroundColor?: string;
	customOverlayBackgroundColor?: string;
	style?: {
		color?: {
			text?: string;
			background?: string;
		};
	};
}

export interface NavigationColors {
	textColor?: string;
	customTextColor?: string;
	backgroundColor?: string;
	customBackgroundColor?: string;
}

export interface TemplatePartRecord {
	title: {
		rendered: string;
	};
}
