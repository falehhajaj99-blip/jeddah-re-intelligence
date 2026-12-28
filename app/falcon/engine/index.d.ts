export type Hour = 'day' | 'sunset' | 'dusk';
export type Target = { id: string; lng: number; lat: number; label: string; sub?: string; color?: string; kind?: string };
export type Hud = { kmh: number; alt: number; lng: number; lat: number; mode: 'free' | 'auto' | 'hold'; dist: number | null };
export type Flight = {
  go(t: string | Target): void; release(): void; next(): void; setOutline(ring: [number, number][] | null): void;
  input: { x: number; y: number; boost: boolean }; setTargets(l: Target[]): void; readonly aim: Target | null;
  setHour(h: Hour): void; setInset(x: number, y: number): void; pause(v: boolean): void; here(): [number, number]; landHere(): void;
  stats(): Record<string, unknown>; dispose(): void;
};
export function createFlight(o: {
  host: HTMLElement; tags: HTMLElement; assets: { buildings: string; falcon: string; feathers: string }; units?: { km: string; m: string };
  start: { lng: number; lat: number; yaw?: number; hour?: Hour };
  on: { aim?(t: Target | null): void; goal?(t: Target | null): void; arrive?(t: Target): void; hud?(h: Hud): void; ready?(): void; jump?(): void; error?(e: Error): void; lost?(): void };
}): Promise<Flight>;
