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

export const DEFAULT_HOME_COUNTRY = "US";
export const DEFAULT_COMPARISON_COUNTRIES = ["TH", "JP", "DE"] as const;
