import * as notesRepo from "../repositories/notes.repository.js";
import * as tripRepo from "../repositories/trip.repository.js";

async function assertTripOwner(tripId: string, userId: string) {
  const trip = await tripRepo.findTripById(tripId);
  if (!trip || trip.userId !== userId) {
    throw Object.assign(new Error("Trip not found"), { code: "NOT_FOUND" });
  }
}

export async function listNotes(tripId: string, userId: string) {
  await assertTripOwner(tripId, userId);
  return notesRepo.findNotes(tripId);
}

export async function addNote(
  tripId: string,
  userId: string,
  data: { title?: string; body: string; stopId?: string }
) {
  await assertTripOwner(tripId, userId);
  return notesRepo.createNote({ tripId, ...data });
}

export async function editNote(
  tripId: string,
  userId: string,
  noteId: string,
  data: { title?: string; body?: string }
) {
  await assertTripOwner(tripId, userId);
  const note = await notesRepo.findNoteById(noteId, tripId);
  if (!note) throw Object.assign(new Error("Note not found"), { code: "NOT_FOUND" });
  return notesRepo.updateNote(noteId, tripId, data);
}

export async function removeNote(tripId: string, userId: string, noteId: string) {
  await assertTripOwner(tripId, userId);
  const note = await notesRepo.findNoteById(noteId, tripId);
  if (!note) throw Object.assign(new Error("Note not found"), { code: "NOT_FOUND" });
  await notesRepo.deleteNote(noteId, tripId);
}
