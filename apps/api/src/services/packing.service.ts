import * as packingRepo from "../repositories/packing.repository.js";
import * as tripRepo from "../repositories/trip.repository.js";

async function assertTripOwner(tripId: string, userId: string) {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip || trip.userId !== userId) {
    throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  }
}

export async function listItems(tripId: string, userId: string) {
  await assertTripOwner(tripId, userId);
  const items = await packingRepo.findPackingItems(tripId);
  const total = items.length;
  const packed = items.filter((i) => i.isPacked).length;
  return { items, stats: { total, packed, percent: total ? Math.round((packed / total) * 100) : 0 } };
}

export async function addItem(
  tripId: string,
  userId: string,
  name: string,
  category: string,
  quantity: number
) {
  await assertTripOwner(tripId, userId);
  return packingRepo.createPackingItem({ tripId, name, category, quantity });
}

export async function toggleItem(tripId: string, userId: string, itemId: string, isPacked: boolean) {
  await assertTripOwner(tripId, userId);
  const updated = await packingRepo.updatePackingItem(itemId, tripId, { isPacked });
  if (!updated) throw Object.assign(new Error("Packing item not found"), { code: "NOT_FOUND" });
  return updated;
}

export async function editItem(
  tripId: string,
  userId: string,
  itemId: string,
  data: { name?: string; quantity?: number; category?: string; isPacked?: boolean }
) {
  await assertTripOwner(tripId, userId);
  const updated = await packingRepo.updatePackingItem(itemId, tripId, data);
  if (!updated) throw Object.assign(new Error("Packing item not found"), { code: "NOT_FOUND" });
  return updated;
}

export async function removeItem(tripId: string, userId: string, itemId: string) {
  await assertTripOwner(tripId, userId);
  const existing = await packingRepo.findPackingItemById(itemId, tripId);
  if (!existing) throw Object.assign(new Error("Packing item not found"), { code: "NOT_FOUND" });
  await packingRepo.deletePackingItem(itemId, tripId);
}

// Reset — unpack all items for a trip in a single SQL UPDATE
export async function resetItems(tripId: string, userId: string) {
  await assertTripOwner(tripId, userId);
  await packingRepo.resetAllPackingItems(tripId);
  return listItems(tripId, userId);
}
