/** 5 -> "5.0", 4.98 -> "4.98", 4.9 -> "4.9". */
export const fmtRating = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(Number(v.toFixed(2))));
