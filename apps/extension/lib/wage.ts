export const WAGE_PER_HOUR = 20;

export function minutesToAfford(amount: number, hourlyRate: number): number {
	return (amount / hourlyRate) * 60;
}
