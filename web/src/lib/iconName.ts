/* Stand-in for frontend/components/ui when the shared wire types are built
 * for the web: they only need the name type. On the web an icon is a
 * Material Icons ligature, so any MaterialIcons glyph name is a string. */
export type IconName = string;
