export type FloorConfig = {
  id: string;
  code: string;
  name: string;
  base_rate: number;
  sort_order: number;
};

export type RoomPricingConfig = {
  ac_room_price: number;
  non_ac_room_price: number;
  two_room_event_types: string[];
};

export const DEFAULT_FLOORS: FloorConfig[] = [
  { id: "ground", code: "ground", name: "Ground Floor", base_rate: 16500, sort_order: 1 },
  { id: "first", code: "first", name: "First Floor", base_rate: 11000, sort_order: 2 },
  { id: "second", code: "second", name: "Second Floor", base_rate: 11000, sort_order: 3 },
  { id: "third", code: "third", name: "Third Floor", base_rate: 10000, sort_order: 4 },
];

export const DEFAULT_ROOM_PRICING: RoomPricingConfig = {
  ac_room_price: 1500,
  non_ac_room_price: 1000,
  two_room_event_types: ["Reception", "Engagement", "Marriage", "Anniversary"],
};

export type BookingSession = "morning" | "evening" | "both";

export function isFirstOrSecondFloor(floor: { code?: string; name?: string }): boolean {
  const c = (floor.code ?? "").toLowerCase();
  const n = (floor.name ?? "").toLowerCase();
  return c === "first" || c === "second" || n.includes("first") || n.includes("second");
}

export function expandCoupledFloorIds(floorIds: string[], floors: FloorConfig[]): string[] {
  const unique = Array.from(new Set(floorIds.filter(Boolean)));
  const coupled = floors.filter(isFirstOrSecondFloor);
  if (coupled.length >= 2) {
    const hasEither = coupled.some((f) => unique.includes(f.id));
    if (hasEither) {
      for (const f of coupled) {
        if (!unique.includes(f.id)) unique.push(f.id);
      }
    }
  }
  return unique;
}

export function areAllFloorsBooked(floorIds: string[], floors: FloorConfig[]): boolean {
  return floors.length > 0 && floors.every((f) => floorIds.includes(f.id));
}

export function getComplimentaryRooms(
  eventType: string,
  twoRoomEvents: string[] = DEFAULT_ROOM_PRICING.two_room_event_types,
  allFloorsBooked = false,
): number {
  if (allFloorsBooked) return 2;
  const norm = eventType.trim().toLowerCase();
  if (norm === "reception") return 2;
  return twoRoomEvents.some((e) => e.trim().toLowerCase() === norm && e.trim().toLowerCase() !== "wedding") ? 2 : 1;
}

export function sessionToTimes(session: BookingSession): { start: string; end: string } {
  if (session === "morning") return { start: "08:00", end: "14:00" };
  if (session === "evening") return { start: "16:00", end: "22:00" };
  return { start: "08:00", end: "22:00" };
}

export function calculateBookingTotals(input: {
  selectedFloors: { base_rate: number }[];
  session: BookingSession;
  acRooms: number;
  nonAcRooms: number;
  acRoomPrice: number;
  nonAcRoomPrice: number;
  otherCharges: number;
  discount: number;
}) {
  const sessionMultiplier = input.session === "both" ? 2 : 1;
  const hallCharges =
    input.selectedFloors.reduce((sum, f) => sum + Number(f.base_rate), 0) * sessionMultiplier;
  const roomCharges =
    Math.max(0, input.acRooms) * input.acRoomPrice +
    Math.max(0, input.nonAcRooms) * input.nonAcRoomPrice;
  const otherCharges = Math.max(0, input.otherCharges);
  const subtotal = hallCharges + roomCharges + otherCharges;
  const discount = Math.max(0, input.discount);
  const finalAmount = Math.max(subtotal - discount, 0);

  return {
    sessionMultiplier,
    hallCharges,
    roomCharges,
    otherCharges,
    subtotal,
    discount,
    finalAmount,
  };
}

export function derivePaymentStatus(totalAmount: number, totalPaid: number): "Pending" | "Partially Paid" | "Fully Paid" {
  if (totalPaid <= 0) return "Pending";
  if (totalPaid >= totalAmount) return "Fully Paid";
  return "Partially Paid";
}

