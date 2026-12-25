// Which process makes each element, in the order each process gives them up.
// After J. Johnson's origin-of-the-elements chart, simplified to one main source each.
export const PROCESS = {
  bb: { name: 'the Big Bang', unit: '' },
  cr: { name: 'cosmic rays splitting gas', unit: 'collisions' },
  cc: { name: 'exploding massive stars', unit: 'massive stars' },
  agb: { name: 'dying low-mass stars', unit: 'red giants' },
  ia: { name: 'exploding white dwarfs', unit: 'white dwarfs' },
  ns: { name: 'merging neutron stars', unit: 'mergers' },
};
const ORDER = {
  bb: 'H He Li',
  cc: 'O Ne Mg Si S Ar Al Ca Na P Cl K Ti F Sc Co Zn Ga Ge As Se Br Kr Rb',
  agb: 'C N Sr Zr Ba Y Pb Ce La Mo Nb Nd Sn Pr Tc W Hg Hf Ta Tl',
  ia: 'Fe Ni Cr Mn Cu V',
  cr: 'B Be',
  ns: 'Pt Au Xe Os Ir I Te Ru Pd Ag Eu Gd Dy Rh Er Yb Sm Cd Ho Cs Tb In Sb Re Tm Lu Bi Th U Ra Rn Po Ac Pa Np Pu Am Cm Pm At Fr Bk Cf',
};
// How many of its process an element needs before its line shows: first, growth.
const NEED = { bb: [0, 0], cc: [1500, 1.62], agb: [7, 1.62], ia: [2, 2.2], cr: [3e4, 5], ns: [1, 1.17] };

const NAMES = 'Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminium Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel Copper Zinc Gallium Germanium Arsenic Selenium Bromine Krypton Rubidium Strontium Yttrium Zirconium Niobium Molybdenum Technetium Ruthenium Rhodium Palladium Silver Cadmium Indium Tin Antimony Tellurium Iodine Xenon Caesium Barium Lanthanum Cerium Praseodymium Neodymium Promethium Samarium Europium Gadolinium Terbium Dysprosium Holmium Erbium Thulium Ytterbium Lutetium Hafnium Tantalum Tungsten Rhenium Osmium Iridium Platinum Gold Mercury Thallium Lead Bismuth Polonium Astatine Radon Francium Radium Actinium Thorium Protactinium Uranium Neptunium Plutonium Americium Curium Berkelium Californium'.split(' ');
const SYMS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf'.split(' ');

const source = {};
for (const [p, list] of Object.entries(ORDER)) list.split(' ').forEach((sym, j) => {
  const [a, b] = NEED[p];
  source[sym] = { process: p, need: p === 'ns' ? Math.floor(a * b ** j + j) : a * b ** j };
});
export const ELEMENTS = SYMS.map((sym, i) => ({ z: i + 1, sym, name: NAMES[i], ...source[sym] }));
