// Names in public rooms are read by strangers. This catches the plain cases in the languages heard in Beirut; the host can remove people for the rest.
const ANY = 'fuck|nigger|nigga|faggot|whore|hitler|sharmout|charmout|3ahira|2a7be|manyak|manyouk|kesemak|kesomak|kosomak|kesekht|kisikht|kossomak|شرموط|منيوك|منيك|عاهر|قحب|كسم|كساخت'.split('|');
const WHOLE = new Set('cunt nazi pedo rapist shit bitch slut cock pussy fag rape porn sex a7be kahbe kes kos koss kess ayre ayri eyre eyri zeb zebb zebe neek niik tiz tize pute putain salope connard encule louti كس زب طيز اير ايري نيك لوطي'.split(' '));
const LOOKS = { 0: 'o', 1: 'i', 4: 'a', $: 's', '@': 'a', '!': 'i' };
export const rude = s => {
  const a = String(s).toLowerCase().normalize('NFKD').replace(/\p{M}/gu, ''), b = a.replace(/[014$@!]/g, c => LOOKS[c]);
  return [a, b].some(t => ANY.some(w => t.replace(/[^\p{L}\p{N}]/gu, '').includes(w)) || t.split(/[^\p{L}\p{N}]+/u).some(w => WHOLE.has(w)) || WHOLE.has(t.replace(/[^\p{L}\p{N}]/gu, '')));
};
