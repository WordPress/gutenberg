import type { ComponentType } from 'react';
import type { BlockEditProps } from '@wordpress/blocks';
import type { DownloadableBlock } from '../../store/types';

/**
 * The attributes of the `core/missing` block.
 */
export interface MissingAttributes extends Record< string, unknown > {
	originalName?: string;
	originalUndelimitedContent?: string;
	originalContent?: string;
}

export type MissingEditProps = BlockEditProps< MissingAttributes >;

/**
 * Wraps the edit component of the `core/missing` block.
 */
export type MissingHOC = (
	OriginalComponent: ComponentType< MissingEditProps >
) => ComponentType< MissingEditProps >;

export interface ModifiedWarningProps extends MissingEditProps {
	/**
	 * The block from the directory that has the name of the missing block.
	 */
	originalBlock: DownloadableBlock;
}

export interface InstallButtonProps {
	attributes: MissingAttributes;
	/**
	 * The block to install.
	 */
	block: DownloadableBlock;
	clientId: string;
}
