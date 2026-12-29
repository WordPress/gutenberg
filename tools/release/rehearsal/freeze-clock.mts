/**
 * Preload that fixes `Date` at REHEARSAL_FIXED_TIME for the release CLI.
 *
 * Load it with `node --import`. Child processes do not inherit it, so npm,
 * Lerna and the build keep the real clock.
 */
const fixed = Date.parse( process.env.REHEARSAL_FIXED_TIME ?? '' );
if ( Number.isNaN( fixed ) ) {
	throw new Error( 'REHEARSAL_FIXED_TIME must be an ISO date.' );
}
const RealDate = Date;

class FixedDate extends RealDate {
	constructor( ...args ) {
		if ( args.length === 0 ) {
			super( fixed );
		} else {
			super( ...args );
		}
	}

	static now() {
		return fixed;
	}
}

globalThis.Date = FixedDate;
