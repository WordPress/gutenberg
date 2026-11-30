export type PullQuoteAttributes = {
	value?: string;
	citation?: string;
	anchor?: string;
	textAlign?: string;
	style?: {
		typography?: {
			textAlign?: string;
		};
		[ key: string ]: unknown;
	};
};

export type DeprecatedPullQuoteAttributes = PullQuoteAttributes & {
	textAlign?: string;
	className?: string;
	mainColor?: string;
	customMainColor?: string;
	textColor?: string;
	customTextColor?: string;
	figureStyle?: string;
	align?: string;
};

export type PullQuoteDeprecatedStyle = {
	border?: {
		color?: string;
	};
	color?: {
		background?: string;
		text?: string;
	};
};
