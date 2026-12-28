/** A whole number with a comma every three digits: 1240 is "1,240". */
export const grouped = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
