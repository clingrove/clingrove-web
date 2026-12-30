/**
 * Where the month to pick a date from, the centers, the specialties with their doctors and "needs
 * rebooking" are on the schedule page.
 *
 * false: no panel. The calendar has the whole width on every screen: the month opens from the
 * dates in the toolbar, the center and both lists are list boxes there, and "needs rebooking" is
 * beside the title.
 *
 * true: on a wide screen (1536px and up) they are in a panel beside the calendar, and the
 * toolbar is one line. Narrower screens are as with false, without the month.
 */
export const SIDE_PANEL = false as boolean;
