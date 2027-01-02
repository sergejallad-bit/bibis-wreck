// The pieces that facades are made of, in the order of the sheets in public/facades: [name, how many versions]. Drawn by tools/bake.
export const MODULES = [['oldwin', 4], ['archwin', 2], ['balc', 4], ['triple', 2], ['tripleseg', 2], ['pair', 2], ['midwin', 3], ['loggia', 4], ['modern', 3], ['curtain', 2], ['clad', 2], ['screen', 2], ['flush', 3], ['blank', 4], ['blocks', 2], ['rollshop', 3], ['shop', 2], ['arch', 1], ['plinth', 2], ['pilotis', 1], ['lobby', 1], ['edl', 3]];
export const COLS = 10, COUNT = MODULES.reduce((s, m) => s + m[1], 0);
/** name -> [first layer, versions] */
export const AT = {}; { let n = 0; for (const [k, c] of MODULES) { AT[k] = [n, c]; n += c; } }
