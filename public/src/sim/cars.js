// The garage. Every number that makes a car feel different lives here.
// hl/hw/ht: half length, half width, height (m). armor divides damage taken. nose multiplies damage dealt with the front.
export const CARS = {
  taxi: {
    name: 'Servees, Servees!', mass: 1550, hl: 2.35, hw: .89, ht: 1.45, base: 2.8,
    accel: 16, top: 29.5, brake: 22, grip: 15, steer: .58, armor: 1.17, nose: 1.2,
    power: 'horn', powerName: 'Zammer, Zammer!', powerText: 'One honk so loud that every car within 16 metres takes off. So does the furniture.',
    cooldown: 14, duration: .8, bars: { Speed: 3, Armour: 2, Agility: 4, Punch: 3 },
  },
  fancy: {
    name: 'Masari el Baba', mass: 1350, hl: 2.25, hw: .98, ht: 1.15, base: 2.65,
    accel: 21, top: 36, brake: 27, grip: 18.5, steer: .58, armor: .69, nose: 1.2,
    power: 'shield', powerName: 'Bta3rif min baye?', powerText: 'For 5 seconds nobody dares to scratch you: whoever hits you flies away with the damage.',
    cooldown: 20, duration: 5, bars: { Speed: 5, Armour: 1, Agility: 5, Punch: 2 },
  },
  suv: {
    name: 'Kello bel To2sit', mass: 1500, hl: 2.18, hw: .93, ht: 1.68, base: 2.63,
    accel: 16.5, top: 30, brake: 24, grip: 16.5, steer: .6, armor: 1.5, nose: 1.15,
    power: 'assist', powerName: 'Driver Assist', powerText: 'For 6 seconds the car rolls out of the way of anything about to hit you, and your own hits launch people.',
    cooldown: 17, duration: 6, bars: { Speed: 4, Armour: 3, Agility: 4, Punch: 3 },
  },
  micra: {
    name: 'Zghire bas 2awiye', mass: 900, hl: 1.74, hw: .775, ht: 1.41, base: 2.25,
    accel: 17, top: 30.5, brake: 25, grip: 17.5, steer: .62, armor: .97, nose: 1.12,
    power: 'nosee', powerName: 'Ma Sheftak!', powerText: 'For 5 seconds you drive as if nobody is there. Nothing hurts you, and every car you touch goes flying.',
    cooldown: 20, duration: 5, bars: { Speed: 3, Armour: 1, Agility: 5, Punch: 2 },
  },
  batta: {
    name: 'El Batta', mass: 1180, hl: 2.16, hw: .84, ht: 1.38, base: 2.57,
    accel: 19, top: 33, brake: 24, grip: 15.5, steer: .64, armor: 1.03, nose: 1.18,
    power: 'spin', powerName: 'Tashfit!', powerText: 'For 3 seconds the car spins like a top in a cloud of tyre smoke. You steer the top, and everybody it reaches is thrown away.',
    cooldown: 16, duration: 3, bars: { Speed: 4, Armour: 2, Agility: 4, Punch: 3 },
  },
  van: {
    name: '3al Zewye, M3allem', mass: 1900, hl: 2.4, hw: .87, ht: 1.97, base: 2.6,
    accel: 15, top: 28, brake: 24, grip: 14, steer: .6, armor: 1.25, nose: 1.15,
    power: 'stop', powerName: 'Nazzelne Hon!', powerText: 'Somebody waved, so you stop dead. For 3 seconds whoever runs into you takes the damage and a flight.',
    cooldown: 14, duration: 3, bars: { Speed: 3, Armour: 3, Agility: 3, Punch: 2 },
  },
  bus: {
    name: 'Eja el Autocar', mass: 4200, hl: 3.95, hw: 1.16, ht: 2.9, base: 5.2,
    accel: 11.5, top: 23.5, brake: 18, grip: 12.5, steer: .66, armor: 1.66, nose: 1.1,
    power: 'smoke', powerName: 'Black Exhaust', powerText: 'For 5 seconds you leave a wall of black smoke. Drivers inside it see nothing and their engines choke.',
    cooldown: 18, duration: 5, bars: { Speed: 1, Armour: 5, Agility: 1, Punch: 4 },
  },
  hummer: {
    name: 'Mar7aba Watan', mass: 2900, hl: 2.5, hw: 1.1, ht: 1.9, base: 3.3,
    accel: 13.5, top: 26.5, brake: 20, grip: 13.5, steer: .46, armor: 1.48, nose: 1.15,
    power: 'checkpoint', powerName: 'Wa22ef 3endak!', powerText: 'Sets up a checkpoint behind you: four concrete barriers fall from the sky and close the road for 7 seconds. Whoever was following you can wait, or hit them.',
    cooldown: 18, duration: 1, bars: { Speed: 2, Armour: 5, Agility: 1, Punch: 4 },
  },
  tow: {
    name: 'Wossil el Winch!', mass: 2700, hl: 3.25, hw: 1.06, ht: 2.4, base: 3.8,
    accel: 14, top: 27.5, brake: 21, grip: 13.5, steer: .56, armor: 1.84, nose: 1.13,
    power: 'hook', powerName: 'Msaktak!', powerText: 'Hooks the nearest car, drags it for 5 seconds, then slings it away. Swing it into a wall for extra damage.',
    cooldown: 18, duration: 5, bars: { Speed: 3, Armour: 5, Agility: 3, Punch: 5 },
  },
  truck: {
    name: 'Battikh Express', mass: 3300, hl: 3.2, hw: 1.14, ht: 3.1, base: 3.9,
    accel: 12, top: 24.5, brake: 18, grip: 12.5, steer: .6, armor: .94, nose: 1.05,
    power: 'melons', powerName: '3al Sekkin ya Battikh!', powerText: 'Rolls out a dozen giant watermelons behind you. Whoever meets one flies and spins.',
    cooldown: 19, duration: 2.5, bars: { Speed: 2, Armour: 3, Agility: 1, Punch: 5 },
  },
  scooter: {
    name: 'Ana Wsolet', mass: 620, hl: 1.2, hw: .45, ht: 2.05, base: 1.9, bike: true,
    accel: 22, top: 37, brake: 28, grip: 20, steer: .6, armor: .68, nose: 1.3,
    power: 'order', powerName: 'Wosel el Delivery!', powerText: 'Throws five boiling hot orders at the nearest cars. Whoever gets one flies, and nobody gets a refund.',
    cooldown: 17, duration: 1.6, bars: { Speed: 5, Armour: 1, Agility: 5, Punch: 3 },
  },
};
export const PARKED = { name: 'Parked car', mass: 1250, hl: 2.36, hw: .89, ht: 1.42, base: 2.8, accel: 0, top: 1, brake: 6, grip: 9, steer: 0, armor: .8, nose: 1 };
/** Concrete blocks of the checkpoint. They only ever stand there. */
export const BARRIER = { name: 'Barrier', mass: 4500, hl: 1, hw: .34, ht: .95, base: 1.5, accel: 0, top: 1, brake: 30, grip: 30, steer: 0, armor: 1, nose: 1.25 };
export const CAR_IDS = Object.keys(CARS);
