export type Hour = 'now' | 'day' | 'sunset' | 'night';
/** `type` is the kind of property in an ad: a building is put on its plot when the map has none there. `lot`: the plot's size in the ad.
 *  `moved`: the pin lay in the street, so the target was put on the plot beside it */
export type Target = { quick?: boolean; type?: string | null; lot?: number | null; moved?: boolean; id: string; lng: number; lat: number; label: string; sub?: string; color?: string; kind?: string };
export type Hud = { kmh: number; alt: number; lng: number; lat: number; mode: 'free' | 'auto' | 'hold'; dist: number | null; head: number; on: Way | null; near: Way | null };
/** a street: how many metres away, whether it is a main road, and whether it is a commercial axis of the building rules */
export type Way = { name: string; m: number; trade: boolean; main: boolean };
export type Place = { ar: string; en: string; lng: number; lat: number; x: number; z: number; rank: number; size: number; top?: number; from?: number; shaped: boolean };
export type Flight = {
  /** named buildings; the ones modelled on their real shape come first */
  readonly places: Place[]; visit(p: Place): void;
  /** stop in the air where the falcon is; a drag then turns the view */
  halt(): void;
  go(t: string | Target): void; release(): void; next(): void; setOutline(ring: [number, number][] | null): void;
  /** what stands on the plot of an ad: copied from its photo, an estimate, or nothing of ours */
  /** the ground from straight above, north up and with nothing standing on it, to measure on: the place in the middle of the view and how many metres of the map one dot covers; null goes back to the falcon */
  ruler(v: { lng: number; lat: number; mpp: number } | null): void;
  homeOf(id: string): 'photo' | 'estimate' | null;
  input: { x: number; y: number; gas: number; boost: boolean }; setTargets(l: Target[], every?: Target[]): void; readonly aim: Target | null;
  setHour(h: Hour): void; setInset(x: number, y: number): void; pause(v: boolean): void; here(): [number, number]; landHere(): void;
  /** tells whether a spot lies on a commercial axis */
  setTrade(f: (lng: number, lat: number) => boolean): void;
  stats(): Record<string, unknown>; dispose(): void;
};
export function createFlight(o: {
  host: HTMLElement; tags: HTMLElement; assets: { buildings: string; falcon: string; feathers: string; names?: string; roads?: string; lanes?: string; plots: string }; ar?: boolean; units?: { km: string; m: string };
  start: { /** a known building whose roof edge the falcon sits on before it sets out */ roof?: string; lng: number; lat: number; yaw?: number; /** metres above the ground */ alt?: number; hour?: Hour };
  on: { aim?(t: Target | null): void; goal?(t: Target | null): void; arrive?(t: Target): void; hud?(h: Hud): void; ready?(): void; jump?(): void; error?(e: Error): void; lost?(): void };
}): Promise<Flight>;
