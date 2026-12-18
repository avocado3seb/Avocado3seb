// Globaler Spielzustand (Singleton)
export const G = {
  mode: 'boot', ents: [], player: null, session: null, timeScale: 1, t: 0, frame: 0, modules: {}, hooks: { frame: [], event: [] },
};
export const S = () => G.save; // Speicherdaten
