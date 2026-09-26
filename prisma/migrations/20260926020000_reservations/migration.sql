CREATE TABLE `Reservation` (
  `id` CHAR(36) NOT NULL,
  `buyerUserId` CHAR(36) NOT NULL,
  `offerId` CHAR(36) NOT NULL,
  `restaurantId` CHAR(36) NOT NULL,
  `idempotencyKey` CHAR(36) NOT NULL,
  `offerTitle` VARCHAR(191) NOT NULL,
  `restaurantName` VARCHAR(191) NOT NULL,
  `restaurantAddress` VARCHAR(255) NOT NULL,
  `quantity` INTEGER NOT NULL,
  `unitPriceRupiah` INTEGER NOT NULL,
  `totalPriceRupiah` INTEGER NOT NULL,
  `pickupDeadlineAt` DATETIME(3) NOT NULL,
  `reservedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `pickedUpAt` DATETIME(3) NULL,
  `status` ENUM('RESERVED','PICKED_UP','EXPIRED','CANCELLED') NOT NULL DEFAULT 'RESERVED',
  `cancellationReason` VARCHAR(500) NULL,
  `offlinePaymentConfirmed` BOOLEAN NOT NULL DEFAULT false,
  `pickupCodeCiphertext` VARCHAR(255) NOT NULL,
  `pickupCodeHash` CHAR(64) NOT NULL,
  UNIQUE INDEX `Reservation_buyerUserId_idempotencyKey_key` (`buyerUserId`,`idempotencyKey`),
  INDEX `Reservation_buyerUserId_reservedAt_id_idx` (`buyerUserId`,`reservedAt`,`id`),
  INDEX `Reservation_restaurantId_reservedAt_id_idx` (`restaurantId`,`reservedAt`,`id`),
  INDEX `Reservation_offerId_status_idx` (`offerId`,`status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_buyerUserId_fkey` FOREIGN KEY (`buyerUserId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `Offer` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Reservation` ADD CONSTRAINT `Reservation_restaurantId_fkey` FOREIGN KEY (`restaurantId`) REFERENCES `Restaurant` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
