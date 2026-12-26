/**
 * A decision API that accepts System One requests, such as Jev, or Clef on
 * Cloudflare Workers AI.
 */
export type DecisionApi = {
	/** Full endpoint URL. */
	url: string;
	/** Sent as a bearer token. */
	apiKey: string;
	/** The model name in the request body. */
	model: string;
};

/** A request with questions that each choose one of their criteria. */
export type ChoiceRequest = {
	model: string;
	state: unknown;
	questions: Record<
		string,
		{
			type: 'choice';
			instructions: string | Record< string, unknown >;
			/** The options, each with its description. */
			criteria: Record< string, string >;
		}
	>;
};

export type ChoiceAnswer = {
	/** The option with the highest probability. */
	choice: string;
	/** The probability of each option. They add up to about 1. */
	probabilities: Record< string, number >;
};

/* Cloudflare wraps every response in an envelope. Other providers do not. */
type CloudflareEnvelope = {
	success: boolean;
	errors?: unknown;
	result?: unknown;
};

type DecisionResponse = {
	answers?: Record< string, unknown >;
	usage?: { input_tokens?: number };
};

/* The first request to a cold model can take close to a minute. */
const TIMEOUT_MS = 120_000;

/**
 * Reads the decision API settings from the environment.
 *
 * @param env Environment variables.
 * @return Settings, or `undefined` when one is missing.
 */
export function getDecisionApi(
	env: NodeJS.ProcessEnv = process.env
): DecisionApi | undefined {
	const {
		DECISION_API_URL: url,
		DECISION_API_KEY: apiKey,
		DECISION_MODEL: model,
	} = env;
	return url && apiKey && model ? { url, apiKey, model } : undefined;
}

/**
 * Takes the response out of a response body, with or without a Cloudflare
 * envelope.
 *
 * @param body Parsed response body.
 * @return The response.
 */
export function readResponse( body: unknown ): DecisionResponse {
	if ( typeof body === 'object' && body !== null && 'success' in body ) {
		const envelope = body as CloudflareEnvelope;
		if ( envelope.success !== true ) {
			throw new Error(
				`The decision API failed: ${ JSON.stringify( envelope.errors ) }`
			);
		}
		return ( envelope.result ?? {} ) as DecisionResponse;
	}
	return ( body ?? {} ) as DecisionResponse;
}

/**
 * Reads one answer, `{ "type": "choice", "choice": "a", "probabilities": { … } }`.
 *
 * @param id     Question id.
 * @param answer Answer from the model.
 * @return The choice and the probabilities.
 */
export function readChoice( id: string, answer: unknown ): ChoiceAnswer {
	const { choice, probabilities } = ( answer ??
		{} ) as Partial< ChoiceAnswer >;
	if (
		typeof choice !== 'string' ||
		typeof probabilities !== 'object' ||
		probabilities === null
	) {
		throw new Error(
			`Unexpected answer for "${ id }": ${ JSON.stringify( answer ) }`
		);
	}
	return { choice, probabilities };
}

/**
 * Asks the model.
 *
 * @param request Request body.
 * @param api     Endpoint and key.
 * @return The answers, keyed by question id, and the input token count.
 */
export async function ask(
	request: ChoiceRequest,
	api: DecisionApi
): Promise< { answers: Record< string, ChoiceAnswer >; inputTokens: number } > {
	const response = await fetch( api.url, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${ api.apiKey }`,
			'content-type': 'application/json',
		},
		body: JSON.stringify( request ),
		signal: AbortSignal.timeout( TIMEOUT_MS ),
	} );

	if ( ! response.ok ) {
		throw new Error(
			`The decision API responded ${
				response.status
			}: ${ await response.text() }`
		);
	}

	const { answers = {}, usage } = readResponse( await response.json() );

	return {
		answers: Object.fromEntries(
			Object.keys( request.questions ).map( ( id ) => [
				id,
				readChoice( id, answers[ id ] ),
			] )
		),
		inputTokens: usage?.input_tokens ?? 0,
	};
}

/**
 * The options with the highest probabilities.
 *
 * @param answer Answer.
 * @param count  Number of options.
 * @return Options and probabilities, most likely first.
 */
export function rank(
	answer: ChoiceAnswer,
	count: number
): Array< [ string, number ] > {
	return Object.entries( answer.probabilities )
		.sort( ( [ , a ], [ , b ] ) => b - a )
		.slice( 0, count );
}
