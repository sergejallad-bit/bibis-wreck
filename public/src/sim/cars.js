// The garage. Every number that makes a car feel different lives here.
// hl/hw/ht: half length, half width, height (m). armor divides damage taken. nose multiplies damage dealt with the front.
export const CARS = {
  taxi: {
    name: 'Service, Service!', kind: 'Old taxi', mass: 1550, hl: 2.35, hw: .89, ht: 1.45, base: 2.8,
    accel: 16, top: 29.5, brake: 22, grip: 15, steer: .58, armor: 1.06, nose: 1.2,
    power: 'horn', powerName: 'The Horn', powerText: 'One honk so loud that every car within 14 metres is thrown away from you. Walls do the rest.',
    cooldown: 14, duration: .8, bars: { Speed: 3, Armour: 2, Agility: 4, Punch: 3 },
  },
  fancy: {
    name: "Papa's Money", kind: 'Fancy car', mass: 1350, hl: 2.25, hw: .98, ht: 1.15, base: 2.65,
    accel: 21, top: 36, brake: 27, grip: 18.5, steer: .58, armor: .73, nose: 1.2,
    power: 'shield', powerName: 'Do You Know Who My Father Is?', powerText: 'For 5 seconds nobody dares to scratch you: every hit bounces back to the one who hit you.',
    cooldown: 20, duration: 5, bars: { Speed: 5, Armour: 1, Agility: 5, Punch: 2 },
  },
  suv: {
    name: '84 Easy Payments', kind: 'Small Chinese SUV', mass: 1500, hl: 2.18, hw: .93, ht: 1.68, base: 2.63,
    accel: 16.5, top: 30, brake: 24, grip: 16.5, steer: .6, armor: 1.5, nose: 1.15,
    power: 'assist', powerName: 'Driver Assist', powerText: 'For 6 seconds the car jumps out of the way of anything about to hit you, and your own hits are 40% stronger.',
    cooldown: 17, duration: 6, bars: { Speed: 4, Armour: 3, Agility: 4, Punch: 3 },
  },
  van: {
    name: 'Next Corner, Please', kind: 'Worn-out minibus', mass: 1900, hl: 2.4, hw: .87, ht: 1.97, base: 2.6,
    accel: 15, top: 28, brake: 24, grip: 14, steer: .6, armor: 1.05, nose: 1.1,
    power: 'stop', powerName: 'Passenger!', powerText: 'Somebody waved, so you stop dead. For 3 seconds whoever runs into you takes the damage, and you take none from behind.',
    cooldown: 14, duration: 3, bars: { Speed: 3, Armour: 3, Agility: 3, Punch: 2 },
  },
  bus: {
    name: 'Line Four and a Half', kind: 'Old mountain bus', mass: 4200, hl: 3.95, hw: 1.16, ht: 2.9, base: 5.2,
    accel: 11.5, top: 23.5, brake: 18, grip: 12.5, steer: .66, armor: 1.37, nose: 1.0,
    power: 'smoke', powerName: 'Black Exhaust', powerText: 'For 5 seconds you leave a wall of black smoke. Drivers inside it see nothing and their engines choke.',
    cooldown: 18, duration: 5, bars: { Speed: 1, Armour: 5, Agility: 1, Punch: 4 },
  },
  hummer: {
    name: 'Please Wait Here', kind: 'Army Hummer', mass: 2900, hl: 2.5, hw: 1.1, ht: 1.9, base: 3.3,
    accel: 13.5, top: 26.5, brake: 20, grip: 13.5, steer: .46, armor: 1.47, nose: 1.15,
    power: 'checkpoint', powerName: 'Checkpoint', powerText: 'Sets up a checkpoint behind you: four concrete barriers across the road for 7 seconds. Whoever was following you can wait, or hit them.',
    cooldown: 18, duration: 1, bars: { Speed: 2, Armour: 5, Agility: 1, Punch: 4 },
  },
  tow: {
    name: 'The Repossessor', kind: 'Yellow tow truck', mass: 2700, hl: 3.25, hw: 1.06, ht: 2.4, base: 3.8,
    accel: 14, top: 27.5, brake: 21, grip: 13.5, steer: .56, armor: 1.96, nose: 1.13,
    power: 'hook', powerName: 'Express Towing', powerText: 'Hooks the nearest car and drags it behind you for 5 seconds. Swing it into a wall for extra damage.',
    cooldown: 18, duration: 5, bars: { Speed: 3, Armour: 5, Agility: 3, Punch: 5 },
  },
  truck: {
    name: 'The Melon Express', kind: 'Painted old truck', mass: 3300, hl: 3.2, hw: 1.14, ht: 3.1, base: 3.9,
    accel: 12, top: 24.5, brake: 18, grip: 12.5, steer: .6, armor: .86, nose: 1.05,
    power: 'melons', powerName: 'Watermelon Sale', powerText: 'Drops ten watermelons behind you. Whoever drives over one takes damage and spins out.',
    cooldown: 19, duration: 2.5, bars: { Speed: 2, Armour: 3, Agility: 1, Punch: 5 },
  },
};
export const PARKED = { name: 'Parked car', kind: 'Double parked', mass: 1250, hl: 2.36, hw: .89, ht: 1.42, base: 2.8, accel: 0, top: 1, brake: 6, grip: 9, steer: 0, armor: .8, nose: 1 };
/** Concrete blocks of the checkpoint. They only ever stand there. */
export const BARRIER = { name: 'Barrier', kind: 'Concrete', mass: 4500, hl: 1, hw: .34, ht: .95, base: 1.5, accel: 0, top: 1, brake: 30, grip: 30, steer: 0, armor: 1, nose: 1.25 };
export const CAR_IDS = Object.keys(CARS);
