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
// Other bodies, same hand: the families that carry the place are repainted, the invaders never.
const HOSTS = {
  home: {},
  leaf: {
    matrix:   ['#cfd19a', '#dbdcab', '#e9e8c6', '#8c9150'],
    rose:     ['#6f9a52', '#86ae63', '#a9c886', '#3b5b2c'],
    ochre:    ['#8fa94c', '#a6bd60', '#c5d68c', '#55692a'],
    salmon:   ['#5b8f66', '#73a47b', '#9cc19c', '#2d5540'],
    nucleus:  ['#b9d2a4', '#c9deb4', '#dcebcb', '#5f8453'],
    chromatin:['#a4c48f', '#c3d9ab', '#dfeccb', '#6c9160'],
    plasma:   ['#dfd59b', '#ebe2b2', '#f4eed0', '#a2934c'],
    brick:    ['#d9a640', '#e6bd63', '#f2d795', '#8a6320'],
    wall:     ['#8a9a4e', '#a3b064', '#c2cb8e', '#4c5a2a'],
    sage:     ['#5f82a8', '#7b9cbf', '#a7c0d8', '#2f4b6b'],
    mustard:  ['#c98a2e', '#dba145', '#ebc37e', '#7b4c14'],
    celery:   ['#d58f8a', '#e4aaa3', '#f1cbc4', '#8d4a4c'],
    mucus:    ['#dfe3d3', '#e9ecdf', '#f4f5ea', '#a3ac99'],
    umber:    ['#8d6a3f', '#a6824f', '#c4a578', '#543a1f'],
    alarm:    ['#dc9a1f', '#efb838', '#f8d67c', '#8e5a0c'],
    honey:    ['#d8b23c', '#e8c95e', '#f4e09a', '#8b6a18'],
    mito:     ['#2f6b3a', '#3f8149', '#6fa56c', '#173f22'],
    treg:     ['#a9c6cf', '#c1d8de', '#dceaec', '#5f828d'],
  },
  gill: {
    matrix:   ['#e3b69f', '#ecc7b2', '#f4dccb', '#ad7561'],
    rose:     ['#cd7468', '#dc8c7e', '#ebb0a3', '#8f4038'],
    ochre:    ['#dc9a72', '#e8b08a', '#f2cdb0', '#99603c'],
    salmon:   ['#c98390', '#d99ba5', '#eabcc2', '#894a59'],
    nucleus:  ['#93404a', '#ad575d', '#cd8584', '#5c232e'],
    chromatin:['#cf8a6c', '#e2a988', '#f1cbb0', '#7e4536'],
    plasma:   ['#f0cfb8', '#f5dcc9', '#faebdd', '#b98a73'],
    brick:    ['#a92f2c', '#bf4238', '#d66f5b', '#651a1c'],
    wall:     ['#a94f4e', '#bf6862', '#d99890', '#692a2f'],
    sage:     ['#cdbb7c', '#dccd95', '#ece2bb', '#7d6c34'],
    mustard:  ['#d99a35', '#e6b255', '#f1cf8b', '#83561a'],
    celery:   ['#c77f9a', '#d79ab0', '#e8bfcd', '#7d4059'],
    mucus:    ['#6fa9a6', '#82b9b3', '#a9d2c9', '#33706f'],
    honey:    ['#cfe0c4', '#dfebd3', '#eff5e6', '#5e9389'],
    umber:    ['#a97a72', '#bd938a', '#d6b5ad', '#6b4343'],
  },
};
export const FAM = {};
Object.keys(FAMILIES).forEach((k, i) => { FAM[k] = i; });
export const NF = Object.keys(FAMILIES).length;
const PALS = Object.fromEntries(Object.keys(HOSTS).map((h) => [h, new Float32Array(Object.keys(FAMILIES).flatMap((k) => (HOSTS[h][k] ?? FAMILIES[k]).flatMap(hex)))]));
export const palOf = (host) => PALS[host] ?? PALS.home;
let here = 'home';
export const setHost = (host) => { here = HOSTS[host] ? host : 'home'; };
export const hostNow = () => here;
export const css = (name, tone = 1, host = here) => (HOSTS[host]?.[name] ?? FAMILIES[name])[tone];
export const PAPER = '#f1e7d3', INK = '#3b2f28';