export type AllocationMeta = {
  session?: BookingSession;
  floorIds?: string[];
  floorNames?: string[];
  complimentaryRooms?: number;
  acRooms?: number;
  nonAcRooms?: number;
};

export function encodeAllocationMeta(meta: AllocationMeta): string {
  return `[allocation:${JSON.stringify(meta)}]`;
}

export function decodeAllocationMeta(notes?: string | null): { meta: AllocationMeta | null; cleanNotes: string | null } {
  if (!notes) return { meta: null, cleanNotes: null };
  const match = notes.match(/\[allocation:(\{[\s\S]*?\})\]/);
  if (!match) return { meta: null, cleanNotes: notes };
  let parsed: AllocationMeta | null = null;
  try {
    parsed = JSON.parse(match[1]) as AllocationMeta;
  } catch {
    parsed = null;
  }
  const clean = notes.replace(/\[allocation:\{[\s\S]*?\}\]/g, "").trim();
  return { meta: parsed, cleanNotes: clean || null };
}

export function inferSessionFromTimes(startAt: string, endAt: string): BookingSession {
  const s = new Date(startAt);
  const e = new Date(endAt);
  const sHr = s.getHours();
  const eHr = e.getHours();
  if (sHr <= 10 && eHr >= 20) return "both";
  if (sHr >= 14) return "evening";
  return "morning";
}

export function inferFloorsAndRoomsFromAmount(params: {
  totalAmount: number;
  session: BookingSession;
  floors: FloorConfig[];
  acRoomPrice: number;
  nonAcRoomPrice: number;
}): { floorIds: string[]; floorNames: string[]; acRooms: number; nonAcRooms: number } | null {
  const { totalAmount, session, floors, acRoomPrice, nonAcRoomPrice } = params;
  if (!totalAmount || totalAmount <= 0 || !floors.length) return null;

  const mult = session === "both" ? 2 : 1;
  // Build unique floor combinations (1, 2, or 3 floors; deduplicating coupled 1&2 floor entries)
  const uniqueFloors: FloorConfig[] = [];
  const seenNames = new Set<string>();
  for (const f of floors) {
    if (!seenNames.has(f.name)) {
      seenNames.add(f.name);
      uniqueFloors.push(f);
    }
  }

  const combos: FloorConfig[][] = [];
  for (let i = 0; i < uniqueFloors.length; i++) {
    combos.push([uniqueFloors[i]]);
    for (let j = i + 1; j < uniqueFloors.length; j++) {
      combos.push([uniqueFloors[i], uniqueFloors[j]]);
      for (let k = j + 1; k < uniqueFloors.length; k++) {
        combos.push([uniqueFloors[i], uniqueFloors[j], uniqueFloors[k]]);
      }
    }
  }

  // First prefer exact floor-only match (0 extra rooms), then smallest room count
  let best: { floorIds: string[]; floorNames: string[]; acRooms: number; nonAcRooms: number; rooms: number } | null = null;
  for (const combo of combos) {
    const hallSum = combo.reduce((s, f) => s + Number(f.base_rate), 0) * mult;
    const diff = totalAmount - hallSum;
    if (diff < 0) continue;
    for (let ac = 0; ac <= 5; ac++) {
      for (let nonAc = 0; nonAc <= 5; nonAc++) {
        if (ac * acRoomPrice + nonAc * nonAcRoomPrice === diff) {
          const totalRooms = ac + nonAc;
          if (!best || totalRooms < best.rooms) {
            best = {
              floorIds: combo.map((c) => c.id),
              floorNames: combo.map((c) => c.name),
              acRooms: ac,
              nonAcRooms: nonAc,
              rooms: totalRooms,
            };
          }
        }
      }
    }
  }

  if (!best) return null;
  return {
    floorIds: best.floorIds,
    floorNames: best.floorNames,
    acRooms: best.acRooms,
    nonAcRooms: best.nonAcRooms,
  };
}
