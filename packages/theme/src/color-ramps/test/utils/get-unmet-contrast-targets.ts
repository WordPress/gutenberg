import { getContrast } from '../../lib/color-utils.ts';
import type { Ramp } from '../../lib/types.ts';

const CONTRAST_COMBINATIONS: {
	bgs: ( keyof Ramp )[];
	fgs: ( keyof Ramp )[];
	target: number;
}[] = [
	{
		bgs: [ 'surface1', 'surface2', 'surface3' ],
		fgs: [ 'fgSurface3', 'fgSurface4', 'fgSurface5' ],
		target: 4.5,
	},
	{
		bgs: [ 'surface4', 'surface5' ],
		fgs: [ 'fgSurface4', 'fgSurface5' ],
		target: 4.5,
	},
	{
		bgs: [ 'bgFill1', 'bgFill2' ],
		fgs: [ 'fgFill' ],
		target: 4.5,
	},
	{
		bgs: [ 'bgFillInverted1', 'bgFillInverted2' ],
		fgs: [ 'fgFillInverted' ],
		target: 4.5,
	},
	{
		bgs: [ 'surface1', 'surface2', 'surface3' ],
		fgs: [ 'stroke3' ],
		target: 3,
	},
];

/**
 * List the text, fill, and stroke pairs within a ramp that miss their WCAG
 * target, measured from the emitted colors.
 *
 * @param ramp Generated colors by step name.
 */
export function getUnmetContrastTargets( ramp: Ramp ) {
	return CONTRAST_COMBINATIONS.flatMap( ( { bgs, fgs, target } ) =>
		bgs.flatMap( ( bg ) =>
			fgs
				.map( ( fg ) => ( {
					bg,
					fg,
					target,
					contrast: getContrast( ramp[ bg ], ramp[ fg ] ),
				} ) )
				.filter( ( { contrast } ) => contrast < target )
		)
	);
}
