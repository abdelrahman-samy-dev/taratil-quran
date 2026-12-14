/** The two trees and their addresses (kept apart from the data, which only the tree page loads). */
export type TreeId = 'prophets' | 'nasab';

export const TREE_TABS: { id: TreeId; label: string; path: string }[] = [
  { id: 'prophets', label: 'شجرة الأنبياء', path: '/seerah/tree' },
  { id: 'nasab', label: 'نسب النبي ﷺ', path: '/seerah/tree/nasab' },
];
