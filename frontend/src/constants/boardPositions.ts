export interface BoardPositionOption {
  value: string;
  shortLabel: string;
  description: string;
}

export const BOARD_POSITIONS: BoardPositionOption[] = [
  {
    value: 'Overhead 90° (Board overhead, 90° to horizontal)',
    shortLabel: 'Overhead 90°',
    description: 'Board overhead, 90° to horizontal',
  },
  {
    value: 'Front Upper 60° (Board in front, angled up 60° to horizontal)',
    shortLabel: 'Front Upper 60°',
    description: 'Board in front, angled up 60° to horizontal',
  },
  {
    value: 'Front Level 0° (Board directly in front, 0°)',
    shortLabel: 'Front Level 0°',
    description: 'Board directly in front, 0°',
  },
  {
    value: 'Front Lower 30° (Board in front, angled down 30°)',
    shortLabel: 'Front Lower 30°',
    description: 'Board in front, angled down 30°',
  },
  {
    value: 'Tabletop Flat 0° (Board flat on table, 0° horizontal)',
    shortLabel: 'Tabletop Flat 0°',
    description: 'Board flat on table, 0° horizontal',
  },
];

export const getShortBoardPosition = (raw?: string | null): string => {
  if (!raw) return 'Unspecified position';
  const match = BOARD_POSITIONS.find(p => p.value === raw);
  return match ? match.shortLabel : raw;
};
