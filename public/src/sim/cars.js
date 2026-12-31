// The garage. Every number that makes a car feel different lives here.
// hl/hw/ht: half length, half width, height (m). armor divides damage taken. nose multiplies damage dealt with the front.
export const CARS = {
  icecream: {
    name: 'Sir Meltsalot', kind: 'Ice cream truck', mass: 3100, hl: 2.75, hw: 1.08, ht: 2.75, base: 3.2,
    accel: 11.5, top: 23, brake: 19, grip: 12.5, steer: .56, armor: .91, nose: 1.0,
    power: 'jingle', powerName: 'Irresistible Jingle', powerText: 'Every nearby driver suddenly wants a cone and drives to you, right through the sherbet you spill behind you.',
    cooldown: 25, duration: 5, plus: 'Shrugs off hits', minus: 'Slower than its ice cream melts',
    bars: { Speed: 2, Armour: 5, Agility: 2, Punch: 4 },
  },
  tow: {
    name: 'The Repossessor', kind: 'Tow truck', mass: 2500, hl: 2.85, hw: 1.04, ht: 2.15, base: 3.4,
    accel: 14, top: 27.5, brake: 21, grip: 13.5, steer: .56, armor: 1.42, nose: 1.13,
    power: 'hook', powerName: 'Express Towing', powerText: 'Hooks the nearest car and drags it behind you. Swing it into a wall for extra damage.',
    cooldown: 18, duration: 5, plus: 'Hits hardest with its nose', minus: 'Takes 50% more damage while towing',
    bars: { Speed: 3, Armour: 3, Agility: 3, Punch: 5 },
  },
  school: {
    name: 'Learner Fatality', kind: 'Driving school car', mass: 1150, hl: 1.98, hw: .84, ht: 1.45, base: 2.45,
    accel: 18.5, top: 33, brake: 25, grip: 17.5, steer: .6, armor: .95, nose: 1.3,
    power: 'swap', powerName: 'First Lesson', powerText: 'The nearest driver forgets everything: left is right and the brake is the gas for 3 seconds.',
    cooldown: 15, duration: 3, plus: 'Fast, nimble and quick to recharge', minus: 'Built out of biscuit tins',
    bars: { Speed: 5, Armour: 1, Agility: 5, Punch: 2 },
  },
};
export const PARKED = { name: 'Parked car', kind: 'Double parked', mass: 1250, hl: 2.1, hw: .86, ht: 1.42, base: 2.6, accel: 0, top: 1, brake: 6, grip: 9, steer: 0, armor: .8, nose: 1 };
export const CAR_IDS = Object.keys(CARS);
