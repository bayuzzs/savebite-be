-- CreateTable
CREATE TABLE `Restaurant` (
    `id` CHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `address` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Offer` (
    `id` CHAR(36) NOT NULL,
    `restaurantId` CHAR(36) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `originalPriceRupiah` INTEGER NOT NULL,
    `salePriceRupiah` INTEGER NOT NULL,
    `quantity` INTEGER NOT NULL,
    `pickupStartAt` DATETIME(3) NOT NULL,
    `pickupEndAt` DATETIME(3) NOT NULL,
    `safetyConfirmedAt` DATETIME(3) NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'SOLD_OUT', 'EXPIRED') NOT NULL DEFAULT 'DRAFT',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    CONSTRAINT `Offer_prices_check` CHECK (`originalPriceRupiah` > 0 AND `salePriceRupiah` > 0 AND `salePriceRupiah` < `originalPriceRupiah`),
    CONSTRAINT `Offer_quantity_check` CHECK (`quantity` >= 0),
    CONSTRAINT `Offer_pickup_window_check` CHECK (`pickupEndAt` > `pickupStartAt`),
    CONSTRAINT `Offer_publish_safety_check` CHECK (`status` <> 'PUBLISHED' OR `safetyConfirmedAt` IS NOT NULL),
    INDEX `Offer_status_pickupStartAt_pickupEndAt_idx`(`status`, `pickupStartAt`, `pickupEndAt`),
    INDEX `Offer_restaurantId_idx`(`restaurantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Offer` ADD CONSTRAINT `Offer_restaurantId_fkey` FOREIGN KEY (`restaurantId`) REFERENCES `Restaurant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
