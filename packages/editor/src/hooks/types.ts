import type { ComponentType } from 'react';

export interface HookBlockEditProps {
	name: string;
	clientId: string;
	isSelected?: boolean;
	attributes: Record< string, unknown >;
	setAttributes: ( attrs: Record< string, unknown > ) => void;
	[ key: string ]: unknown;
}

export type BlockEditComponent = ComponentType< HookBlockEditProps >;

export interface MediaUploadModalWrapperProps {
	allowedTypes?: string[];
	multiple?: boolean | string;
	value?: unknown;
	onSelect: ( media: unknown ) => void;
	onClose?: () => void;
	title?: string;
	modalClass?: string;
	render: ( args: { open: () => void } ) => React.ReactNode;
}

export interface MediaUploadModalWrapperState {
	isOpen: boolean;
}

export interface NavigationViewButtonProps {
	attributes: {
		kind?: string;
		id?: number | string;
		type?: string;
	};
}

export interface PatternOverridesControlsProps extends HookBlockEditProps {
	attributes: {
		metadata?: {
			name?: string;
			bindings?: Record< string, { source?: string } >;
		};
		[ key: string ]: unknown;
	};
}
