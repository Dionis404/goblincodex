// Event parameters verified against the game client on 13 December 2026.
export const ykEventsCheckedAt = '2026-12-13';

export const festiveArok = {
  opensAt: '2026-12-21T00:00:00Z',
  endsAt: '2027-01-01T00:00:00Z',
  stampsRequired: 5,
  variants: [
    { name: 'Пудинг', chance: 40 },
    { name: 'Пряник', chance: 35 },
    { name: 'Леденец', chance: 17 },
    { name: 'Санта', chance: 7 },
    { name: 'Ёлка', chance: 1 },
  ],
};

export const saluRaid = {
  opensAt: '2026-12-10T09:00:00Z',
  health: 54_690_656,
  partySize: 10,
  gemsByPlace: [2_000, 1_000, 500],
};

export const kovaHunt = {
  opensAt: '2026-12-13T04:00:00Z',
  hoursPerWindow: 6,
  firefruitPerThrow: 40,
  oddsOutOf: 5_000,
  firstOdds: 1,
  oddsPerMiss: 1,
  maxOdds: 157,
};

export const malandrixFeeding = {
  opensAt: '2026-12-10T23:00:00Z',
  berriesPerSnack: 75,
  dailyCap: 10,
  target: 8_000,
  vipWeightMultiplier: 2,
};

interface EventResult {
  name: string;
  species: string;
  format: string;
  endedAt: string;
  trainers: number;
  winner: string;
  detail: { label: string; value: string };
  podium?: { trainer: string; damage: number }[];
}

// Published results of early-access events, recorded as a historical snapshot.
export const eventResults: EventResult[] = [
  { name: 'Ondi', species: 'placeholder52', format: 'Рейд', endedAt: '2026-12-04T10:12:00Z',
    trainers: 754, winner: 'GrimReaper', detail: { label: 'Лидер по урону', value: 'pooks' },
    podium: [{ trainer: 'pooks', damage: 14_600_139 }, { trainer: 'Thigru', damage: 4_656_244 }, { trainer: 'Fujimight', damage: 3_501_223 }] },
  { name: 'Sleeping Malandrix', species: 'sassoon', format: 'Кормление', endedAt: '2026-12-04T00:02:00Z',
    trainers: 896, winner: 'ElGranjeroYT', detail: { label: 'Угощений', value: '8 320' } },
  { name: 'Salu', species: 'bloomyra', format: 'Рейд', endedAt: '2026-12-03T15:23:00Z',
    trainers: 293, winner: 'AdgS', detail: { label: 'Лидер по урону', value: 'pooks' },
    podium: [{ trainer: 'pooks', damage: 2_348_123 }, { trainer: 'Kusunoki', damage: 1_007_084 }, { trainer: 'maDsTorm', damage: 587_953 }] },
  { name: 'Kova', species: 'placeholder51', format: 'Уникальная поимка', endedAt: '2026-12-02T10:12:00Z',
    trainers: 820, winner: 'Sebirt', detail: { label: 'Бросков', value: '2 484' } },
  { name: 'Sleeping Malandrix', species: 'sassoon', format: 'Кормление', endedAt: '2026-12-02T00:01:00Z',
    trainers: 893, winner: 'Beateren', detail: { label: 'Угощений', value: '8 358' } },
  { name: 'Salu', species: 'bloomyra', format: 'Рейд', endedAt: '2026-12-01T06:30:00Z',
    trainers: 287, winner: 'goodmorning', detail: { label: 'Лидер по урону', value: 'Fujimight' },
    podium: [{ trainer: 'Fujimight', damage: 517_966 }, { trainer: 'Joaco', damage: 298_881 }, { trainer: 'ASyAe', damage: 274_151 }] },
];
