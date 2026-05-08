export const ASCII_TITLE = String.raw`
 __        __               ____  _                 
 \ \      / /_ _  __ _  ___/ ___|| | __ ___   _____ 
  \ \ /\ / / _\` |/ _\` |/ _ \___ \| |/ _\` \ \ / / _ \
   \ V  V / (_| | (_| |  __/___) | | (_| |\ V /  __/
    \_/\_/ \__,_|\__, |\___|____/|_|\__,_| \_/ \___|
                 |___/                               
`
	.replace(/^\n/, "")
	.trimEnd();

export const STORAGE_KEY = "wageslave.timer.preferences";

export const CURRENCIES = [
	{ code: "USD", label: "USD" },
	{ code: "EUR", label: "EUR" },
	{ code: "GBP", label: "GBP" },
	{ code: "CAD", label: "CAD" },
	{ code: "AUD", label: "AUD" },
	{ code: "JPY", label: "JPY" },
] as const;
