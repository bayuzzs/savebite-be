CREATE TABLE `User` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `passwordHash` VARCHAR(255) NOT NULL,
  `role` ENUM('BUYER', 'MERCHANT') NOT NULL DEFAULT 'BUYER',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `User_email_key` (`email`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `Session` (
  `id` CHAR(36) NOT NULL,
  `tokenHash` CHAR(64) NOT NULL,
  `userId` CHAR(36) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `Session_tokenHash_key` (`tokenHash`),
  INDEX `Session_userId_idx` (`userId`),
  INDEX `Session_expiresAt_idx` (`expiresAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `Restaurant` ADD COLUMN `ownerUserId` CHAR(36) NULL;
CREATE INDEX `Restaurant_ownerUserId_idx` ON `Restaurant` (`ownerUserId`);
ALTER TABLE `Restaurant` ADD CONSTRAINT `Restaurant_ownerUserId_fkey` FOREIGN KEY (`ownerUserId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `Session` ADD CONSTRAINT `Session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `Offer`
  ADD COLUMN `withdrawalReason` VARCHAR(500) NULL,
  MODIFY `status` ENUM('DRAFT', 'PUBLISHED', 'SOLD_OUT', 'EXPIRED', 'WITHDRAWN') NOT NULL DEFAULT 'DRAFT';
