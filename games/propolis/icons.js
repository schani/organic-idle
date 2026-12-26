// Stencilled marks for the speed row. 32×32.
export const ICON = {
  pause: 'M4 3h8v26H4zM20 3h8v26h-8z', p1: 'M6 3l21 13L6 29z', p2: 'M2 4l13 12L2 28zM17 4l13 12L17 28z', p3: 'M1 6l9 10L1 26zM11.500 6l9 10-9 10zM22 6l9 10-9 10z',
  help: 'M9 10q0-8 7.500-8T24 9.500q0 5-6 8v3.500h-4v-6q5-2 5-5 0-3-2.800-3T13 10zM14 24h4v5h-4z',
};
export const svg = (id) => `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[id]}"/></svg>`;
