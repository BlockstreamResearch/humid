export const RATE_LIMITED =
	"The Liquid backend is limiting requests. Try again in a minute, or set another backend in the network settings.";
export const TOO_SLOW =
	"The Liquid backend took too long to answer, often because it is limiting requests. Try again in a minute.";

/** The scan errors that the user sees as they are. */
export const SCAN_ERRORS: readonly string[] = [RATE_LIMITED, TOO_SLOW];
