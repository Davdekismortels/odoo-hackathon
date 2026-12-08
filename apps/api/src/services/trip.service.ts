import * as tripRepo from "../repositories/trip.repository.js";
import type { TripRow, StopRow } from "../repositories/trip.repository.js";

// ==================== TRIP BUSINESS LOGIC ====================

export interface CreateTripInput {
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  coverImageUrl?: string;
  budgetLimit?: number;
  currencyCode?: string;
}

export interface UpdateTripInput extends Partial<CreateTripInput> {
  isPublic?: boolean;
  status?: "planning" | "booked" | "completed" | "archived";
}

export async function getTripsByUser(userId: string) {
  return tripRepo.findTripsWithStopCountByUser(userId);
}

export async function getTripById(id: string, requestingUserId: string): Promise<TripRow> {
  const trip = await tripRepo.findTripById(id);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== requestingUserId) {
    throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });
  }
  return trip;
}

export async function createTrip(userId: string, input: CreateTripInput): Promise<TripRow> {
  if (new Date(input.startDate) > new Date(input.endDate)) {
    throw Object.assign(new Error("Start date must be before end date"), { code: "VALIDATION_ERROR" });
  }
  return tripRepo.createTrip({
    id: crypto.randomUUID(),
    userId,
    name: input.name,
    description: input.description,
    startDate: input.startDate,
    endDate: input.endDate,
    coverImageUrl: input.coverImageUrl,
    budgetLimit: input.budgetLimit,
    currencyCode: input.currencyCode ?? "USD",
  });
}

export async function updateTrip(id: string, userId: string, input: UpdateTripInput): Promise<TripRow> {
  const trip = await tripRepo.findTripById(id);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });

  if (input.startDate && input.endDate && new Date(input.startDate) > new Date(input.endDate)) {
    throw Object.assign(new Error("Start date must be before end date"), { code: "VALIDATION_ERROR" });
  }

  return (await tripRepo.updateTrip(id, input)) ?? trip;
}

export async function deleteTrip(id: string, userId: string): Promise<void> {
  const trip = await tripRepo.findTripById(id);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });
  await tripRepo.softDeleteTrip(id);
}

// ==================== STOP BUSINESS LOGIC ====================

export interface CreateStopInput {
  cityId: string;
  arrivalDate: string;
  departureDate: string;
  accommodation?: string;
  accommodationCost?: number;
  transportCost?: number;
  mealCostPerDay?: number;
  notes?: string;
}

export async function getStopsForTrip(tripId: string, userId: string) {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });
  return tripRepo.findStopsByTrip(tripId);
}

export async function addStop(tripId: string, userId: string, input: CreateStopInput): Promise<StopRow> {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });

  const existingStops = await tripRepo.findStopsByTrip(tripId);
  const orderIndex = existingStops.length;

  return tripRepo.createStop({
    id: crypto.randomUUID(),
    tripId,
    cityId: input.cityId,
    arrivalDate: input.arrivalDate,
    departureDate: input.departureDate,
    orderIndex,
    accommodation: input.accommodation,
    accommodationCost: input.accommodationCost ?? 0,
    transportCost: input.transportCost ?? 0,
    mealCostPerDay: input.mealCostPerDay ?? 0,
    notes: input.notes,
  });
}

export async function updateStop(
  stopId: string,
  tripId: string,
  userId: string,
  input: Partial<CreateStopInput>
): Promise<StopRow> {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });

  const stop = await tripRepo.findStopById(stopId);
  if (!stop || stop.tripId !== tripId) throw Object.assign(new Error("Stop not found"), { code: "NOT_FOUND" });

  return (await tripRepo.updateStop(stopId, input)) ?? stop;
}

export async function removeStop(stopId: string, tripId: string, userId: string): Promise<void> {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip) throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  if (trip.userId !== userId) throw Object.assign(new Error("Access denied"), { code: "FORBIDDEN" });

  const stop = await tripRepo.findStopById(stopId);
  if (!stop || stop.tripId !== tripId) throw Object.assign(new Error("Stop not found"), { code: "NOT_FOUND" });

  await tripRepo.deleteStop(stopId);
}
