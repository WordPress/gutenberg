/**
 * Generates the opacity/dim class based on given number.
 *
 * @param ratio Dim/opacity number.
 *
 * @return Generated class.
 */
export function dimRatioToClass( ratio?: number ) {
	return ratio === undefined
		? null
		: 'has-background-dim-' + 10 * Math.round( ratio / 10 );
}
