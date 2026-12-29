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
  { id: "first", code: "first", name: "First Floor", base_rate: 22000, sort_order: 2 },
  { id: "second", code: "second", name: "Second Floor", base_rate: 22000, sort_order: 3 },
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
