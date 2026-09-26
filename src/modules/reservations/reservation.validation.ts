import { z } from "zod";

export const reservationStatuses = ["RESERVED", "PICKED_UP", "EXPIRED", "CANCELLED"] as const;
export const reservationListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(1024).optional(),
});
export const merchantReservationListSchema = reservationListSchema.extend({
  restaurantId: z.uuid().optional(), status: z.enum(reservationStatuses).optional(),
});
export const createReservationSchema = z.object({ offerId: z.uuid(), quantity: z.number().int().min(1).max(20) }).strict();
export const pickupSchema = z.object({ pickupCode: z.string().regex(/^[A-HJ-NP-Z2-9]{8}$/), offlinePaymentConfirmed: z.literal(true) }).strict();
export type ReservationInput = z.infer<typeof createReservationSchema>;
export type ReservationList = z.infer<typeof merchantReservationListSchema>;
