// Gouache families: [wash, body, light, ink]. Every painted thing belongs to one.
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const FAMILIES = {
  matrix:   ['#dcc48f', '#e6d3a4', '#efe2bf', '#a98a55'],
  rose:     ['#cf8f78', '#dda28b', '#e9bda6', '#9a5546'],
  ochre:    ['#d3a263', '#dfb678', '#ebcd9b', '#96683a'],
  salmon:   ['#d69a78', '#e2b08e', '#edcaad', '#9c5f45'],
  nucleus:  ['#a8604a', '#c07a5b', '#d9a07a', '#6f3a2f'],
  chromatin:['#c98f55', '#e0b473', '#efd09a', '#7d4a30'],
  plasma:   ['#e2cd9c', '#ecdcb4', '#f4e9cd', '#a98d59'],
  brick:    ['#9c3f2e', '#b04e39', '#c46a50', '#5f231c'],
  wall:     ['#b5674e', '#c67d61', '#d99c80', '#74392c'],
  macro:    ['#6a9a92', '#86b0a5', '#aecbbd', '#335e5b'],
  neutro:   ['#93b6a9', '#abc7ba', '#cbdccf', '#456f69'],
  bcell:    ['#5a8797', '#7a9fab', '#a6c0c5', '#2c5260'],
  treg:     ['#9dbfae', '#b7d2c2', '#d3e4d8', '#567d6e'],
  killer:   ['#3f7079', '#5a8b92', '#8bb0b3', '#1e444c'],
  core:     ['#2f6169', '#457a80', '#6d9a9b', '#183f47'],
  sage:     ['#84996a', '#9caf80', '#bccaa1', '#4d5f3b'],
  mustard:  ['#bf9134', '#d3a94a', '#e3c578', '#775618'],
  celery:   ['#a3a55c', '#bcbd78', '#d5d5a0', '#66682e'],
  mucus:    ['#d8cfa0', '#e3dbb4', '#ece6ca', '#a19764'],
  plum:     ['#6d3160', '#87467a', '#ac719c', '#3c1735'],
  aubergine:['#4f2c52', '#6a4270', '#937198', '#2b1530'],
  vermilion:['#b8391f', '#d4502f', '#e67f5a', '#6e1c10'],
  wax:      ['#c3a8b4', '#d3bdc6', '#e4d5da', '#7a5566'],
  teal:     ['#2c757b', '#3f8d91', '#76b1af', '#164a50'],
  umber:    ['#a58a6c', '#b9a184', '#d0bda3', '#6b543f'],
  alarm:    ['#c65a37', '#db7748', '#eaa077', '#84321b'],
  honey:    ['#cf9430', '#e2b04d', '#efcd83', '#83570f'],
  mito:     ['#b97a42', '#cd9257', '#e4b884', '#7b4722'],
};
export const FAM = {};
const flat = [];
Object.entries(FAMILIES).forEach(([k, v], i) => { FAM[k] = i; flat.push(...v.flatMap(hex)); });
export const PAL = new Float32Array(flat);
export const NF = Object.keys(FAMILIES).length;
export const css = (name, tone = 1) => FAMILIES[name][tone];
export const PAPER = '#f1e7d3', INK = '#3b2f28';
