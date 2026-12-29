export type SocialLinksBlockAttributes = {
	iconColor?: string;
	customIconColor?: string;
	iconColorValue?: string;
	iconBackgroundColor?: string;
	customIconBackgroundColor?: string;
	iconBackgroundColorValue?: string;
	openInNewTab: boolean;
	showLabels: boolean;
	size?: string;
	className?: string;
	layout?: {
		orientation?: 'horizontal' | 'vertical';
		type?: string;
		justifyContent?: string;
	};
	style?: Record< string, unknown >;
};

export type DeprecatedSocialLinksAttributes =
	Partial< SocialLinksBlockAttributes > & {
		itemsJustification?: string;
	};

export interface ColorValueObject {
	color?: string | null;
	class?: string;
}

export interface SocialLinksEditProps {
	iconBackgroundColor: ColorValueObject;
	iconColor: ColorValueObject;
	setIconBackgroundColor: ( color?: string ) => void;
	setIconColor: ( color?: string ) => void;
}
