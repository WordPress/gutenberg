import type { BlockEditProps } from '@wordpress/blocks';
import type { RichTextData } from '@wordpress/rich-text';

export interface TabItem {
	label: string | RichTextData;
}

export type TabListAttributes = {
	tabs: TabItem[];
	ariaLabel?: string;
};

export interface TabListEditProps extends BlockEditProps< TabListAttributes > {
	__unstableLayoutClassNames?: string;
}

export interface TabMoversProps {
	tabsClientId: string | null;
}
