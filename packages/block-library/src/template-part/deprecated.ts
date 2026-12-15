import blockJson from './block.json';
import { createReadOverrideBlocksDeprecation } from '../utils/slot-fills-block';
import type { TemplatePartAttributes } from './types';

// Reads the Override blocks saved inside the block into its `slots` attribute.
const readOverrideBlocks =
	createReadOverrideBlocksDeprecation< TemplatePartAttributes >( blockJson );

export default [ readOverrideBlocks ];
