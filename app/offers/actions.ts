'use server';
import { revalidateTag } from 'next/cache';

/** After someone adds, edits or removes an offer, the shared list is rebuilt for everyone. */
export async function refreshOffers() { revalidateTag('offers', { expire: 0 }); }
