/** User-facing product name. Domain/packages may still say wagesav3. */
export const PRODUCT_NAME = "Seneca";

export const PRODUCT_TAGLINE = "Measure prices in hours of your life.";

/** Keep the published Chrome listing ID; slug may lag the display name. */
export const CHROME_EXTENSION_STORE_URL =
	"https://chromewebstore.google.com/detail/wageslav3/anhkcmapjhiiofpcgglfljphdgppilof";

/** Prefill for home → /chat “Update my earnings”. */
export const UPDATE_EARNINGS_CHAT_MESSAGE = "I'd like to update my earnings.";

/** Logged-in home guided actions → `/chat` with predetermined prompts. */
export const GUIDED_HOME_ACTIONS = [
	{
		id: "update-earnings",
		label: "update my earnings",
		message: UPDATE_EARNINGS_CHAT_MESSAGE,
	},
	{
		id: "add-job",
		label: "add a job",
		message: "I'd like to add a new job.",
	},
	{
		id: "life-cost",
		label: "check my life-cost wage",
		message: "What's my current life-cost wage and active job?",
	},
] as const;
