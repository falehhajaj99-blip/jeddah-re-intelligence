import { landData } from '@/lib/bandData';

// Land prices by position in every district, worked out once and kept at the edge until the data changes.
export const dynamic = 'force-static';
export const revalidate = 21600;
export const GET = async () => Response.json(await landData());
